import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { clamp, easeBetween, lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createNoiseLayer } from '../../noise.js';

const SEED = 3107;
// Metres either side of the middle that the picture covers, and metres per pixel.
const HALF_WIDTH = STREET.roadHalfWidth + 0.2;
const PIXEL = { along: 0.3, across: 0.2 };
// Where wheels roll, in metres from the middle, and half the width of a track.
const WHEEL_TRACKS = [-2.85, -1.35, 1.35, 2.85];
const TRACK_WIDTH = 0.38;
const NOISE_SIZES = [43, 17];
const CROSSING_ROOM = 5;
const BREAKER_ROOM = 1.5;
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

// Stretches of { from, to } with gaps in between, both picked between [least, most] metres.
function createStretches(lengths, gaps, random) {
  const stretches = [];
  let from = lerp(...gaps, random());
  while (from < STREET.endDistance) {
    const to = from + lerp(...lengths, random());
    stretches.push({ from, to });
    from = to + lerp(...gaps, random());
  }
  return stretches;
}

// Repairs in newer tar, as rectangles of { from, to, left, right }: long trenches for pipes, some
// straight across the road, and square patches.
function createRepairs(crossings, speedBreakers, random) {
  const { edgeOffset } = STREET.tar;
  const trenches = createStretches([14, 46], [35, 90], random).map((stretch) => {
    const left = lerp(-3.9, 3, random());
    return { ...stretch, left, right: left + lerp(0.6, 1.1, random()) };
  });
  const cuts = createStretches([0.8, 1.2], [70, 150], random).map((stretch) => ({
    ...stretch,
    left: -edgeOffset,
    right: edgeOffset
  }));
  const patches = createStretches([1.4, 4], [14, 48], random).map((stretch) => {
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

// How much mud side streets have spilled onto the main road, from 0 to 1.
function getSpill(ranges, distance, outward) {
  const near = ranges.some(({ from, to }) => distance > from - 6 && distance < to + 6);
  if (!near) return 0;
  const nearest = Math.min(
    ...ranges.map(({ from, to }) => Math.max(from - distance, distance - to, 0))
  );
  return easeBetween(6, 0, nearest) * easeBetween(1.4, 4.4, outward);
}

// How much of each layer lies at a place, before repairs and potholes.
function getBaseMix({ openings, concrete, getPatchiness }, distance, offset) {
  const outward = Math.abs(offset);
  const side = offset > 0 ? 'east' : 'west';
  const patchiness = getPatchiness(distance, offset);
  const track = Math.max(
    ...WHEEL_TRACKS.map((middle) => Math.exp(-(((offset - middle) / TRACK_WIDTH) ** 2)))
  );
  const isConcrete =
    outward > STREET.drivingHalfWidth && isWithin(concrete[side], distance);
  // Wheels sweep dust off their tracks, and it gathers along the edge.
  const edge = easeBetween(3.1, 4.9, outward) * lerp(0.35, 1, patchiness);
  const spill = getSpill(openings[side], distance, outward) * lerp(0.4, 1, patchiness);
  const middle = 0.75 * easeBetween(0.55, 0.85, patchiness);
  const loose = Math.max(edge * (isConcrete ? 0.65 : 1), spill, middle);
  return {
    dust: loose * (1 - 0.6 * track),
    freshTar: 0,
    wear: track * lerp(0.35, 1, getPatchiness(distance + 9, offset)),
    concrete: isConcrete ? 1 : 0
  };
}

// Paints what lies on the ground along the whole road. Returns { data, width, height }, with four
// numbers from 0 to 255 per pixel: dust, fresh tar, wear and concrete. Rows go along the road and
// columns across it, from west to east.
export function paintGroundMix({ road, layout, crossings, potholes, speedBreakers }) {
  const random = createRandom(SEED);
  const length = road.length + 2 * STREET.overrun;
  const width = Math.round((2 * HALF_WIDTH) / PIXEL.across);
  const height = Math.round(length / PIXEL.along);
  const plan = {
    openings: layout.openings,
    getPatchiness: createPatchiness(random),
    concrete: {
      west: createStretches([14, 42], [25, 80], random),
      east: createStretches([14, 42], [25, 80], random)
    }
  };
  const data = new Uint8Array(width * height * 4);
  const rowAt = (distance) => ((distance + STREET.overrun) / length) * height - 0.5;
  const columnAt = (offset) => ((offset + HALF_WIDTH) / (2 * HALF_WIDTH)) * width - 0.5;
  const distanceAt = (row) => ((row + 0.5) / height) * length - STREET.overrun;
  const offsetAt = (column) => ((column + 0.5) / width) * 2 * HALF_WIDTH - HALF_WIDTH;

  // Calls `change` with the old value and the place, for each pixel in a rectangle.
  function paint(channel, { from, to, left, right }, change) {
    const lastRow = Math.min(height - 1, Math.round(rowAt(to)));
    const lastColumn = Math.min(width - 1, Math.round(columnAt(right)));
    for (let row = Math.max(0, Math.round(rowAt(from))); row <= lastRow; row++) {
      let column = Math.max(0, Math.round(columnAt(left)));
      for (; column <= lastColumn; column++) {
        const i = (row * width + column) * 4 + CHANNELS.indexOf(channel);
        data[i] =
          255 * clamp(change(data[i] / 255, distanceAt(row), offsetAt(column)), 0, 1);
      }
    }
  }

  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const mix = getBaseMix(plan, distanceAt(row), offsetAt(column));
      CHANNELS.forEach((channel, i) => {
        data[(row * width + column) * 4 + i] = 255 * clamp(mix[channel], 0, 1);
      });
    }
  }
  for (const repair of createRepairs(crossings, speedBreakers, random)) {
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
  return { data, width, height };
}

// The splat picture for splatting.js.
export function createGroundMix(map) {
  const { data, width, height } = paintGroundMix(map);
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
    (offset + HALF_WIDTH) / (2 * HALF_WIDTH),
    (distance + STREET.overrun) / (road.length + 2 * STREET.overrun)
  ];
}
