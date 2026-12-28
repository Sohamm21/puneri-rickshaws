import { LITTER, STREET } from '../config.js';
import { createRandom } from '../random.js';
import { createLitterRules } from './cleanPlaces.js';
import { isNearLane } from './lanes.js';
import { isInsideOutline } from './outlines.js';

const { corners: CORNERS } = LITTER.stains;
// How far in front of a wall somebody has to be able to stand to spit on it.
const STANDING_ROOM = 0.5;

// A piece of wall that begins at a corner, as { x, z, alongX, alongZ, length }.
function createSide([x, z], [endX, endZ]) {
  const length = Math.hypot(endX - x, endZ - z);
  return { x, z, alongX: (endX - x) / length, alongZ: (endZ - z) / length, length };
}

// The corners of a building that stick out, each as its two sides with `yaw` where they face.
function findBuildingCorners({ outline }) {
  return outline.flatMap((corner, i) => {
    const sides = [
      createSide(corner, outline.at(i - 1)),
      createSide(corner, outline[(i + 1) % outline.length])
    ];
    const [one, other] = sides;
    // A bend in a long wall is no corner.
    const bend = one.alongX * other.alongX + one.alongZ * other.alongZ;
    const isLong = sides.every(({ length }) => length > CORNERS.leastWall);
    const isOutside = !isInsideOutline(
      outline,
      corner[0] - (one.alongX + other.alongX) * 0.1,
      corner[1] - (one.alongZ + other.alongZ) * 0.1
    );
    if (!isLong || !isOutside || bend < -0.6) return [];
    // A side faces away from the other one.
    return [
      sides.map((side, index) => {
        const { alongX, alongZ } = sides[1 - index];
        const isLeft = alongX * side.alongZ - alongZ * side.alongX > 0;
        const turn = isLeft ? 1 : -1;
        return { ...side, yaw: Math.atan2(-side.alongZ * turn, side.alongX * turn) };
      })
    ];
  });
}

// The ends of the walls along the lanes, where only the side towards the lane can be reached.
function findLaneCorners(lanes) {
  return lanes.flatMap(({ edges, path }) =>
    edges.flatMap((points) =>
      [points, [...points].reverse()].map((run) => {
        const side = createSide(run[0], run[Math.min(3, run.length - 1)]);
        const middle = path.at(path.nearest(side.x, side.z).distance);
        const isLeft =
          (middle.x - side.x) * side.alongZ - (middle.z - side.z) * side.alongX > 0;
        const turn = isLeft ? 1 : -1;
        return [{ ...side, yaw: Math.atan2(side.alongZ * turn, -side.alongX * turn) }];
      })
    )
  );
}

// Gutka in the corners of walls, where everybody spits, as one patch on each side:
// { surface, x, z, yaw, width, height, isCornerLeft, size, shape }. x and z are its middle, and
// `isCornerLeft` is for someone who looks at the wall. `fronts` are open shops { x, z, width }.
export function placeCornerStains(map, buildings, fronts = []) {
  const random = createRandom(LITTER.seed + 2);
  const { road, lanes } = map;
  const mayLieAt = createLitterRules(map);
  const stains = [];

  // Whether people walk past in front of a place on a wall.
  function canStandBefore({ x, z, yaw }) {
    const front = {
      x: x + Math.sin(yaw) * STANDING_ROOM,
      z: z + Math.cos(yaw) * STANDING_ROOM
    };
    const outward = Math.abs(road.nearest(front.x, front.z).offset);
    const isOnStreet =
      outward < STREET.boundaryOffset + CORNERS.reach ||
      isNearLane(lanes, front.x, front.z, CORNERS.reach);
    return (
      isOnStreet &&
      !buildings.some(({ outline }) => isInsideOutline(outline, front.x, front.z))
    );
  }

  // Nobody spits where a shopkeeper is watching, and there is no wall to spit on.
  function isOnFront({ x, z, width }) {
    return fronts.some(
      (front) => Math.hypot(front.x - x, front.z - z) < (front.width + width) / 2
    );
  }

  // The patch that begins `start` metres from the corner on one side of it.
  function createPatch({ x, z, alongX, alongZ, yaw }, start, width) {
    const middle = start + width / 2;
    return {
      surface: 'corner',
      x: x + alongX * middle,
      z: z + alongZ * middle,
      yaw,
      width,
      isCornerLeft: alongX * Math.cos(yaw) - alongZ * Math.sin(yaw) > 0
    };
  }

  function spitOn(sides, { start, widths, height }) {
    const isSpatOn = random() < CORNERS.share;
    for (const side of sides) {
      const look = { height, size: random(), shape: random() };
      if (!isSpatOn) continue;
      const patch = widths
        .filter((width) => start + width <= side.length)
        .map((width) => createPatch(side, start, width))
        .find(
          (place) =>
            mayLieAt(place.x, place.z) && canStandBefore(place) && !isOnFront(place)
        );
      if (patch) stains.push({ ...patch, ...look });
    }
  }

  for (const building of buildings) {
    for (const sides of findBuildingCorners(building)) spitOn(sides, CORNERS.building);
  }
  for (const sides of findLaneCorners(lanes)) spitOn(sides, CORNERS.laneWall);
  return stains;
}
