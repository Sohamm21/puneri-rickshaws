import { STREET } from '../../../shared/config.js';
import { easeBetween, lerp } from '../../../shared/math.js';

// Metres either side of a lane's middle that its part of the picture covers. That is wide enough
// for the mouth, where the tar spreads out.
export const LANE_REACH = 9;
// Where wheels roll in a lane, and half the width of a track.
const WHEEL_TRACKS = [-1.9, -0.6, 0.6, 1.9];
const TRACK_WIDTH = 0.34;
// Dust lies thick at the kerb and thins out over this many metres.
const DUST_WIDTH = 1.5;
// Metres of a lane in which the kerb of a corner can be the nearest one.
const MOUTH_LENGTH = 24;
// Old repairs, as metres along the lane and across it. Every lane gets them somewhere else.
const REPAIRS = [
  { along: 27, length: 9, left: 0.4, width: 0.8 },
  { along: 46, length: 2.6, left: -2.6, width: 1.7 },
  { along: 68, length: 13, left: -1.2, width: 0.7 }
];
const REPAIR_SHIFT = 5;

// How thick the dust lies this many metres from a kerb, from 0 to 1.
export function getKerbDust(gap, patchiness) {
  return easeBetween(DUST_WIDTH, 0.1, gap) * lerp(0.35, 1, patchiness);
}

// Metres from a place in a lane to the nearest kerb, also round the corner at its mouth.
function getKerbGap(kerbs, sides, { x, z }, along, offset) {
  const gaps = sides
    .filter(({ from, to }) => along >= from && along <= to)
    .map(({ side, kerb }) => kerb - side * offset);
  if (along < MOUTH_LENGTH) gaps.push(kerbs.getGapToCorner(x, z));
  return Math.max(0, Math.min(DUST_WIDTH, ...gaps));
}

// Returns a function that tells how much of each layer from splatting.js lies at a place in a lane.
// `getPatchiness` takes a place in the world, so that patches run on from the main road into the lane.
export function createLaneMix({ road, lanes, kerbs }, index, getPatchiness) {
  const lane = lanes[index];
  const sides = kerbs.straights.filter((straight) => straight.lane === lane);
  const repairs = REPAIRS.map((repair, i) => ({
    ...repair,
    along: repair.along + ((index * 3 + i) % REPAIR_SHIFT) * 2
  }));

  return function getLaneMix(along, offset) {
    const place = lane.path.at(along, offset);
    const patchiness = getPatchiness(place.x, place.z);
    const track = Math.max(
      ...WHEEL_TRACKS.map((middle) => Math.exp(-(((offset - middle) / TRACK_WIDTH) ** 2)))
    );
    // The tracks begin where the ones that turn in from the main road have become straight.
    const outward =
      along < MOUTH_LENGTH ? Math.abs(road.nearest(place.x, place.z).offset) : Infinity;
    const worn = track * easeBetween(STREET.roadHalfWidth, 13, outward);
    const isRepair = repairs.some(
      ({ along: from, length, left, width }) =>
        along > from && along < from + length && offset > left && offset < left + width
    );
    const edge = getKerbDust(getKerbGap(kerbs, sides, place, along, offset), patchiness);
    const middle = 0.3 * easeBetween(0.6, 0.9, patchiness);
    return {
      dust: Math.max(edge, middle) * (1 - 0.6 * worn),
      freshTar: isRepair ? 1 : 0,
      wear: isRepair ? 0.2 : worn * lerp(0.4, 0.8, getPatchiness(place.z, place.x)),
      concrete: 0
    };
  };
}
