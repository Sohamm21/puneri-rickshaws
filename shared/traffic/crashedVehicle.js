import { ACCIDENT } from '../config.js';
import { clamp, lerp, moveTowards } from '../math.js';
import { getDirections } from './impact.js';
import { getPassingRange } from './roomOnRoad.js';

const { vehicle: CRASH } = ACCIDENT;

// Starts what a car, tempo or bus does after an accident: it is shoved and turned a little, brakes
// to a halt and stands there with its hazard lights on. `impact` comes from impact.js and `roadYaw`
// is which way the road goes there.
export function startCrash(vehicle, { hardness, vehicle: { push, turn } }, roadYaw) {
  const { forward, right } = getDirections(roadYaw);
  const across = push.x * right.x + push.z * right.z;
  const along = (push.x * forward.x + push.z * forward.z) * vehicle.direction;
  const speed = (vehicle.impactSpeed ?? vehicle.speed) + along;
  Object.assign(vehicle, {
    speed: Math.max(0, speed),
    turnRate: 0,
    shockLeft: 0,
    pushLeft: 0,
    reverseLeft: 0,
    needsRoom: false,
    way: null,
    crash: {
      age: 0,
      // Metres a second that it slides back and to the side, and radians a second that it turns.
      back: clamp(-speed, 0, CRASH.fastestSkid),
      across: clamp(across, -CRASH.fastestSkid, CRASH.fastestSkid),
      turn: -turn * vehicle.direction,
      // How it is shoved as its driver feels it, forwards and to the right.
      jolt: { along, across: across * vehicle.direction },
      standLeft: lerp(CRASH.standTime.least, CRASH.standTime.most, hardness)
    }
  });
}

// Skids for one step, as far as there is room. `canMoveTo` tells whether a sideways position is
// free, and `isClearBehind` whether it can go back.
export function skid(vehicle, dt, { canMoveTo, isClearBehind }) {
  const { crash } = vehicle;
  const slowing = CRASH.skidFriction * dt;
  crash.age += dt;
  const [least, most] = getPassingRange(vehicle);
  const offset = vehicle.offset + crash.across * dt;
  const isOnRoad =
    offset > Math.min(least, vehicle.offset) - 1e-6 &&
    offset < Math.max(most, vehicle.offset) + 1e-6;
  if (isOnRoad && canMoveTo(offset)) vehicle.offset = offset;
  else crash.across = 0;
  if (crash.back > 0 && !isClearBehind()) crash.back = 0;
  vehicle.distance -= crash.back * dt * vehicle.direction;
  vehicle.heading = clamp(
    vehicle.heading + crash.turn * dt,
    -CRASH.furthestTurn,
    CRASH.furthestTurn
  );
  crash.across = moveTowards(crash.across, 0, slowing);
  crash.back = moveTowards(crash.back, 0, slowing);
  crash.turn = moveTowards(crash.turn, 0, CRASH.turnFriction * dt);
}

// Lets the driver get over it once the vehicle stands still. Then the accident is over.
export function recover(vehicle, dt) {
  if (vehicle.speed > 0) return;
  vehicle.crash.standLeft -= dt;
  if (vehicle.crash.standLeft <= 0) vehicle.crash = null;
}
