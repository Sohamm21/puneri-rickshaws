import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { invertRanges, signedOffset } from '../../../shared/map/streetLayout.js';
import { box, loft, mergeParts } from '../../geometry.js';
import {
  applyGroundUvs,
  createAsphaltTexture,
  createPavingTexture
} from '../groundTextures.js';

const SAMPLE_LENGTH = 3;
const TILE_SIZE = 4;
const KERB_BLOCK_LENGTH = 2.4;
const LANE_VERGE = 0.45;
const FOOTPATH_EDGE = STREET.roadHalfWidth + STREET.footpathWidth;

// Small height steps stop flat layers from flickering against each other.
const HEIGHTS = { sideStreet: 0.012, road: 0.024, parking: 0.03, marking: 0.036 };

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

function createMarkings(road, crossings, openings) {
  const markings = [];
  const y = HEIGHTS.marking;
  const isOnCrossing = (distance) =>
    crossings.some((crossing) => Math.abs(crossing - distance) < 5);

  for (let distance = 0; distance < road.length; distance += 9) {
    if (isOnCrossing(distance)) continue;
    markings.push(
      stripAlong(road, distance, distance + 3, [
        [-0.07, y],
        [0.07, y]
      ])
    );
  }
  const crossingRanges = crossings.map((distance) => ({
    from: distance - 2,
    to: distance + 2
  }));
  for (const [side, ranges] of Object.entries(openings)) {
    const breaks = [...ranges, ...crossingRanges].sort((a, b) => a.from - b.from);
    for (const { from, to } of invertRanges(breaks, -STREET.overrun, road.length)) {
      const offset = signedOffset(side, STREET.drivingHalfWidth);
      markings.push(
        stripAlong(road, from, to, [
          [offset - 0.07, y],
          [offset + 0.07, y]
        ])
      );
    }
  }
  for (const crossing of crossings) {
    for (let offset = -4.9; offset < 5; offset += 1.1) {
      markings.push(
        stripAlong(road, crossing - 1.6, crossing + 1.6, [
          [offset - 0.28, y],
          [offset + 0.28, y]
        ])
      );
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
    stripAlong(road, -STREET.overrun, road.length + STREET.overrun, [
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

export function createSurfaces({ road, layout, lanes, crossings }) {
  const surface = (color, map = null) =>
    new THREE.MeshStandardMaterial({ color, map, side: THREE.DoubleSide, roughness: 1 });
  const asphalt = createAsphaltTexture();
  const materials = {
    asphalt: surface(0x8f8c88, asphalt),
    patch: surface(0x767370, asphalt),
    parking: surface(0xa0958a, asphalt),
    footpath: surface(0x9d9488, createPavingTexture()),
    kerbDark: surface(0x3a3936, asphalt),
    kerbYellow: surface(0xc29a35, asphalt),
    marking: surface(0xd6d4cb, asphalt)
  };
  const carriageway = stripAlong(road, -STREET.overrun, road.length + STREET.overrun, [
    [-STREET.roadHalfWidth, HEIGHTS.road],
    [STREET.roadHalfWidth, HEIGHTS.road]
  ]);
  const surfaces = mergeParts(materials, [
    { asphalt: [carriageway, ...lanes.map(createLaneSurface)] },
    { parking: createParkingStrips(road) },
    { marking: lanes.flatMap(createLaneMarkings) },
    { asphalt: createJunctionAprons(road, layout.openings) },
    { marking: createMarkings(road, crossings, layout.openings) },
    ...createFootpaths(road, 'west', layout.openings.west),
    ...createFootpaths(road, 'east', layout.openings.east),
    createPotholePatches(road)
  ]);
  surfaces.children.forEach(({ geometry }) => applyGroundUvs(geometry, TILE_SIZE));
  return surfaces;
}

// Darker repair patches, because no Pune road is one smooth colour.
function createPotholePatches(road) {
  const patches = [];
  for (let distance = 30; distance < road.length; distance += 37) {
    const { x, z } = road.at(distance, ((distance * 7) % 6) - 3);
    patches.push(box(1.6, 0.004, 2.4, x, HEIGHTS.road + 0.004, z));
  }
  return { patch: patches };
}
