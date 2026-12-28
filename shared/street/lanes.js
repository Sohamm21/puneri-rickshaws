import { STREET } from '../config.js';
import { clamp } from '../math.js';
import { isInsideOutline } from './outlines.js';
import { createRoadPath } from './roadPath.js';

const SIDES = ['west', 'east'];
const MAX_HALF_WIDTH = 4.5;
const MIN_WIDTH = 5.6;
// How far to look for free space, so a lane can move over when one side is tight.
const MAX_ROOM = 7;
const WIDTH_STEP = 0.25;
const EDGE_STEP = 1;
// The lane is drawn this far beyond the barricade that closes it.
const CLOSED_LENGTH = 14;
const ROOM_BESIDE_BUILDING = 0.3;

// Clear width on one side of the lane at one spot, up to the first building.
function measureRoom(path, along, direction, buildings) {
  let room = 0;
  while (room < MAX_ROOM) {
    const { x, z } = path.at(along, direction * (room + WIDTH_STEP));
    if (buildings.some(({ outline }) => isInsideOutline(outline, x, z))) {
      return room - ROOM_BESIDE_BUILDING;
    }
    room += WIDTH_STEP;
  }
  return room;
}

// The buildings that `measureRoom` can meet beside a path, so that it does not have to look at them all.
function findBeside(path, buildings) {
  const samples = [];
  for (let along = 0; along <= path.length; along += 5) samples.push(path.at(along));
  return buildings.filter(({ outline }) => {
    const [xs, zs] = [0, 1].map((axis) => outline.map((corner) => corner[axis]));
    const reach = MAX_ROOM + 5;
    const [minX, maxX] = [Math.min(...xs) - reach, Math.max(...xs) + reach];
    const [minZ, maxZ] = [Math.min(...zs) - reach, Math.max(...zs) + reach];
    return samples.some(({ x, z }) => x > minX && x < maxX && z > minZ && z < maxZ);
  });
}

// Fits the lane between the buildings: moved sideways if one stands too close to the mapped
// centreline, and cut short if there is no room at all.
function fitBetweenBuildings(path, road, allBuildings) {
  const buildings = findBeside(path, allBuildings);
  let left = MAX_ROOM;
  let right = MAX_ROOM;
  let length = path.length;
  for (let along = 0; along < path.length; along += 2) {
    const { x, z } = path.at(along);
    if (Math.abs(road.nearest(x, z).offset) < STREET.boundaryOffset) continue;
    const newLeft = Math.min(left, measureRoom(path, along, -1, buildings));
    const newRight = Math.min(right, measureRoom(path, along, 1, buildings));
    if (newLeft + newRight < MIN_WIDTH) {
      length = along - 2;
      break;
    }
    left = newLeft;
    right = newRight;
  }
  const halfWidth = Math.min(MAX_HALF_WIDTH, (left + right) / 2);
  return { length, halfWidth, shift: clamp(0, halfWidth - left, right - halfWidth) };
}

function resample(path, length, shift) {
  const count = Math.ceil(length / 5);
  return createRoadPath(
    Array.from({ length: count + 1 }, (_, i) => {
      const { x, z } = path.at((i / count) * length, shift);
      return [x, z];
    })
  );
}

function isInsideLane({ path, halfWidth }, x, z) {
  return path.isWithin(x, z, halfWidth - 0.05);
}

// Walls along both sides, as lists of [x, z] points. They break where another road joins.
function traceEdges(lane, lanes, road, isJoined = () => false) {
  const runs = [];
  for (const offset of [-lane.halfWidth, lane.halfWidth]) {
    let run = [];
    for (let along = 0; along <= lane.path.length; along += EDGE_STEP) {
      const { x, z } = lane.path.at(along, offset);
      const isOpen =
        isJoined(x, z) ||
        Math.abs(road.nearest(x, z).offset) < STREET.boundaryOffset ||
        lanes.some((other) => other !== lane && isInsideLane(other, x, z));
      if (!isOpen) {
        run.push([x, z]);
      } else if (run.length > 0) {
        runs.push(run);
        run = [];
      }
    }
    runs.push(run);
  }
  return runs.filter((run) => run.length > 1);
}

// Stretches of the main road's edge that lie on a lane, checked at each of the given offsets.
function findGaps(lanes, road, side, offsets) {
  const step = 0.25;
  const gaps = [];
  for (let distance = 0; distance < road.length; distance += step) {
    const isOpen = offsets.some((offset) => {
      const { x, z } = road.at(distance, side === 'east' ? offset : -offset);
      return lanes.some((lane) => lane.side === side && isInsideLane(lane, x, z));
    });
    if (!isOpen) continue;
    const previous = gaps.at(-1);
    if (previous && distance - previous.to < step * 1.5) previous.to = distance;
    else gaps.push({ from: distance, to: distance });
  }
  return gaps;
}

// Every side street, ready to drive into. `end` is how far along it is closed off, or null
// where it runs into another lane. `laneJoins` says which ones do, and after how many metres. In
// `trafficLanes` are those where the traffic comes in and leaves.
export function createLanes(
  sideStreets,
  road,
  buildings,
  { laneJoins = [], trafficLanes = [] } = {}
) {
  const lanes = sideStreets.map(({ name, side, distance, path: points }) => {
    const isHere = (candidate) =>
      candidate.side === side && Math.abs(candidate.distance - distance) < 1;
    const join = laneJoins.find(isHere);
    const mapped = createRoadPath(points);
    const { length, halfWidth, shift } = fitBetweenBuildings(mapped, road, buildings);
    const path = resample(mapped, join?.length ?? length, shift);
    return {
      name,
      side,
      distance,
      // Up to the walls, and up to the kerbs in front of them.
      halfWidth,
      kerbHalfWidth: halfWidth - STREET.laneFootpathWidth,
      path,
      end: join ? null : path.length - CLOSED_LENGTH,
      hasTraffic: trafficLanes.some(isHere)
    };
  });
  return lanes.map((lane) => ({ ...lane, edges: traceEdges(lane, lanes, road) }));
}

// The same lanes with openings in their walls wherever `isOpen(x, z)`, for the roads that join them.
export function openLanes(lanes, road, isOpen) {
  return lanes.map((lane) => ({ ...lane, edges: traceEdges(lane, lanes, road, isOpen) }));
}

// `openings` are gaps in the footpath and kerb. `mouths` are gaps in the wall behind them.
export function findLaneOpenings(lanes, road) {
  const { roadHalfWidth, boundaryOffset } = STREET;
  const footpath = [roadHalfWidth, (roadHalfWidth + boundaryOffset) / 2, boundaryOffset];
  const forBothSides = (offsets) =>
    Object.fromEntries(SIDES.map((side) => [side, findGaps(lanes, road, side, offsets)]));
  return { openings: forBothSides(footpath), mouths: forBothSides([boundaryOffset]) };
}

export function isNearLane(lanes, x, z, margin) {
  return lanes.some(({ path, halfWidth }) => path.isWithin(x, z, halfWidth + margin));
}
