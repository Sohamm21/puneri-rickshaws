import { TRAFFIC, TRIPS } from '../config.js';
import { clamp, lerp } from '../math.js';
import { getHornCost } from './hornReaction.js';
import { getRoom, keepInRoom } from './roomOnRoad.js';

const PATHS_TO_TRY = 16;
const SQUEEZING_ROOM = 0.12;
// Clear metres a wrong-way rider needs to stay beside the kerb.
const ROOM_AT_KERB = 14;
// Seconds of warning given to someone faster coming up from behind.
const REAR_WARNING = 1.3;

// Things on the road are { distance, offset, velocity, halfLength, halfWidth }, where `velocity`
// is along the road, northwards. Gaps are measured bumper to bumper, ahead of the vehicle.
export function getGap(vehicle, other) {
  const ahead = (other.distance - vehicle.distance) * vehicle.direction;
  return ahead - vehicle.halfLength - other.halfLength;
}

// Half the width of road that something takes up. The corners of a vehicle that is turning stick out.
export function getHalfWidthOnRoad({ halfWidth, halfLength, heading = 0 }) {
  return halfWidth * Math.cos(heading) + halfLength * Math.abs(Math.sin(heading));
}

// Whether the vehicle would brush past something closer than `room` if it drove at `offset`.
export function isInLine(vehicle, other, offset, room) {
  const nearest = vehicle.halfWidth + getHalfWidthOnRoad(other) + room;
  return Math.abs(other.offset - offset) < nearest;
}

// How promising it is to drive at `offset`: clear metres ahead, counting moving traffic as better.
function getClearAhead(vehicle, others, offset) {
  let clear = TRAFFIC.lookAhead;
  for (const other of others) {
    const gap = getGap(vehicle, other);
    if (gap > TRAFFIC.lookAhead || gap < -vehicle.halfLength - other.halfLength) continue;
    // Everyone squeezes a little to get past somebody who has stopped.
    const isStopped = other.isObstacle && Math.abs(other.velocity) < 0.5;
    const room = isStopped ? SQUEEZING_ROOM : vehicle.size.sideRoom;
    if (!isInLine(vehicle, other, offset, room)) continue;
    const away = Math.max(-6, other.velocity * vehicle.direction);
    clear = Math.min(clear, Math.max(0, gap) + away * 2.5);
  }
  return clear;
}

// Whether moving over to `offset` would cut into someone alongside or coming up fast.
export function isMoveSafe(vehicle, others, offset) {
  const from = Math.min(vehicle.offset, offset);
  const to = Math.max(vehicle.offset, offset);
  return others.every((other) => {
    const gap = getGap(vehicle, other);
    const overlap = -2 * (vehicle.halfLength + other.halfLength);
    const behind = overlap - gap;
    const closing = other.velocity * vehicle.direction - vehicle.speed;
    // Something stopped in front can be steered round until they touch it.
    const margin = Math.abs(other.velocity) < 0.5 ? 0 : 0.4;
    const isAlongside =
      gap < margin && behind < 0.4 + Math.max(0, closing) * REAR_WARNING;
    if (!isAlongside) return true;
    const nearest = clamp(other.offset, from, to);
    // Whoever is already this close can still be moved away from, but not crossed.
    const isCloser =
      Math.abs(other.offset - nearest) < Math.abs(other.offset - vehicle.offset);
    return !isCloser || !isInLine(vehicle, other, nearest, vehicle.size.sideRoom / 2);
  });
}

// The sideways positions that a driver thinks about: the painted lanes, if there are any, and places all over
// their part of the road.
function listPaths(vehicle) {
  const room = getRoom(vehicle);
  const furthest = TRAFFIC.halfWidth - vehicle.halfWidth;
  const [least, most] = room
    ? [keepInRoom(-Infinity, vehicle), keepInRoom(Infinity, vehicle)]
    : [-furthest, furthest];
  const paths = Array.from({ length: PATHS_TO_TRY }, (_, i) =>
    lerp(least, most, i / (PATHS_TO_TRY - 1))
  );
  const lanes = room?.lanes.map((lane) => keepInRoom(lane, vehicle)) ?? [];
  return [...lanes, ...paths];
}

// Clear metres that driving at `offset` has to be worth because it is not in the middle of a lane.
function getLaneCost(vehicle, offset) {
  const room = getRoom(vehicle);
  if (!room) return 0;
  const beside = room.lanes.map((lane) => Math.abs(keepInRoom(lane, vehicle) - offset));
  return Math.min(...beside) * TRIPS.laneCost[vehicle.size.habits ?? 'calm'];
}

// Sideways position on the road the driver should aim for. It may not be safe to move there yet.
export function chooseOffset(vehicle, others) {
  // Riders going the wrong way hug the kerb and leave the dodging to everyone else, unless a
  // rickshaw is standing or something is lying there, or one honks at them.
  if (vehicle.isWrongWay) {
    const obstacles = others.filter(({ isObstacle }) => isObstacle);
    const clear = getClearAhead(vehicle, obstacles, vehicle.homeOffset);
    const isHonkedAt = getHornCost(vehicle, vehicle.homeOffset) > 0;
    if (clear > ROOM_AT_KERB && !isHonkedAt) return vehicle.homeOffset;
  }
  const { advantage, costOfMoving } = vehicle.habits;
  const score = (offset) =>
    getClearAhead(vehicle, others, offset) -
    Math.abs(offset - vehicle.offset) * costOfMoving -
    getHornCost(vehicle, offset) -
    getLaneCost(vehicle, offset);

  const offsets = listPaths(vehicle);
  // Comes back from the kerb after squeezing past somebody.
  let best = clamp(vehicle.wantedOffset, Math.min(...offsets), Math.max(...offsets));
  let bestScore = score(best) + advantage;
  for (const offset of offsets) {
    const candidate = score(offset);
    if (candidate <= bestScore || !isMoveSafe(vehicle, others, offset)) continue;
    best = offset;
    bestScore = candidate;
  }
  return best;
}
