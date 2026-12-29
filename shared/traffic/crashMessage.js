import { ACCIDENT, TRAFFIC_SHARING, WORLD } from '../config.js';
import { clamp } from '../math.js';
import { FASTEST_VEHICLE, getVehicleNumbers } from '../vehicles.js';

// How the page of whoever crashed with a vehicle tells the server, and the server everybody: whole
// numbers in this order, in hundredths.
const STEPS = 100;
const COUNT = 9;
const FURTHEST = (WORLD.groundSize / 2) * STEPS;

// The message for the accident `impact` from impact.js with the vehicle numbered `index`.
// `rickshaw` is where the player was.
export function packCrash(index, { hardness, vehicle }, rickshaw) {
  const { push, velocity, turn } = vehicle;
  const numbers = [
    hardness,
    push.x,
    push.z,
    velocity.x,
    velocity.z,
    turn,
    rickshaw.x,
    rickshaw.z
  ];
  return [index, ...numbers.map((number) => Math.round(number * STEPS))];
}

// Makes { x, z } no longer than `most`, in the same direction.
function limitLength({ x, z }, most) {
  const share = Math.min(1, most / Math.max(Math.hypot(x, z), most));
  return { x: x * share, z: z * share };
}

// Reads a message from anybody, with everything in it cut down to what an accident can really do.
// Returns { index, impact, rickshaw }, or null if it makes no sense for `count` vehicles. `vehicle` is what
// the player drives, if that is known.
export function readCrash(message, count, vehicle = FASTEST_VEHICLE) {
  if (!Array.isArray(message) || message.length !== COUNT) return null;
  if (!message.every(Number.isInteger)) return null;
  const [index, ...steps] = message;
  if (index < 0 || index >= count) return null;
  if (steps.slice(-2).some((place) => Math.abs(place) > FURTHEST)) return null;
  const [hardness, pushX, pushZ, velocityX, velocityZ, turn, x, z] = steps.map(
    (step) => step / STEPS
  );
  const { fastestVehicle } = TRAFFIC_SHARING.crash;
  const { hardestTurn } = ACCIDENT.vehicle;
  return {
    index,
    impact: {
      hardness: clamp(hardness, 0, 1),
      vehicle: {
        push: limitLength({ x: pushX, z: pushZ }, getVehicleNumbers(vehicle).maxSpeed),
        velocity: limitLength({ x: velocityX, z: velocityZ }, fastestVehicle),
        turn: clamp(turn, -hardestTurn, hardestTurn)
      }
    },
    rickshaw: { x, z }
  };
}
