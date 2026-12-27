import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { invertRanges, signedOffset } from '../../../shared/map/streetLayout.js';
import { getTarHeight } from '../../../shared/map/roadSurface.js';
import { createRandom } from '../../../shared/random.js';
import { loft, mergeParts } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { chooseSplat } from '../splatting.js';
import { getMixSpot } from './groundMix.js';

const SAMPLE_LENGTH = 3;
const WEAR_SEED = 58;
const KERB_BLOCK_LENGTH = 2.4;
const LANE_VERGE = 0.45;
// Where the shape of the tar is measured. It curves, so it needs a few points.
const TAR_OFFSETS = [0, 1.2, 2.3, 3.4, STREET.tar.edgeOffset].flatMap((offset) =>
  offset === 0 ? [0] : [-offset, offset]
);
const TAR_FOOT = STREET.tar.edgeOffset + STREET.tar.shoulderWidth;
const FOOTPATH_EDGE = STREET.roadHalfWidth + STREET.footpathWidth;

// Small height steps stop flat layers from flickering against each other.
export const HEIGHTS = { sideStreet: 0.012, road: 0.024, parking: 0.03, marking: 0.036 };

function sampleDistances(from, to) {
  const count = Math.max(1, Math.ceil((to - from) / SAMPLE_LENGTH));
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
}

// Strip along the road through cross-section points of [offset, height].
export function stripAlong(road, from, to, crossSection) {
  return loft(
    sampleDistances(from, to).map((distance) =>
      crossSection.map(([offset, y]) => {
        const { x, z } = road.at(distance, offset);
        return [x, y, z];
      })
    )
  );
}

// A strip of the main road that also knows where it is in the picture from groundMix.js.
function splatStripAlong(road, from, to, crossSection) {
  const spots = sampleDistances(from, to).flatMap((distance) =>
    crossSection.flatMap(([offset]) => getMixSpot(road, distance, offset))
  );
  return stripAlong(road, from, to, crossSection).setAttribute(
    'splatSpot',
    new THREE.Float32BufferAttribute(spots, 2)
  );
}

// What is left of a painted line after years of tyres and mud: long pieces with short gaps.
function wearAway(from, to, random) {
  const pieces = [];
  let start = from;
  while (start < to) {
    const end = Math.min(to, start + 1.5 + random() ** 2 * 14);
    pieces.push({ from: start, to: end });
    start = end + 0.3 + random() ** 2 * 5;
  }
  return pieces;
}

function createMarkings(road, crossings, openings, speedBreakers) {
  const random = createRandom(WEAR_SEED);
  const markings = [];
  const paint = (from, to, left, right) =>
    markings.push(
      splatStripAlong(
        road,
        from,
        to,
        [left, right].map((offset) => [offset, HEIGHTS.marking + getTarHeight(offset)])
      )
    );
  const isOnCrossing = (distance) =>
    crossings.some((crossing) => Math.abs(crossing - distance) < 5);

  // The paint of the road stops at a speed breaker, which was laid over it.
  const breakerRanges = speedBreakers
    .filter(({ lane }) => lane === null)
    .map(({ distance, halfLength }) => ({
      from: distance - halfLength,
      to: distance + halfLength
    }));
  const isOnBreaker = (distance) =>
    breakerRanges.some(({ from, to }) => distance + 3 > from && distance < to);

  for (let distance = 0; distance < road.length; distance += 9) {
    if (isOnCrossing(distance) || isOnBreaker(distance)) continue;
    paint(distance, distance + 3, -0.07, 0.07);
  }
  const crossingRanges = crossings.map((distance) => ({
    from: distance - 2,
    to: distance + 2
  }));
  for (const [side, ranges] of Object.entries(openings)) {
    const breaks = [...ranges, ...crossingRanges, ...breakerRanges].sort(
      (a, b) => a.from - b.from
    );
    for (const { from, to } of invertRanges(breaks, -STREET.overrun, road.length)) {
      const offset = signedOffset(side, STREET.drivingHalfWidth);
      for (const piece of wearAway(from, to, random)) {
        paint(piece.from, piece.to, offset - 0.07, offset + 0.07);
      }
    }
  }
  for (const crossing of crossings) {
    for (let offset = -3.85; offset < 4; offset += 1.1) {
      paint(crossing - 1.6, crossing + 1.6, offset - 0.28, offset + 0.28);
    }
  }
  return markings;
}

// Black and yellow blocks. They are long and faded because sharp ones flicker at speed.
function createKerb(road, side, { from, to }) {
  const top = STREET.footpathHeight + 0.06;
  const kerb = { kerbDark: [], kerbYellow: [] };
  const count = Math.ceil((to - from) / KERB_BLOCK_LENGTH);
  for (let i = 0; i < count; i++) {
    const start = from + i * KERB_BLOCK_LENGTH;
    const block = stripAlong(road, start, Math.min(to, start + KERB_BLOCK_LENGTH), [
      [signedOffset(side, STREET.roadHalfWidth), 0],
      [signedOffset(side, STREET.roadHalfWidth), top],
      [signedOffset(side, STREET.roadHalfWidth + 0.2), top]
    ]);
    kerb[i % 2 === 0 ? 'kerbDark' : 'kerbYellow'].push(block);
  }
  return kerb;
}

// Dusty strip outside the white line, where everyone parks.
function createParkingStrips(road) {
  return ['west', 'east'].map((side) =>
    splatStripAlong(road, -STREET.overrun, road.length + STREET.overrun, [
      [signedOffset(side, STREET.drivingHalfWidth), HEIGHTS.parking],
      [signedOffset(side, STREET.roadHalfWidth), HEIGHTS.parking]
    ])
  );
}

function createFootpaths(road, side, openings) {
  const edges = [STREET.roadHalfWidth, FOOTPATH_EDGE].map((o) => signedOffset(side, o));
  const y = STREET.footpathHeight;
  const ranges = invertRanges(openings, -STREET.overrun, road.length + STREET.overrun);
  return ranges.map((range) => {
    const slab = stripAlong(road, range.from, range.to, [
      [edges[0], y],
      [edges[1], y],
      [edges[1], 0]
    ]);
    return { footpath: [slab], ...createKerb(road, side, range) };
  });
}

function createLaneSurface({ path, halfWidth }) {
  const edge = halfWidth - LANE_VERGE;
  return stripAlong(path, 0, path.length, [
    [-edge, HEIGHTS.sideStreet],
    [edge, HEIGHTS.sideStreet]
  ]);
}

function createLaneMarkings({ path, end }) {
  const markings = [];
  if (end === null) return markings;
  for (let along = 16; along < path.length - 3; along += 8) {
    markings.push(
      stripAlong(path, along, along + 2.5, [
        [-0.05, HEIGHTS.sideStreet + 0.008],
        [0.05, HEIGHTS.sideStreet + 0.008]
      ])
    );
  }
  return markings;
}

// Tarmac where a side street crosses the footpath, up to the wall line.
function createJunctionAprons(road, openings) {
  return Object.entries(openings).flatMap(([side, ranges]) =>
    ranges.map(({ from, to }) =>
      stripAlong(road, from, to, [
        [signedOffset(side, STREET.roadHalfWidth), HEIGHTS.sideStreet],
        [signedOffset(side, FOOTPATH_EDGE + 2), HEIGHTS.sideStreet]
      ])
    )
  );
}

// The raised tar in the middle. Its foot ends below the parking strips.
function createCarriageway(road) {
  const offsets = [...TAR_OFFSETS, -TAR_FOOT, TAR_FOOT].sort((a, b) => a - b);
  return splatStripAlong(
    road,
    -STREET.overrun,
    road.length + STREET.overrun,
    offsets.map((offset) => [offset, HEIGHTS.road + getTarHeight(offset)])
  );
}

export function createSurfaces({ road, layout, lanes, crossings, speedBreakers }) {
  const surface = (color, scan) =>
    chooseScan(
      new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 1 }),
      scan
    );
  const materials = {
    carriageway: chooseSplat(surface(0x4a4a4a, 'asphalt'), {
      wear: 0.55,
      freshTar: 0.9,
      dust: 0.8
    }),
    asphalt: surface(0x4a4a4a, 'asphalt'),
    parking: chooseSplat(surface(0x504c46, 'asphalt'), { concrete: 1, dust: 0.95 }),
    footpath: surface(0x7b7164, 'paving'),
    kerbDark: surface(0x2f2e2c, 'plaster'),
    kerbYellow: surface(0x9d7c2b, 'plaster'),
    marking: surface(0x9c998f, 'asphalt'),
    // Paint on the main road, which repairs cover and dust dulls.
    mainMarking: chooseSplat(surface(0x9c998f, 'asphalt'), {
      wear: 0.3,
      freshTar: 0.95,
      dust: 0.45
    })
  };
  const surfaces = mergeParts(materials, [
    { carriageway: [createCarriageway(road)] },
    { asphalt: lanes.map(createLaneSurface) },
    { parking: createParkingStrips(road) },
    { marking: lanes.flatMap(createLaneMarkings) },
    { asphalt: createJunctionAprons(road, layout.openings) },
    { mainMarking: createMarkings(road, crossings, layout.openings, speedBreakers) },
    ...createFootpaths(road, 'west', layout.openings.west),
    ...createFootpaths(road, 'east', layout.openings.east)
  ]);
  // Potholes have to be drawn after the road and before everything else.
  for (const surface of surfaces.children) surface.renderOrder = -3;
  return surfaces;
}
