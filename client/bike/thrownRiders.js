import * as THREE from 'three';
import { BIKE } from '../../shared/config.js';
import { clamp, lerp } from '../../shared/math.js';
import {
  isLying,
  startFall,
  stopSliding,
  updateFall
} from '../../shared/people/fallenPerson.js';
import { knockOut, slideOut } from '../../shared/people/shoveOut.js';
import { findGround, followGround } from '../world/street/groundContact.js';
import { enableShadows } from '../world/sun.js';
import { createFallenPassenger } from './fallenPassenger.js';
import { aimThrow } from './landing.js';
import { RIDER_LOOK } from './looks.js';
import { fromPlace } from './remount.js';
import { createReturningRider } from './returningRider.js';
import { STANDING_FOOTPRINT } from './walkRound.js';

const { downTime, thrown: THROWN, remount: REMOUNT } = BIKE.fall;
// The rider and whoever sits behind him: how far behind the middle of the bike each one is, and what
// share of the speed and of the push to the side they get. They land within `reach` metres of where the rider picks the
// bike up, or of a place so far `behind` that, because they have to be back in a moment.
const SEATS = [
  { back: 0.27, speedShare: 1, sideShare: 1, landing: { behind: 0, reach: 1.8 } },
  { back: 0.6, speedShare: 0.7, sideShare: 0.9, landing: { behind: 1.7, reach: 1.2 } }
];
// They land on their back, so that the rider faces the bike when he sits up.
const ON_BACK = 0.25;
// The ground that somebody covers who lies there.
const FOOTPRINT = { halfWidth: 0.35, halfLength: 0.85 };

// The ground that somebody covers who tumbles, longer the flatter they lie.
function getTumblingFootprint({ x, z, fall: { direction, lean } }) {
  return {
    x,
    z,
    yaw: Math.atan2(-direction.x, -direction.z),
    halfWidth: FOOTPRINT.halfWidth,
    halfLength: lerp(STANDING_FOOTPRINT.halfLength, FOOTPRINT.halfLength, Math.sin(lean))
  };
}

// The same for somebody who gets up. They end up on their feet, ahead of where they lay.
function getRisingFootprint({ x, z, risen, fall: { yaw } }) {
  const feet = { right: 0, back: -REMOUNT.feetAhead * risen };
  return { ...fromPlace({ x, z, yaw }, feet), yaw, ...STANDING_FOOTPRINT };
}

// The people of the player's own bike once they have come off it: they fly on, tumble and lie there.
// The rider then gets up and climbs back on, and the passenger gets up as well: `onPassengerUp` gets
// them as { kind, id, x, z, yaw } and where the `bike` is. `getGroundHeight` is how high the road is at
// x, z, `getFreeWay(place, direction, reach)` how many of `reach` metres nothing is in the way, `rider`
// the one of rider.js who sits on the bike, and `seat` the one of passenger.js behind him.
export function createThrownRiders({
  getGroundHeight,
  getFreeWay,
  rider,
  seat: passengerSeat,
  onPassengerUp
}) {
  const people = SEATS.map((seat) => ({
    ...seat,
    fall: null,
    risen: 0,
    x: 0,
    z: 0,
    ground: null
  }));
  const [driver, passenger] = people;
  const group = new THREE.Group();
  let bike = null;
  const fallen = createFallenPassenger({
    group,
    getGroundHeight,
    onUp: (person) => onPassengerUp(person, bike)
  });
  const returning = createReturningRider({
    look: RIDER_LOOK,
    material: rider.body.material,
    rider,
    getGroundHeight,
    getFreeWay
  });
  // Where the rider stands once he is on his feet.
  let standing = null;
  group.add(returning.mesh);
  enableShadows(group);

  // Throws them off a bike at `place` { x, z, yaw } with `velocity` { x, z }. `side` is the side that
  // the bike goes over to, 1 for its right, and `bikeVelocity` how it slides on itself.
  function throwOff(place, velocity, side, bikeVelocity = velocity) {
    const thrown = passengerSeat.takeOff();
    fallen.reset();
    const right = { x: Math.cos(place.yaw), z: -Math.sin(place.yaw) };
    for (const person of people) {
      person.fall = null;
      if (person === passenger && !thrown) continue;
      const across = side * THROWN.sideways * person.sideShare;
      const wanted = {
        x: velocity.x * person.speedShare + right.x * across,
        z: velocity.z * person.speedShare + right.z * across
      };
      const speed = Math.hypot(wanted.x, wanted.z);
      const limit = clamp(speed, THROWN.slowest, THROWN.fastest) / speed;
      person.x = place.x + Math.sin(place.yaw) * person.back;
      person.z = place.z + Math.cos(place.yaw) * person.back;
      person.risen = 0;
      const how = {
        yaw: place.yaw,
        tumble: THROWN.tumble,
        liftShare: THROWN.liftShare,
        limpRate: THROWN.limpRate,
        pose: ON_BACK
      };
      const { behind, reach } = person.landing;
      const thrownAt = { x: wanted.x * limit, z: wanted.z * limit };
      const aim = { person, velocity: thrownAt, place, bikeVelocity, side, reach };
      person.fall = startFall({
        ...how,
        velocity: aimThrow({ ...aim, back: behind }, how)
      });
      const { height } = findGround(getGroundHeight, person);
      person.ground = { height, slope: 0 };
    }
    standing = null;
    returning.start(driver.back);
    if (thrown) fallen.start(thrown, passenger.back);
  }

  // Shoves somebody who does not lie on the road out of the vehicles in `boxes`, but not into a wall.
  function keepOutOf(boxes, person, dt) {
    const { fall, risen } = person;
    if (risen === 1 || (risen === 0 && isLying(fall))) return;
    const y = person.ground.height + Math.max(fall.height, risen * REMOUNT.roomHeight);
    const hasRoom = (way, distance) => {
      const reach = distance + THROWN.room;
      return getFreeWay({ x: person.x, y, z: person.z }, way, reach) >= reach;
    };
    if (risen > 0) {
      slideOut(person, boxes, { getFootprint: getRisingFootprint, hasRoom }, dt);
    } else knockOut(person, boxes, { getFootprint: getTumblingFootprint, hasRoom }, dt);
  }

  // Moves one of them on. A wall or a vehicle in the way stops them where they are.
  function movePerson(person, boxes, dt) {
    const { x, z } = updateFall(person.fall, dt);
    const step = Math.hypot(x, z);
    if (step > 0) {
      const { height } = person.fall;
      const direction = { x: x / step, z: z / step };
      const reach = step + THROWN.room;
      const free = getFreeWay({ x: person.x, y: height, z: person.z }, direction, reach);
      if (free < reach) stopSliding(person.fall);
      else {
        person.x += x;
        person.z += z;
      }
    }
    keepOutOf(boxes, person, dt);
    person.ground = followGround(person.ground, findGround(getGroundHeight, person), dt);
  }

  // Takes everybody off the road, for a new game or another place.
  function reset() {
    for (const person of people) person.fall = null;
    returning.mesh.visible = false;
    standing = null;
    fallen.reset();
  }

  // Call once per frame, after the bike has been moved to where it is drawn at `drawnBike`
  // { x, y, z, yaw }. `sinceFall` and `lie` are those of bikeFall.js, and `boxes` the vehicles near
  // by, each { x, z, yaw, halfWidth, halfLength }: not the bike itself, or they could not get back to it.
  function update(drawnBike, { sinceFall, lie }, dt, boxes = []) {
    bike = { ...drawnBike, lie };
    if (sinceFall >= downTime) driver.fall = null;
    for (const person of people) {
      if (person.fall) movePerson(person, boxes, dt);
    }
    returning.mesh.visible = Boolean(driver.fall);
    standing = driver.fall
      ? returning.update(sinceFall, driver, bike, dt, boxes).place
      : null;
    if (passenger.fall && !fallen.update(passenger, dt)) passenger.fall = null;
  }

  // The ground of everybody who is on the road, for the traffic to steer round.
  function getFootprints() {
    const lying = people
      .filter((person) => !(standing && person === driver))
      .filter(({ fall }) => fall && isLying(fall))
      .map(({ x, z, fall: { direction } }) => ({
        x,
        z,
        yaw: Math.atan2(-direction.x, -direction.z),
        ...FOOTPRINT
      }));
    const { x, z, yaw } = standing ?? {};
    return standing ? [...lying, { x, z, yaw, ...STANDING_FOOTPRINT }] : lying;
  }

  // Everybody who lies where a wheel could go over them, as { x, z, direction }.
  function getPeopleOnRoad() {
    return people
      .filter(({ fall, risen }) => fall && risen === 0 && isLying(fall))
      .map(({ x, z, fall: { direction } }) => ({ x, z, direction }));
  }

  return { group, throwOff, update, reset, getFootprints, getPeopleOnRoad };
}
