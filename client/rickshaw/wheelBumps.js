import { PHYSICS, RICKSHAW } from '../../shared/config.js';
import { clamp } from '../../shared/math.js';

const { bump: BUMP } = RICKSHAW;
const AXLE_Z = RICKSHAW.wheelbase / 2;
const WHEELS = {
  front: { right: 0, back: -AXLE_Z },
  rearLeft: { right: -RICKSHAW.rearWheelX, back: AXLE_Z },
  rearRight: { right: RICKSHAW.rearWheelX, back: AXLE_Z }
};
// A fast wheel jumps right past a body between two frames, so the way there is checked too.
const CHECKS_PER_FRAME = 5;

// Height of someone lying at { x, z }, stretched out along `direction`, below a point.
function getBodyHeight({ x, z, direction }, pointX, pointZ) {
  const dx = pointX - x;
  const dz = pointZ - z;
  const along = clamp(
    dx * direction.x + dz * direction.z,
    -BUMP.bodyHalfLength,
    BUMP.bodyHalfLength
  );
  const away = Math.hypot(dx - direction.x * along, dz - direction.z * along);
  return BUMP.bodyHeight * Math.sqrt(Math.max(0, 1 - (away / BUMP.bodyReach) ** 2));
}

function placeWheel({ x, z, yaw }, { right, back }) {
  return {
    x: x + Math.cos(yaw) * right + Math.sin(yaw) * back,
    z: z - Math.sin(yaw) * right + Math.cos(yaw) * back
  };
}

// Lifts each wheel over people lying on the road. `onBump` is called as a wheel climbs onto one.
export function createWheelBumps(onBump = () => {}) {
  const wheels = Object.fromEntries(
    Object.keys(WHEELS).map((name) => [
      name,
      { height: 0, rise: 0, isOnBody: false, place: null }
    ])
  );

  function getHighestBody(from, to, bodies) {
    let highest = 0;
    for (const body of bodies) {
      for (let i = 1; i <= CHECKS_PER_FRAME; i++) {
        const share = i / CHECKS_PER_FRAME;
        const x = from.x + (to.x - from.x) * share;
        const z = from.z + (to.z - from.z) * share;
        highest = Math.max(highest, getBodyHeight(body, x, z));
      }
    }
    return highest;
  }

  // A wheel is pushed up by what is below it, then drops back under gravity.
  function updateWheel(wheel, place, bodies, dt) {
    const ground = getHighestBody(wheel.place ?? place, place, bodies);
    wheel.place = place;
    wheel.rise += PHYSICS.gravity * dt;
    wheel.height += wheel.rise * dt;
    if (wheel.height <= ground) {
      const push = dt > 0 ? (ground - wheel.height) / dt + wheel.rise : 0;
      wheel.rise = ground > 0 ? clamp(push, 0, BUMP.maxRise) : 0;
      wheel.height = ground;
    }
    const isOnBody = ground > BUMP.bodyHeight / 3;
    if (isOnBody && !wheel.isOnBody) onBump();
    wheel.isOnBody = isOnBody;
  }

  // Returns how the rickshaw sits on its wheels: metres up, and radians nose up and right up.
  return function update(state, bodies, dt) {
    for (const [name, wheel] of Object.entries(wheels)) {
      updateWheel(wheel, placeWheel(state, WHEELS[name]), bodies, dt);
    }
    const front = wheels.front.height;
    const left = wheels.rearLeft.height;
    const right = wheels.rearRight.height;
    const rear = (left + right) / 2;
    return {
      lift: (front + rear) / 2,
      pitch: Math.atan((front - rear) / RICKSHAW.wheelbase),
      roll: Math.atan((right - left) / (2 * RICKSHAW.rearWheelX))
    };
  };
}
