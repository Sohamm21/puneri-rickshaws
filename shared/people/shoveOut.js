import { getWaysOut } from '../street/footprint.js';
import { addPush } from './fallenPerson.js';

// Metres a second at which somebody slides out of a thing that hardly moves.
const SLIDE_SPEED = 2.5;
// The same for somebody upright and a vehicle that drives. It is faster than any vehicle, so that nobody can get through
// the windscreen, and slow enough that nobody jumps.
const KNOCK_SPEED = 18;

const anywhere = () => true;

// Moves `person` { x, z } out of the vehicles in `boxes`, each { x, z, yaw, halfWidth, halfLength }, by `speed` metres a
// second at most. `getFootprint` gives the ground that the person covers, as such a box, and `hasRoom(way, distance)` says
// whether they can go so far along `way` { x, z }. `onShove` gets every way that they were moved, and how fast.
export function shoveOut(
  person,
  boxes,
  { getFootprint, hasRoom = anywhere, speed = KNOCK_SPEED, onShove },
  dt
) {
  if (dt <= 0) return;
  for (const box of boxes) {
    const ways = getWaysOut(getFootprint(person), box);
    ways.sort((one, other) => one.depth - other.depth);
    const getStep = ({ depth }) => Math.min(depth, speed * dt);
    const way = ways.find((one) => hasRoom(one, getStep(one)));
    if (!way) continue;
    const step = getStep(way);
    person.x += way.x * step;
    person.z += way.z * step;
    onShove?.(way, step / dt);
  }
}

// The same for somebody with a `fall` of fallenPerson.js who slides against something that hardly moves.
export function slideOut(person, boxes, options, dt) {
  shoveOut(person, boxes, { ...options, speed: SLIDE_SPEED }, dt);
}

// The same for somebody who is still upright when a vehicle runs into them. They do not fly on into it, and it takes them
// along.
export function knockOut(person, boxes, options, dt) {
  const { fall } = person;
  const onShove = (way, speed) => addPush(fall, way, speed, dt);
  shoveOut(person, boxes, { ...options, onShove }, dt);
}
