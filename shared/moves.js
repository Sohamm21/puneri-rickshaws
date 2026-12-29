import { WORLD } from './config.js';
import { angleDifference, clamp } from './math.js';
import { DEFAULT_VEHICLE, getBelievedSpeed, getVehicleNumbers } from './vehicles.js';

// How the page and the server tell each other where a rickshaw is: whole numbers in a fixed order,
// which take about 25 bytes. These are the steps per metre, radian or metre a second.
const STEPS = { x: 100, z: 100, yaw: 1000, speed: 100, steer: 100, tilt: 1000 };
const NAMES = ['time', ...Object.keys(STEPS)];
const LATEST_TIME = 2 ** 32 - 1;
const FURTHEST = (WORLD.groundSize / 2) * STEPS.x;
// The most that these can really be. Anything beyond it is cut down.
const MOST = {
  yaw: Math.ceil(Math.PI * STEPS.yaw),
  steer: STEPS.steer,
  tilt: Math.round((Math.PI / 2) * STEPS.tilt)
};

// A place { x, z, yaw } where a rickshaw stands still, in whole numbers.
export function packPlace({ x, z, yaw }) {
  const packed = { x, z, yaw: angleDifference(0, yaw), speed: 0, steer: 0, tilt: 0 };
  for (const [name, steps] of Object.entries(STEPS)) {
    packed[name] = Math.round(packed[name] * steps);
  }
  return { ...packed, time: 0 };
}

// The message for a driving state. `time` is in seconds on the clock of whoever sends it.
export function packMove(state, time) {
  const turned = { ...state, yaw: angleDifference(0, state.yaw) };
  return [
    Math.round(time * 1000),
    ...Object.entries(STEPS).map(([name, steps]) => Math.round(turned[name] * steps))
  ];
}

// Reads a message from anybody who drives this `vehicle`. Returns whole numbers by name, or null if it
// makes no sense.
export function readMove(message, vehicle = DEFAULT_VEHICLE) {
  if (!Array.isArray(message) || message.length !== NAMES.length) return null;
  if (!message.every(Number.isInteger)) return null;
  const move = Object.fromEntries(NAMES.map((name, i) => [name, message[i]]));
  if (move.time < 0 || move.time > LATEST_TIME) return null;
  if (Math.abs(move.x) > FURTHEST || Math.abs(move.z) > FURTHEST) return null;
  const most = { ...MOST, speed: getBelievedSpeed(vehicle) * STEPS.speed };
  for (const [name, limit] of Object.entries(most)) {
    move[name] = Math.round(clamp(move[name], -limit, limit));
  }
  return move;
}

// Turns whole numbers back into a driving state, with the `time` in seconds.
export function unpackMove(packed) {
  const state = { time: packed.time / 1000, y: 0 };
  for (const [name, steps] of Object.entries(STEPS)) state[name] = packed[name] / steps;
  return state;
}

// The driving state of a player in the room state, with the size of what they drive.
export function unpackPlayer(player) {
  const { halfWidth, halfLength } = getVehicleNumbers(player.vehicle);
  return { ...unpackMove(player), halfWidth, halfLength };
}
