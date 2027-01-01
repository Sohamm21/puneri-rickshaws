import { getDirections } from '../../../../shared/traffic/impact.js';
import { getVehicleNumbers } from '../../../../shared/vehicles.js';
import { getSkidWheels } from '../../../../client/world/skidMarks.js';

// Puffs a second for each wheel.
const TYRE_RATE = 95;
const DUST_RATE = 26;
// From here on wheels pull dust along, in metres a second.
const DUSTY_FROM = 4;

// The velocity of a driving state over the ground.
export function getVelocity({ yaw, speed, slip = 0 }) {
  const { forward, right } = getDirections(yaw);
  return {
    x: forward.x * speed + right.x * slip,
    y: 0,
    z: forward.z * speed + right.z * slip
  };
}

// A point of a vehicle: so many metres to its `right`, to its `front` and `up` from the road.
export function getPoint({ yaw, x, z }, { right = 0, front = 0, up = 0 }, getGround) {
  const ways = getDirections(yaw);
  const place = {
    x: x + ways.right.x * right + ways.forward.x * front,
    z: z + ways.right.z * right + ways.forward.z * front
  };
  return { ...place, y: getGround(place.x, place.z) + up };
}

// What the wheels of one vehicle throw up while it drives and slides. `index` is its number for the tyre marks. Call
// `update` with its driving state in each step.
export function createWheelEffects(
  effects,
  { index, vehicle = 'auto', smoke = 1, dust = 1 }
) {
  const { random, getGround } = effects;
  const numbers = getVehicleNumbers(vehicle);
  const owed = { smoke: 0, dust: 0 };
  const aside = (reach) => (random() * 2 - 1) * reach;

  // How many puffs are due now, when `rate` come in a second.
  function take(name, rate, dt) {
    owed[name] += rate * dt;
    const count = Math.floor(owed[name]);
    owed[name] -= count;
    return count;
  }

  function addTyreSmoke(state, velocity, dt) {
    const count = take('smoke', TYRE_RATE * smoke * state.skid, dt);
    const wheels = getSkidWheels(state, numbers).filter(({ load }) => load > 0);
    for (let i = 0; i < count * wheels.length; i++) {
      const { x, z } = wheels[i % wheels.length];
      // Somewhere on the way since the last step, or puffs would stand in rows.
      const back = random() * dt;
      const place = {
        x: x - velocity.x * back + aside(0.1),
        y: getGround(x, z) + 0.05,
        z: z - velocity.z * back + aside(0.1)
      };
      const away = {
        x: velocity.x * (0.3 + random() * 0.65) + aside(1.2),
        y: 0.5 + random() * 2.4,
        z: velocity.z * (0.3 + random() * 0.65) + aside(1.2)
      };
      effects.smoke.add('tyre', place, away, {
        size: 0.42,
        growth: 5.5,
        life: 2.4,
        opacity: 0.42 * state.skid
      });
    }
    if (state.skid > 0.5 && random() < dt * 60)
      effects.debris.burst('stone', wheelPlace(wheels), scale(velocity, 0.75), {
        count: 2,
        spread: 1.4,
        room: 0.1
      });
  }

  const wheelPlace = ([{ x, z }]) => ({ x, y: getGround(x, z) + 0.05, z });
  const scale = ({ x, y, z }, share) => ({
    x: x * share,
    y: y * share + 0.8,
    z: z * share
  });

  function addDust(state, velocity, dt) {
    const pace = Math.hypot(velocity.x, velocity.z);
    if (pace < DUSTY_FROM) return;
    const count = take('dust', DUST_RATE * dust * (pace / 12), dt);
    for (let i = 0; i < count; i++) {
      const right = aside(numbers.halfWidth);
      const point = { right, front: -numbers.halfLength * 0.9, up: 0.08 };
      const place = getPoint(state, point, getGround);
      const away = {
        x: velocity.x * 0.35 + aside(0.7),
        y: 0.15 + random() * 0.4,
        z: velocity.z * 0.35 + aside(0.7)
      };
      const look = { size: 0.16, growth: 6, life: 1.5, opacity: 0.07 };
      effects.smoke.add('dust', place, away, look);
    }
  }

  return {
    update(state, dt) {
      const velocity = getVelocity(state);
      effects.mark(index, state, vehicle, dt);
      if (state.skid > 0.02) addTyreSmoke(state, velocity, dt);
      addDust(state, velocity, dt);
    }
  };
}

// Fine dust that hangs in the light round a `place`, up to `reach` metres away.
export function hangDust(
  effects,
  place,
  { count, reach, height = 3, size = 0.006, life = 9 }
) {
  const { random, smoke } = effects;
  const aside = (metres) => (random() * 2 - 1) * metres;
  for (let i = 0; i < count; i++) {
    const at = {
      x: place.x + aside(reach),
      y: place.y + random() * height,
      z: place.z + aside(reach)
    };
    const drift = { x: aside(0.3), y: aside(0.1), z: aside(0.3) };
    smoke.add('mote', at, drift, { size, growth: 1, life, opacity: 0.8, softness: 0.02 });
  }
}
