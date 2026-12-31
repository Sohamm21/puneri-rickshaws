import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { clamp, easeBetween, lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createNoiseLayer } from '../../noise.js';
import { patientPause } from '../../patientPause.js';
import { createLaneMix, getKerbDust, LANE_REACH } from './laneMix.js';
import { finishSteps } from './pictureStore.js';

const SEED = 3107;
// Metres either side of the middle that the picture covers, and metres per pixel.
const HALF_WIDTH = STREET.roadHalfWidth + 0.2;
const PIXEL = { along: 0.3, across: 0.2 };
// The lanes lie beside the road in the picture, a few below each other in every column.
const LANE_PIXEL = 0.3;
const LANE_SPOT = { columns: 2, perColumn: 8, length: 122, start: -4 };
const ROAD_WIDTH = Math.round((2 * HALF_WIDTH) / PIXEL.across);
const LANE_WIDTH = Math.round((2 * LANE_REACH) / LANE_PIXEL);
const LANE_HEIGHT = Math.round(LANE_SPOT.length / LANE_PIXEL);
const WIDTH = ROAD_WIDTH + LANE_SPOT.columns * LANE_WIDTH;
// Where wheels roll, in metres from the middle, and half the width of a track.
const WHEEL_TRACKS = [-2.85, -1.35, 1.35, 2.85];
const TRACK_WIDTH = 0.42;
// Oil drips from engines between the wheels, most of all where vehicles wait at a crossing.
const OIL = {
  middles: [-2.1, 2.1],
  width: 0.26,
  usual: 0.5,
  waiting: 0.75,
  queue: [2, 15]
};
const NOISE_SIZES = [43, 17];
// So many rows of pixels are painted between two breaks.
const ROWS_AT_ONCE = 8;
const CROSSING_ROOM = 5;
const BREAKER_ROOM = 1.5;
// Concrete is only beside the road, so on the road its channel says how much oil there is.
const CHANNELS = ['dust', 'freshTar', 'wear', 'concrete'];

// Uneven patches, a few metres wide, from 0 to 1.
function createPatchiness(random) {
  const layers = NOISE_SIZES.map((size) => ({
    size,
    layer: createNoiseLayer(8, random)
  }));
  const wrap = (value) => value - Math.floor(value);
  return (distance, offset) =>
    layers.reduce(
      (sum, { size, layer }) => sum + layer(wrap(distance / size), wrap(offset / size)),
      0
    ) / layers.length;
}

// Stretches of { from, to } up to `end`, with gaps in between, both picked between [least, most] metres.
function createStretches(end, lengths, gaps, random) {
  const stretches = [];
  let from = lerp(...gaps, random());
  while (from < end) {
    const to = from + lerp(...lengths, random());
    stretches.push({ from, to });
    from = to + lerp(...gaps, random());
  }
  return stretches;
}

// Repairs in newer tar, as rectangles of { from, to, left, right }: long trenches for pipes, some
// straight across the road, and square patches.
function createRepairs({ road, crossings, speedBreakers }, random) {
  const { end } = road;
  const { edgeOffset } = STREET.tar;
  const trenches = createStretches(end, [14, 46], [35, 90], random).map((stretch) => {
    const left = lerp(-3.9, 3, random());
    return { ...stretch, left, right: left + lerp(0.6, 1.1, random()) };
  });
  const cuts = createStretches(end, [0.8, 1.2], [70, 150], random).map((stretch) => ({
    ...stretch,
    left: -edgeOffset,
    right: edgeOffset
  }));
  const patches = createStretches(end, [1.4, 4], [14, 48], random).map((stretch) => {
    const left = lerp(-4, 2, random());
    return { ...stretch, left, right: left + lerp(1.2, 2.2, random()) };
  });
  // Zebra crossings are kept clear, so that they stay easy to see. A repair right beside a speed
  // breaker would look like a part of it.
  const keptClear = [
    ...crossings.map((distance) => ({ distance, room: CROSSING_ROOM })),
    ...speedBreakers
      .filter(({ lane }) => lane === null)
      .map(({ distance, halfLength }) => ({ distance, room: halfLength + BREAKER_ROOM }))
  ];
  return [...trenches, ...cuts, ...patches].filter(({ from, to }) =>
    keptClear.every(
      ({ distance, room }) => distance < from - room || distance > to + room
    )
  );
}

const isWithin = (ranges, distance) =>
  ranges.some(({ from, to }) => distance > from && distance < to);

// How far the edge of the road lies open to a lane, from 0 to 1.
function getOpenShare({ kerbs }, distance, offset) {
  return kerbs.getMouthShare(offset, distance) * easeBetween(2.4, 4.2, Math.abs(offset));
}

// How much oil has dripped on a place, from 0 to 1.
function getOil({ crossings, getPatchiness }, distance, offset) {
  const [near, far] = OIL.queue;
  const isWaiting = crossings.some(
    (crossing) => crossing - distance > near && crossing - distance < far
  );
  const strip = Math.max(
    ...OIL.middles.map((middle) => Math.exp(-(((offset - middle) / OIL.width) ** 2)))
  );
  const share = lerp(0.6, 1.1, getPatchiness(distance * 3, offset));
  return strip * share * (isWaiting ? OIL.waiting : OIL.usual);
}

// How much of each layer lies at a place, before repairs and potholes.
function getBaseMix(plan, distance, offset) {
  const { road, kerbs, concrete, getPatchiness } = plan;
  const outward = Math.abs(offset);
  const side = offset > 0 ? 'east' : 'west';
  const open = getOpenShare(plan, distance, offset);
  const place = open > 0 ? road.at(distance, offset) : null;
  const ownPatchiness = getPatchiness(distance, offset);
  const patchiness = place
    ? lerp(ownPatchiness, getPatchiness(place.x, place.z), open)
    : ownPatchiness;
  // The fourth power makes them evenly dark, with soft edges.
  const track = Math.max(
    ...WHEEL_TRACKS.map((middle) => Math.exp(-(((offset - middle) / TRACK_WIDTH) ** 4)))
  );
  const isConcrete =
    outward > STREET.drivingHalfWidth &&
    // Tar covers the mouths of the lanes.
    open === 0 &&
    isWithin(concrete[side], distance);
  // Wheels sweep dust off their tracks, and it gathers along the edge.
  const closedEdge = easeBetween(3.2, 4.6, outward) * lerp(0.5, 1, patchiness);
  // Vehicles turning into a lane keep its mouth clean, and leave the dust in the corners.
  const edge = place
    ? lerp(
        closedEdge,
        getKerbDust(kerbs.getGapToCorner(place.x, place.z), patchiness),
        open
      )
    : closedEdge;
  const middle = 0.25 * easeBetween(0.6, 0.9, patchiness);
  const loose = Math.max(edge * (isConcrete ? 0.65 : 1), middle);
  return {
    dust: loose * (1 - 0.7 * track),
    freshTar: 0,
    wear: track * lerp(0.7, 1, getPatchiness(distance + 9, offset)),
    concrete: isConcrete ? 1 : getOil(plan, distance, offset)
  };
}

// The first pixel of a lane in the picture.
function getLaneCorner(index) {
  return {
    column: ROAD_WIDTH + Math.floor(index / LANE_SPOT.perColumn) * LANE_WIDTH,
    row: (index % LANE_SPOT.perColumn) * LANE_HEIGHT
  };
}

// Paints what lies on the ground along the whole road and in the lanes, with a break wherever it yields. Returns
// { data, width, height }, with four numbers from 0 to 255 per pixel: dust, fresh tar, wear and concrete. Rows go
// along the road and columns across it, from west to east. The lanes have columns of their own, see LANE_SPOT.
function* paintInSteps(map) {
  const { road, lanes, kerbs, potholes, crossings } = map;
  const random = createRandom(SEED);
  const length = road.length + 2 * STREET.overrun;
  const height = Math.round(length / PIXEL.along);
  const plan = {
    road,
    kerbs,
    crossings,
    getPatchiness: createPatchiness(random),
    concrete: {
      west: createStretches(road.end, [14, 42], [25, 80], random),
      east: createStretches(road.end, [14, 42], [25, 80], random)
    }
  };
  const data = new Uint8Array(WIDTH * height * 4);
  const rowAt = (distance) => ((distance + STREET.overrun) / length) * height - 0.5;
  const columnAt = (offset) =>
    ((offset + HALF_WIDTH) / (2 * HALF_WIDTH)) * ROAD_WIDTH - 0.5;
  const distanceAt = (row) => ((row + 0.5) / height) * length - STREET.overrun;
  const offsetAt = (column) =>
    ((column + 0.5) / ROAD_WIDTH) * 2 * HALF_WIDTH - HALF_WIDTH;

  // Calls `change` with the old value and the place, for each pixel in a rectangle.
  function paint(channel, { from, to, left, right }, change) {
    const lastRow = Math.min(height - 1, Math.round(rowAt(to)));
    const lastColumn = Math.min(ROAD_WIDTH - 1, Math.round(columnAt(right)));
    for (let row = Math.max(0, Math.round(rowAt(from))); row <= lastRow; row++) {
      let column = Math.max(0, Math.round(columnAt(left)));
      for (; column <= lastColumn; column++) {
        const i = (row * WIDTH + column) * 4 + CHANNELS.indexOf(channel);
        data[i] =
          255 * clamp(change(data[i] / 255, distanceAt(row), offsetAt(column)), 0, 1);
      }
    }
  }

  function setMix(row, column, mix) {
    CHANNELS.forEach((channel, i) => {
      data[(row * WIDTH + column) * 4 + i] = 255 * clamp(mix[channel], 0, 1);
    });
  }

  for (let row = 0; row < height; row++) {
    for (let column = 0; column < ROAD_WIDTH; column++) {
      setMix(row, column, getBaseMix(plan, distanceAt(row), offsetAt(column)));
    }
    if (row % ROWS_AT_ONCE === 0) yield;
  }
  for (const index of lanes.keys()) {
    const getLaneMix = createLaneMix(map, index, plan.getPatchiness);
    const corner = getLaneCorner(index);
    for (let row = 0; row < LANE_HEIGHT; row++) {
      const along = LANE_SPOT.start + (row + 0.5) * LANE_PIXEL;
      for (let column = 0; column < LANE_WIDTH; column++) {
        const offset = (column + 0.5) * LANE_PIXEL - LANE_REACH;
        setMix(corner.row + row, corner.column + column, getLaneMix(along, offset));
      }
      if (row % ROWS_AT_ONCE === 0) yield;
    }
  }
  for (const repair of createRepairs(map, random)) {
    paint('freshTar', repair, () => 1);
    // Newer tar has neither been polished nor collected as much dust.
    paint('wear', repair, (wear) => wear * 0.3);
    paint('dust', repair, (dust) => dust * 0.7);
  }
  for (const { distance, offset, halfLength, halfWidth, form } of potholes) {
    const areaAround = (reach) => ({
      from: distance - halfLength * reach,
      to: distance + halfLength * reach,
      left: offset - halfWidth * reach,
      right: offset + halfWidth * reach
    });
    // A bad repair, which broke open again in the middle.
    if (form.kind === 'patched') paint('freshTar', areaAround(1.35), () => 1);
    const reach = 2.1;
    paint('dust', areaAround(reach), (dust, atDistance, atOffset) => {
      const away = Math.hypot(
        (atDistance - distance) / halfLength,
        (atOffset - offset) / halfWidth
      );
      return Math.max(dust, 0.4 * easeBetween(reach, 1, away));
    });
  }
  return { data, width: WIDTH, height };
}

// The same picture at once.
export const paintGroundMix = (map) => finishSteps(paintInSteps(map));

// The same picture with many pauses, so that the page does not freeze.
async function paintPatiently(map) {
  const steps = paintInSteps(map);
  let step = steps.next();
  while (!step.done) {
    await patientPause();
    step = steps.next();
  }
  return step.value;
}

// The splat picture for splatting.js. `picture` is the ready one from groundPictures.js, and without it the picture
// is painted now.
export async function createGroundMix(map, picture) {
  const { data, width, height } = picture ?? (await paintPatiently(map));
  const texture = new THREE.DataTexture(data, width, height);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// Where a place on the main road is in the picture, as [across, along] from 0 to 1.
export function getMixSpot(road, distance, offset) {
  return [
    (((offset + HALF_WIDTH) / (2 * HALF_WIDTH)) * ROAD_WIDTH) / WIDTH,
    (distance + STREET.overrun) / (road.length + 2 * STREET.overrun)
  ];
}

// The same for a place in the lane with this number.
export function getLaneMixSpot(road, index, along, offset) {
  const { column, row } = getLaneCorner(index);
  const height = Math.round((road.length + 2 * STREET.overrun) / PIXEL.along);
  return [
    (column + (offset + LANE_REACH) / LANE_PIXEL) / WIDTH,
    (row + (along - LANE_SPOT.start) / LANE_PIXEL) / height
  ];
}
