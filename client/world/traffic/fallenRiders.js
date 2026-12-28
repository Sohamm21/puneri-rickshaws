import { ACCIDENT, STREET } from '../../../shared/config.js';
import { getPushOut } from '../../../shared/street/footprint.js';
import { clamp, lerp } from '../../../shared/math.js';
import {
  getVisibility,
  isLying,
  startFall,
  updateFall
} from '../../../shared/people/fallenPerson.js';
import { findGround, followGround } from '../street/groundContact.js';
import { getTwoWheelerLook } from './twoWheelerLooks.js';

const { rider: RIDER } = ACCIDENT;
// Metres that somebody on the seat of a scooter sits lower than they would stand.
const SEATED_DROP = 0.07;
// Metres from the middle of the scooter back to the driver and to whoever sits behind.
const SEATS = [0.27, 0.62];
// How fast riders are shoved out of a scooter or a vehicle, in metres a second.
const PART_SPEED = 2.5;
// Somebody who is still upright covers only this much ground.
const UPRIGHT_HALF_LENGTH = 0.3;

// The numbers for which walkCycle.js changes neither the build nor the skin of the model, so that
// they look as they did on the scooter.
const SAME_AS_RIDING = { pattern: 0.5 / 13, skinTone: 0.43 };

const isVisible = ({ fall }) => fall !== null && getVisibility(fall, RIDER.lyingTime) > 0;

function createRider(vehicle, look, seat) {
  return {
    vehicle,
    look,
    seat,
    // What street/people.js needs to draw somebody who does not walk.
    stride: 0,
    pace: 0,
    run: 0,
    isOnPhone: false,
    ...SAME_AS_RIDING,
    height: 1,
    build: 1,
    fall: null,
    x: 0,
    z: 0,
    ground: null
  };
}

// The ground that somebody covers, longer the flatter they lie.
function getFootprint({ x, z, fall: { direction, lean } }) {
  return {
    x,
    z,
    yaw: Math.atan2(-direction.x, -direction.z),
    halfWidth: RIDER.halfWidth,
    halfLength: lerp(UPRIGHT_HALF_LENGTH, RIDER.halfLength, Math.sin(lean))
  };
}

// Everybody who rides a scooter in the traffic, once they have come off it. They fall like the
// people in shared/people/roadCrossers.js, but never get up again: after a while they are gone.
// `getGroundHeight` says how high the road is at x, z.
export function createFallenRiders(traffic, road, getGroundHeight) {
  const riders = traffic.vehicles
    .filter(({ size }) => size.isTwoWheeler)
    .flatMap((vehicle) =>
      getTwoWheelerLook(vehicle).riders.map((look, seat) =>
        createRider(vehicle, look, seat)
      )
    );

  // Throws everybody off the scooter of `vehicle` at `place` { x, z, yaw }. `velocity` { x, z } is
  // that of the scooter, and `side` is the side that it goes to: 1 for the right of that velocity
  // and -1 for the left. The driver lands on the other side.
  function throwOff(vehicle, { place, velocity, side }) {
    const speed = Math.max(Math.hypot(velocity.x, velocity.z), 0.001);
    const along = { x: velocity.x / speed, z: velocity.z / speed };
    const wanted = clamp(speed * RIDER.speedShare, RIDER.slowest, RIDER.fastest);
    for (const rider of riders) {
      if (rider.vehicle !== vehicle) continue;
      const sideways = RIDER.sideways * (rider.seat === 0 ? -side : side);
      // Whoever sits behind lands a little further back.
      const forwards = wanted * (rider.seat === 0 ? 1 : 0.8);
      const back = SEATS[rider.seat];
      rider.x = place.x + Math.sin(place.yaw) * back;
      rider.z = place.z + Math.cos(place.yaw) * back;
      rider.fall = startFall({
        velocity: {
          x: along.x * forwards - along.z * sideways,
          z: along.z * forwards + along.x * sideways
        },
        yaw: place.yaw,
        tumble: RIDER.tumble,
        liftShare: RIDER.liftShare,
        limpRate: RIDER.limpRate,
        pose: (vehicle.look * 13 + rider.seat * 0.37 + speed) % 1
      });
      const { height } = findGround(getGroundHeight, rider);
      rider.ground = { height: height - SEATED_DROP, slope: 0 };
    }
  }

  // Shoves somebody who is still sliding out of the things in `boxes`, which they cannot pass.
  function keepOutOf(boxes, rider, dt) {
    if (rider.fall.speed === 0) return;
    for (const box of boxes) {
      const away = getPushOut(getFootprint(rider), box);
      if (!away) continue;
      const shove = Math.min(away.depth, PART_SPEED * dt);
      rider.x += away.x * shove;
      rider.z += away.z * shove;
    }
  }

  // Parked vehicles stop them sliding off the main road. Elsewhere nothing does.
  function keepOnRoad(rider) {
    const { distance, offset } = road.nearest(rider.x, rider.z);
    const outward = Math.abs(offset);
    if (outward <= STREET.drivingHalfWidth || outward > STREET.boundaryOffset) return;
    const { x, z } = road.at(distance, Math.sign(offset) * STREET.drivingHalfWidth);
    rider.x = x;
    rider.z = z;
  }

  // Call once per frame. `boxes` are the vehicles and scooters that they could slide into, and
  // `rickshaw` is one more, which goes over them once they lie on the road.
  function update(boxes, rickshaw, dt) {
    for (const rider of riders) {
      if (!isVisible(rider)) continue;
      const { x, z } = updateFall(rider.fall, dt);
      rider.x += x;
      rider.z += z;
      keepOutOf(isLying(rider.fall) ? boxes : [...boxes, rickshaw], rider, dt);
      keepOnRoad(rider);
      rider.ground = followGround(rider.ground, findGround(getGroundHeight, rider), dt);
    }
  }

  // How to draw a rider, as people.js wants it.
  function getPlacement(rider) {
    if (!rider.fall) return { visibility: 0 };
    const { x, z, fall, ground } = rider;
    return {
      x,
      y: ground.height,
      z,
      yaw: fall.yaw,
      slope: ground.slope,
      fall,
      visibility: getVisibility(fall, RIDER.lyingTime)
    };
  }

  const getOnRoad = () =>
    riders.filter(({ fall }) => fall && getVisibility(fall, RIDER.lyingTime) > 0.5);

  // Everyone lying where a wheel could go over them.
  function getPeopleOnRoad() {
    return getOnRoad()
      .filter(({ fall }) => isLying(fall))
      .map(({ x, z, fall }) => ({ x, z, direction: fall.direction }));
  }

  // Whether nobody who fell off this vehicle can be seen any more.
  function areGone(vehicle) {
    return !riders.some((rider) => rider.vehicle === vehicle && isVisible(rider));
  }

  function remove(vehicle) {
    for (const rider of riders) if (rider.vehicle === vehicle) rider.fall = null;
  }

  return {
    riders,
    throwOff,
    update,
    getPlacement,
    getPeopleOnRoad,
    getFootprints: () => getOnRoad().map(getFootprint),
    areGone,
    remove
  };
}
