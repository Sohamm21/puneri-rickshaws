import { STREET } from '../config.js';
import { easeBetween } from '../math.js';
import { createLaneCorners } from './laneCorners.js';
import { isInsideOutline } from './outlines.js';

const SIDE_NAMES = { '-1': 'west', 1: 'east' };
const CORNER_REACH = 22;

// Gaps in the kerb of the main road on one side, from where one arc begins to where the next one ends.
function findOpenings(straights, side) {
  const own = straights
    .filter((straight) => !straight.lane && straight.side === side)
    .sort((one, other) => one.from - other.from);
  return own.slice(1).map(({ arcFrom }, i) => ({ from: own[i].arcTo, to: arcFrom }));
}

function getGapToLine(line, x, z) {
  let nearest = Infinity;
  line.slice(1).forEach(([toX, toZ], i) => {
    const [fromX, fromZ] = line[i];
    const [dx, dz] = [toX - fromX, toZ - fromZ];
    const share = ((x - fromX) * dx + (z - fromZ) * dz) / (dx * dx + dz * dz || 1);
    const along = Math.min(1, Math.max(0, share));
    nearest = Math.min(
      nearest,
      Math.hypot(x - fromX - dx * along, z - fromZ - dz * along)
    );
  });
  return nearest;
}

function getBounds({ path, halfWidth }) {
  const places = [];
  for (let along = 0; along <= path.length; along += 5) places.push(path.at(along));
  const [xs, zs] = [places.map(({ x }) => x), places.map(({ z }) => z)];
  const room = halfWidth + 5;
  return {
    minX: Math.min(...xs) - room,
    maxX: Math.max(...xs) + room,
    minZ: Math.min(...zs) - room,
    maxZ: Math.max(...zs) + room
  };
}

// Where the kerbs of the main road and its lanes run, round the corners too. `openings` are the gaps in
// those of the main road, for each side. Everything that is drawn or driven on follows these.
export function createKerbs(road, lanes) {
  const { corners, straights } = createLaneCorners(road, lanes);
  const openings = {
    west: findOpenings(straights, -1),
    east: findOpenings(straights, 1)
  };
  const bounds = lanes.map(getBounds);
  const cornersNear = (x, z, reach) =>
    corners.filter(({ centre }) => Math.hypot(centre.x - x, centre.z - z) < reach);

  // Whether a place beside the main road is the tar of a lane, on its footpath or neither.
  function getLaneGround(x, z) {
    let ground = null;
    for (const [i, { path, halfWidth, kerbHalfWidth }] of lanes.entries()) {
      const { minX, maxX, minZ, maxZ } = bounds[i];
      if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
      const outward = Math.abs(path.nearest(x, z).offset);
      if (outward < kerbHalfWidth) return 'tar';
      if (outward < halfWidth) ground = 'footpath';
    }
    const isCutOff = cornersNear(x, z, CORNER_REACH).some(
      ({ centre, radius, kite }) =>
        Math.hypot(centre.x - x, centre.z - z) > radius && isInsideOutline(kite, x, z)
    );
    return isCutOff ? 'tar' : ground;
  }

  // How far a place on the main road lies in the mouth of a lane, from 0 outside to 1 well inside.
  function getMouthShare(offset, distance) {
    const side = SIDE_NAMES[Math.sign(offset) || 1];
    const mouth = openings[side].find(({ from, to }) => distance > from && distance < to);
    if (!mouth) return 0;
    const inside = Math.min(distance - mouth.from, mouth.to - distance);
    return easeBetween(0, STREET.corner.rampLength, inside);
  }

  // Metres from a place on the tar to the kerb of the nearest corner.
  function getGapToCorner(x, z) {
    return Math.min(
      Infinity,
      ...cornersNear(x, z, CORNER_REACH).map(({ kerbLine }) =>
        getGapToLine(kerbLine, x, z)
      )
    );
  }

  return { corners, straights, openings, getLaneGround, getMouthShare, getGapToCorner };
}

// Whether something `room` metres long to either side would stand in one of the openings.
export function isInOpening(openings, side, distance, room = 0) {
  return openings[side].some(
    ({ from, to }) => distance > from - room && distance < to + room
  );
}

// The nearest place beside the openings, for something that stands in one. Null if there is none.
export function moveOutOfOpening(openings, side, distance, room) {
  const spots = openings[side].flatMap(({ from, to }) => [from - room, to + room]);
  return spots
    .filter((spot) => !isInOpening(openings, side, spot, room - 0.01))
    .reduce(
      (best, spot) =>
        best === null || Math.abs(spot - distance) < Math.abs(best - distance)
          ? spot
          : best,
      null
    );
}
