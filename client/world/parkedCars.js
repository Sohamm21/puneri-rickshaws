import RAPIER from '@dimforge/rapier3d-compat';
import {
  ACCIDENT,
  BACKFIRE,
  PARKED_CAR,
  BIKE,
  PHYSICS,
  STREET
} from '../../shared/config.js';
import { CAR_FOOTPRINT } from '../../shared/street/carParking.js';
import { clamp } from '../../shared/math.js';
import { getDirections, judgeImpact } from '../../shared/traffic/impact.js';
import { slideLocked } from '../../shared/traffic/lockedSlide.js';
import { blendPoses, createRestingPose, getNextPose } from './parkedCarPose.js';
import {
  findBlocking,
  findObstacles,
  getInnerOffset,
  isInTraffic
} from './roomForCar.js';
import { createVehicleBounce } from './traffic/vehicleBounce.js';

const CAR = { kind: 'car', ...CAR_FOOTPRINT };
const HALF_HEIGHT = 0.75;
// Cars whose middle is further from the rickshaw's cannot touch it.
const REACH = 4;
// The rickshaw feels a car this many metres ahead, which is as far as it gets in one step, also on a bike.
const LOOK_AHEAD = BIKE.maxSpeed * PHYSICS.timestep + 0.05;
// Metres that still count as touching.
const HAIRSBREADTH = 0.02;
const { Fixed, KinematicPositionBased } = RAPIER.RigidBodyType;

const dot = (first, second) => first.x * second.x + first.z * second.z;
const toRotation = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

// The car as something solid. It only becomes a moving body while it slides.
function createBody(world, { x, z, yaw }) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0, z).setRotation(toRotation(yaw))
  );
  const collider = world.createCollider(
    RAPIER.ColliderDesc.cuboid(
      CAR_FOOTPRINT.halfWidth,
      HALF_HEIGHT,
      CAR_FOOTPRINT.halfLength
    ).setTranslation(0, HALF_HEIGHT, 0),
    body
  );
  return { body, collider };
}

// The parked cars as things that can be hit. They rock on their springs, and a hard hit makes them
// slide on their locked wheels and sets off the alarm. One that nobody touches costs nothing.
//
// `onAccident` gets the impact from impact.js of every accident and the direction { x, z } out of the car, and `onKnock` a strength from 0
// to 1 for a lighter touch that can be heard.
export function createParkedCars(
  world,
  { road, surfaceHeightAt, layout },
  { driving, traffic, onAccident = () => {}, onKnock = () => {} }
) {
  // What changes about a car once it is hit, as it is before that.
  function createRest({ x, z, yaw }) {
    const place = { x, z, yaw };
    const pose = createRestingPose(place);
    return {
      place,
      velocity: { x: 0, z: 0 },
      turn: 0,
      pose,
      previous: pose,
      obstacles: [],
      sticksOut: false,
      rockingLeft: 0,
      alarmLeft: 0,
      // Seconds since the rickshaw last touched it.
      apartFor: Infinity,
      crash: null,
      bounce: null
    };
  }

  const cars = layout.parkedCars.map((home, index) => ({
    index,
    home,
    ...createBody(world, home),
    ...createRest(home)
  }));
  const byCollider = new Map(cars.map((car) => [car.collider.handle, car]));
  // Those that slide, rock or blink.
  const active = new Set();
  // Those that came to rest or went back since the last time they were drawn.
  const settled = new Set();
  // Those that are not where they were parked.
  const shoved = new Set();

  // Rocks a car on its springs. `push` { x, z } is how hard, in metres a second. Its wheels hold on
  // to the road, so the body leans away from the hit.
  function rock(car, push) {
    const { forward, right } = getDirections(car.place.yaw);
    car.bounce ??= createVehicleBounce(() => 0);
    car.crash = { jolt: { along: -dot(push, forward), across: -dot(push, right) } };
    car.rockingLeft = PARKED_CAR.rockTime;
    active.add(car);
  }

  // Lets a car slide, as judged by impact.js.
  function shove(car, { velocity, turn }) {
    car.velocity = velocity;
    car.turn = turn;
    car.obstacles = findObstacles(world, car.collider, car.place);
    car.body.setBodyType(KinematicPositionBased, true);
    shoved.add(car);
  }

  // Sets off the alarms of the cars nearest to a bang at { x, z }.
  function scare({ x, z }) {
    const { reach, most, push } = BACKFIRE.alarm;
    const near = cars
      .map((car) => ({ car, apart: Math.hypot(car.place.x - x, car.place.z - z) }))
      .filter(({ apart }) => apart < reach)
      .sort((one, other) => one.apart - other.apart);
    for (const { car, apart } of near.slice(0, most)) {
      const share = push / Math.max(apart, 1);
      rock(car, { x: (car.place.x - x) * share, z: (car.place.z - z) * share });
      car.alarmLeft = PARKED_CAR.alarm.time;
    }
  }

  // Looks whether the rickshaw reaches a car within this step, and lets both feel it.
  function feelRickshaw(car, dt) {
    car.apartFor += dt;
    const touch = driving.getTouch(car.collider, LOOK_AHEAD);
    if (!touch) return;
    const { away, distance } = touch;
    const velocity = driving.getVelocity();
    const closing = -dot(velocity, away);
    if (distance > Math.max(0, closing * dt) + HAIRSBREADTH) return;
    const isNew = car.apartFor > ACCIDENT.pause;
    car.apartFor = 0;
    if (!isNew || closing < PARKED_CAR.leastClosing) return;

    const push = closing * PARKED_CAR.rockShare;
    rock(car, { x: -away.x * push, z: -away.z * push });
    const impact = judgeImpact(
      { ...driving.getState(), ...driving.getWeight(), velocity },
      {
        ...car.place,
        ...CAR,
        mass: PARKED_CAR.mass,
        rebound: PARKED_CAR.rebound,
        velocity: { x: 0, z: 0 }
      },
      away
    );
    if (!impact) {
      const { least, loudest } = PARKED_CAR.knock;
      if (closing > least) {
        onKnock(clamp((closing - least) / (loudest - least), 0, 1));
      }
      return;
    }
    driving.rollOn(Math.max(0, distance) / closing);
    driving.takeHit(impact.rickshaw);
    shove(car, impact.vehicle);
    if (impact.hardness >= PARKED_CAR.alarm.leastHardness) {
      car.alarmLeft = PARKED_CAR.alarm.time;
    }
    onAccident(impact, away);
  }

  // Slides a car on for one step, as far as there is room.
  function slide(car, dt) {
    const before = car.velocity;
    let blocking = null;
    const isSliding = slideLocked(car, dt, PARKED_CAR, (place) => {
      if (isInTraffic(traffic, place)) return false;
      const found = findBlocking(car.obstacles, place);
      blocking ??= found;
      return !found;
    });
    if (!isSliding) {
      car.body.setBodyType(Fixed, false);
      return;
    }
    const hasStopped = car.velocity.x === 0 && car.velocity.z === 0;
    const neighbour = blocking && byCollider.get(blocking.handle);
    // Bumper to bumper, the next one feels it too.
    if (neighbour && hasStopped && (before.x !== 0 || before.z !== 0)) {
      rock(neighbour, before);
    }
    const { x, z, yaw } = car.place;
    car.body.setNextKinematicTranslation({ x, y: 0, z });
    car.body.setNextKinematicRotation(toRotation(yaw));
    car.sticksOut = getInnerOffset(road, car.place) < STREET.drivingHalfWidth;
  }

  function updateActive(car, dt) {
    if (car.body.bodyType() === KinematicPositionBased) slide(car, dt);
    car.previous = car.pose;
    const sway = car.bounce(car.place, { ...CAR, crash: car.crash }, dt);
    car.pose = getNextPose(car, sway, surfaceHeightAt, dt);
    car.alarmLeft = Math.max(0, car.alarmLeft - dt);
    car.rockingLeft = Math.max(0, car.rockingLeft - dt);
    if (car.rockingLeft > 0 || car.alarmLeft > 0) return;
    // By now too little is left of the rocking to see it stop.
    car.pose = { ...car.pose, pitch: 0, roll: 0 };
    car.previous = car.pose;
    car.bounce = null;
    active.delete(car);
    settled.add(car);
  }

  // Call once per physics step, after the rickshaw's own update and before world.step().
  function update(dt) {
    const { x, z } = driving.getState();
    for (const car of cars) {
      if (Math.hypot(car.place.x - x, car.place.z - z) < REACH) feelRickshaw(car, dt);
      else car.apartFor = Infinity;
    }
    for (const car of active) updateActive(car, dt);
  }

  // The cars that have to be drawn differently, `progress` of the way between two steps, as
  // { index, x, z, yaw, lift, lean, pitch, roll, isAlarmed }. The body rocks by `pitch` and
  // `roll` above its wheels, while `lift` and `lean` are those of the whole car.
  function getMoved(progress) {
    const drawn = [...active, ...settled].map(({ index, previous, pose, alarmLeft }) => ({
      index,
      ...blendPoses(previous, pose, progress),
      isAlarmed: alarmLeft > 0
    }));
    settled.clear();
    return drawn;
  }

  // The ground covered by cars that traffic now has to steer round.
  function getObstacles() {
    return [...shoved]
      .filter(({ sticksOut }) => sticksOut)
      .map(({ place }) => ({ ...place, ...CAR_FOOTPRINT }));
  }

  // How many metres away the car is whose alarm went off last, or null if all are quiet.
  function getAlarmDistance({ x, z }) {
    let latest = null;
    for (const car of active) {
      if (car.alarmLeft > (latest?.alarmLeft ?? 0)) latest = car;
    }
    return latest && Math.hypot(latest.place.x - x, latest.place.z - z);
  }

  // Puts every car back, for a new game.
  function reset() {
    for (const car of new Set([...active, ...shoved])) {
      const { x, z, yaw } = car.home;
      car.body.setBodyType(Fixed, false);
      car.body.setTranslation({ x, y: 0, z }, false);
      car.body.setRotation(toRotation(yaw), false);
      Object.assign(car, createRest(car.home));
      settled.add(car);
    }
    active.clear();
    shoved.clear();
  }

  return { update, scare, getMoved, getObstacles, getAlarmDistance, reset };
}
