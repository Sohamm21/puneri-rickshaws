import * as THREE from 'three';
import { BIKE } from '../../shared/config.js';
import { clamp } from '../../shared/math.js';
import { isLying, startFall, updateFall } from '../../shared/people/fallenPerson.js';
import { findGround, followGround } from '../world/street/groundContact.js';
import { enableShadows } from '../world/sun.js';
import { createFallenPassenger } from './fallenPassenger.js';
import { RIDER_LOOK } from './looks.js';
import { createReturningRider } from './returningRider.js';

const { downTime, thrown: THROWN } = BIKE.fall;
// The rider and whoever sits behind him: how far behind the middle of the bike each one is, and what
// share of the speed and of the push to the side they get.
const SEATS = [
  { back: 0.27, speedShare: 1, sideShare: 1 },
  { back: 0.6, speedShare: 0.7, sideShare: 0.9 }
];
// They land on their back, so that the rider faces the bike when he sits up.
const ON_BACK = 0.25;
// The ground that somebody covers who lies there.
const FOOTPRINT = { halfWidth: 0.35, halfLength: 0.85 };
// The same for somebody on his feet.
const STANDING_FOOTPRINT = { halfWidth: 0.3, halfLength: 0.3 };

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
  const people = SEATS.map((seat) => ({ ...seat, fall: null, x: 0, z: 0, ground: null }));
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
  // the bike goes over to, 1 for its right.
  function throwOff(place, velocity, side) {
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
      person.fall = startFall({
        velocity: { x: wanted.x * limit, z: wanted.z * limit },
        yaw: place.yaw,
        tumble: THROWN.tumble,
        liftShare: THROWN.liftShare,
        limpRate: THROWN.limpRate,
        pose: ON_BACK
      });
      const { height } = findGround(getGroundHeight, person);
      person.ground = { height, slope: 0 };
    }
    standing = null;
    returning.start(driver.back);
    if (thrown) fallen.start(thrown, passenger.back);
  }

  // Moves one of them on. A wall or a vehicle in the way stops them where they are.
  function movePerson(person, dt) {
    const { x, z } = updateFall(person.fall, dt);
    const step = Math.hypot(x, z);
    if (step > 0) {
      const { direction, height } = person.fall;
      const reach = step + THROWN.room;
      const free = getFreeWay({ x: person.x, y: height, z: person.z }, direction, reach);
      if (free < reach) person.fall.speed = 0;
      else {
        person.x += x;
        person.z += z;
      }
    }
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
  // { x, y, z, yaw }. `sinceFall` and `lie` are those of bikeFall.js.
  function update(drawnBike, { sinceFall, lie }, dt) {
    bike = { ...drawnBike, lie };
    if (sinceFall >= downTime) driver.fall = null;
    for (const person of people) {
      if (person.fall) movePerson(person, dt);
    }
    returning.mesh.visible = Boolean(driver.fall);
    standing = driver.fall ? returning.update(sinceFall, driver, bike, dt).place : null;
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

  return { group, throwOff, update, reset, getFootprints };
}
