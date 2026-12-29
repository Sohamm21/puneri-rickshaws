import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { invertRanges, signedOffset } from '../../../shared/street/streetLayout.js';
import { getTarHeight } from '../../../shared/street/roadSurface.js';
import { createRandom } from '../../../shared/random.js';
import { loft, mergeParts } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { chooseSplat } from '../splatting.js';
import { createFootpaths, findClosedEdges } from './footpaths.js';
import { getMixSpot } from './groundMix.js';
import { HEIGHTS } from './heights.js';
import { createLaneMarkings, createLaneSurfaces } from './laneSurfaces.js';

export { HEIGHTS };

const SAMPLE_LENGTH = 3;
const WEAR_SEED = 58;
// Where the shape of the tar is measured. It curves, so it needs a few points.
const TAR_OFFSETS = [0, 1.2, 2.3, 3.4, STREET.tar.edgeOffset].flatMap((offset) =>
  offset === 0 ? [0] : [-offset, offset]
);
const TAR_FOOT = STREET.tar.edgeOffset + STREET.tar.shoulderWidth;

function sampleDistances(from, to) {
  const count = Math.max(1, Math.ceil((to - from) / SAMPLE_LENGTH));
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
}

// Strip along the road through cross-section points of [offset, height, raised], where `raised` is 1 for
// what lies on the tar, which runs down at an open end.
export function stripAlong(road, from, to, crossSection) {
  return loft(
    sampleDistances(from, to).map((distance) =>
      crossSection.map(([offset, y, raised = 0]) => {
        const { x, z } = road.at(distance, offset);
        const lost = raised * getTarHeight(offset) * (1 - road.getHeightShare(distance));
        return [x, y - lost, z];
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

function createMarkings({ road, kerbs, crossings, speedBreakers }) {
  const random = createRandom(WEAR_SEED);
  const markings = [];
  const paint = (from, to, left, right) =>
    markings.push(
      splatStripAlong(
        road,
        from,
        to,
        [left, right].map((offset) => [offset, HEIGHTS.marking + getTarHeight(offset), 1])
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

  const last = Math.min(road.length, road.drawnTo);
  for (let distance = Math.max(0, road.drawnFrom); distance < last; distance += 9) {
    if (isOnCrossing(distance) || isOnBreaker(distance)) continue;
    paint(distance, distance + 3, -0.07, 0.07);
  }
  const crossingRanges = crossings.map((distance) => ({
    from: distance - 2,
    to: distance + 2
  }));
  for (const [side, ranges] of Object.entries(kerbs.openings)) {
    const breaks = [...ranges, ...crossingRanges, ...breakerRanges].sort(
      (a, b) => a.from - b.from
    );
    for (const { from, to } of invertRanges(breaks, road.drawnFrom, last)) {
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

// Dusty strip outside the white line, where everyone parks. Lanes interrupt it.
function createParkingStrips(road, kerbs) {
  return ['west', 'east'].flatMap((side) =>
    findClosedEdges(road, kerbs, side).map(({ from, to }) =>
      splatStripAlong(road, from, to, [
        [signedOffset(side, STREET.drivingHalfWidth), HEIGHTS.parking],
        [signedOffset(side, STREET.roadHalfWidth), HEIGHTS.parking]
      ])
    )
  );
}

// The raised tar in the middle. Its foot ends below the parking strips.
function createCarriageway(road) {
  const offsets = [...TAR_OFFSETS, -TAR_FOOT, TAR_FOOT].sort((a, b) => a - b);
  return splatStripAlong(
    road,
    road.drawnFrom,
    road.drawnTo,
    offsets.map((offset) => [offset, HEIGHTS.road + getTarHeight(offset), 1])
  );
}

// The ground of the street. The main road and its lanes share one tar, which groundMix.js wears down.
export function createSurfaces(map) {
  const { road, kerbs } = map;
  const surface = (color, scan) =>
    chooseScan(
      new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 1 }),
      scan
    );
  const materials = {
    carriageway: chooseSplat(surface(0x565450, 'asphalt'), {
      wear: 0.95,
      oil: 0.6,
      freshTar: 0.9,
      dust: 0.85
    }),
    parking: chooseSplat(surface(0x504c46, 'asphalt'), { concrete: 1, dust: 0.95 }),
    footpath: surface(0x7b7164, 'paving'),
    kerbDark: surface(0x2f2e2c, 'plaster'),
    kerbYellow: surface(0x9d7c2b, 'plaster'),
    // Repairs cover the paint, dust dulls it and wheels rub it off.
    marking: chooseSplat(surface(0x9c998f, 'asphalt'), {
      wear: 0.75,
      freshTar: 0.95,
      dust: 0.45
    })
  };
  const surfaces = mergeParts(materials, [
    { carriageway: [createCarriageway(road), ...createLaneSurfaces(map)] },
    { parking: createParkingStrips(road, kerbs) },
    { marking: [...createMarkings(map), ...createLaneMarkings(map)] },
    ...createFootpaths(map)
  ]);
  // Potholes have to be drawn after the road and before everything else.
  for (const surface of surfaces.children) surface.renderOrder = -3;
  return surfaces;
}
