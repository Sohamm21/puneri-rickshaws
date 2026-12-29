import * as THREE from 'three';
import { STREET, TRIPS } from '../../../shared/config.js';
import { clamp, lerp } from '../../../shared/math.js';
import { mergeParts } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { HEIGHTS } from '../street/heights.js';
import { createEdgeLines, placeBeside } from './edgeLines.js';
import { planMarkings } from './markings.js';
import { createQuadSheet } from './quadSheet.js';
import { TRACK_LANE, wearTar } from './tarWear.js';

// A piece is drawn on its own, so that what is out of sight costs nothing.
const PIECE_LENGTH = 100;
const TAR_ROW = 6;
const PATH_HEIGHT = STREET.footpathHeight;
// Kerb blocks are long and faded because sharp ones flicker at speed.
const KERB = { top: PATH_HEIGHT + 0.06, width: 0.2, block: 2.4 };
const KERB_COLOURS = { painted: [0x2f2e2c, 0x9d7c2b], plain: [0x716c62, 0x69645b] };
// Metres that the tar reaches under a kerb, and how far it sinks where a route carries on into the main road.
const TAR_ROOM = 0.15;
// Rows of tar lie closer together where the road turns by more than this between them, in radians.
const BEND = { turn: 0.06, row: 1 };
const LEAD_DROP = 0.012;
// Lines stay this far from a kerb, unless they are meant to be closer.
const PAINT_ROOM = 1;
// Metres from a junction within which two roads can still share their tar, if they meet at a sharp angle.
const OVERLAP_REACH = 25;
// All tar has one height and one look, so it does not matter that roads overlap where they meet.
const TAR_HEIGHT = HEIGHTS.sideStreet;
const PAINT_HEIGHT = TAR_HEIGHT + HEIGHTS.paint;
// How far dust reaches from the kerb and how much there is, and how many repairs, by kind of road.
const WEAR = {
  main: { dustWidth: 2.4, dust: 0.9, repairs: 0.2 },
  avenue: { dustWidth: 1.2, dust: 0.7, repairs: 0.1 },
  highway: { dustWidth: 1.4, dust: 0.75, repairs: 0 },
  street: { dustWidth: 1.4, dust: 0.75, repairs: 0.45 },
  lane: { dustWidth: 1.7, dust: 0.95, repairs: 1 }
};
const NO_WEAR = [0, 0, 0, 0];
// Metres from an opening in the kerb over which the wear of a road fades out, so that two roads agree
// about the tar they share. Up to WEAR_ROOM from it there is none, as their tar can overlap beside a corner.
const WEAR_FADE = 4;
const WEAR_ROOM = 4;

// Sorted places along a road without those that are almost the same.
function sortPlaces(places) {
  return places
    .sort((a, b) => a - b)
    .filter((place, i, all) => i === 0 || place - all[i - 1] > 1e-3);
}

// Places between two others at every multiple of `spacing`, and both ends.
function divide(from, to, spacing) {
  const places = [from, to];
  for (let i = Math.ceil(from / spacing); i * spacing < to; i++) places.push(i * spacing);
  return places;
}

// The pieces of one route: sheets of { tar, footpath, paint } by how far along it they are.
function createPieces(length) {
  const count = Math.ceil(length / PIECE_LENGTH);
  const pieces = Array.from({ length: count }, () => ({
    tar: createQuadSheet('tarWear', 4),
    footpath: createQuadSheet(),
    paint: createQuadSheet('color', 3)
  }));
  return {
    ends: Array.from({ length: count + 1 }, (_, i) => (i * length) / count),
    getPiece: (along) =>
      pieces[clamp(Math.floor((along / length) * count), 0, count - 1)],
    finish: () =>
      pieces.map((piece) =>
        Object.fromEntries(
          Object.entries(piece).map(([name, sheet]) => [name, sheet.finish()])
        )
      )
  };
}

// Places along a path where it bends, so that the edges of the tar follow its kerbs.
function findBends(path) {
  const bends = [];
  for (let along = 0; along < path.length; along += BEND.row) {
    const turn = path.at(along + BEND.row).yaw - path.at(along).yaw;
    if (Math.abs(Math.sin(turn)) > BEND.turn * (BEND.row / TAR_ROW)) bends.push(along);
  }
  return bends;
}

// The tar from kerb to kerb, with dust along the kerbs that are closed.
function addTar({ path, kerbs, kerbHalfWidth, kind, leads }, pieces) {
  const { dustWidth, dust, repairs } = WEAR[kind];
  const closedness = (side, along) =>
    Math.max(
      0,
      ...kerbs
        .filter((kerb) => kerb.side === side)
        .map(({ from, to }) =>
          clamp((Math.min(along - from, to - along) - WEAR_ROOM) / WEAR_FADE, 0, 1)
        )
    );
  const places = sortPlaces([
    ...leads,
    ...findBends(path),
    ...divide(0, path.length, TAR_ROW),
    ...pieces.ends,
    ...kerbs
      .flatMap(({ from, to }) =>
        [0, WEAR_ROOM, WEAR_ROOM + WEAR_FADE].flatMap((room) => [from + room, to - room])
      )
      .filter((along) => along > 0 && along < path.length)
  ]);
  const inner = kerbHalfWidth - dustWidth;
  // Wheel tracks are drawn for lanes at one distance from the middle, so other roads are squeezed to it.
  const squeeze = TRACK_LANE / Math.min(...TRIPS.kinds[kind].lanes.map(Math.abs));
  const offsets = [-kerbHalfWidth, -inner, inner, kerbHalfWidth];
  const rows = places.map((along) => {
    const [left, right] = [closedness(-1, along), closedness(1, along)];
    const patched = Math.min(left, right) * repairs;
    return {
      along,
      wear: [left * dust, 0, 0, right * dust].map((amount, i) => [
        amount,
        patched,
        Math.min(left, right),
        offsets[i] * squeeze
      ]),
      points: offsets.map((offset) => {
        const isEdge = Math.abs(offset) === kerbHalfWidth;
        const isLead = along < 0 || along > path.length;
        if (isEdge && !isLead) {
          const [x, z] = placeBeside(
            path,
            along,
            Math.sign(offset),
            kerbHalfWidth + TAR_ROOM
          );
          return [x, TAR_HEIGHT, z];
        }
        const { x, z } = path.at(along, offset);
        return [x, isLead ? TAR_HEIGHT - LEAD_DROP : TAR_HEIGHT, z];
      })
    };
  });
  rows.slice(1).forEach((next, i) => {
    const row = rows[i];
    const { tar } = pieces.getPiece((row.along + next.along) / 2);
    for (let column = 0; column < offsets.length - 1; column++) {
      const pair = [column, column + 1];
      tar.add(
        pair.map((at) => row.points[at]),
        pair.map((at) => next.points[at]),
        [...pair.map((at) => row.wear[at]), ...pair.map((at) => next.wear[at])]
      );
    }
  });
}

const getKerbColours = ({ kind }) =>
  KERB_COLOURS[kind === 'street' || kind === 'lane' ? 'plain' : 'painted'].map((colour) =>
    new THREE.Color(colour).toArray()
  );

const countBlocks = (length) => Math.max(1, Math.round(length / KERB.block));

// A kerb along a line of [outer, inner] pairs of places [x, z].
function addKerb(paint, pairs, colour) {
  const extra = [colour, colour, colour, colour];
  const edges = pairs.map(([[x, z], [innerX, innerZ]]) => [
    [x, 0, z],
    [x, KERB.top, z],
    [innerX, KERB.top, innerZ]
  ]);
  edges.slice(1).forEach((there, i) => {
    paint.add(edges[i].slice(0, 2), there.slice(0, 2), extra);
    paint.add(edges[i].slice(1), there.slice(1), extra);
  });
}

// The footpath and the kerb along a part of a route where they are a plain strip.
function addStrip(route, { side, from, to }, pieces) {
  const { path, kerbHalfWidth, halfWidth } = route;
  const colours = getKerbColours(route);
  const count = countBlocks(to - from);
  const rows = Array.from({ length: count + 1 }, (_, i) => {
    const along = from + ((to - from) * i) / count;
    return {
      along,
      places: [kerbHalfWidth, kerbHalfWidth + KERB.width, halfWidth].map((width) =>
        placeBeside(path, along, side, width)
      )
    };
  });
  rows.slice(1).forEach((next, i) => {
    const row = rows[i];
    const { footpath, paint } = pieces.getPiece((row.along + next.along) / 2);
    const both = [row.places, next.places];
    footpath.add(
      ...both.map(([kerb, , wall]) => [kerb, wall].map(([x, z]) => [x, PATH_HEIGHT, z]))
    );
    addKerb(
      paint,
      both.map(([kerb, inner]) => [kerb, inner]),
      colours[i % 2]
    );
  });
}

// Moves a line of [x, z] to its right, where the footpath is.
function shiftRight(points, distance) {
  const directions = points.slice(1).map(([x, z], i) => {
    const [dx, dz] = [x - points[i][0], z - points[i][1]];
    const length = Math.hypot(dx, dz) || 1;
    return [dx / length, dz / length];
  });
  return points.map(([x, z], i) => {
    const before = directions[Math.max(0, i - 1)];
    const after = directions[Math.min(directions.length - 1, i)];
    const [dx, dz] = [before[0] + after[0], before[1] + after[1]];
    // Longer in a bend, so that the kerb keeps its width.
    const size = Math.max(1, (dx * dx + dz * dz) / 2);
    return [x - (dz / size) * distance, z + (dx / size) * distance];
  });
}

// Cuts a line of pairs into `count` parts of the same length.
function cutLine(pairs, count) {
  const lengths = [0];
  pairs.slice(1).forEach(([[x, z]], i) => {
    const [fromX, fromZ] = pairs[i][0];
    lengths.push(lengths[i] + Math.hypot(x - fromX, z - fromZ));
  });
  const total = lengths.at(-1);
  const pairAt = (length) => {
    const next = Math.max(
      1,
      lengths.findIndex((value) => value >= length - 1e-6)
    );
    const share = (length - lengths[next - 1]) / (lengths[next] - lengths[next - 1] || 1);
    return pairs[next].map((place, i) =>
      place.map((value, axis) => lerp(pairs[next - 1][i][axis], value, share))
    );
  };
  return Array.from({ length: count }, (_, i) => {
    const [from, to] = [(i * total) / count, ((i + 1) * total) / count];
    const inside = pairs.filter(
      (_pair, j) => lengths[j] > from + 0.05 && lengths[j] < to - 0.05
    );
    return [pairAt(from), ...inside, pairAt(to)];
  });
}

// A corner of createEdgeLines: its footpath, its kerb, and the tar in front of it.
function addCorner({ from, to, kerb, wall, tar }, routes, allPieces) {
  const runs = [from, to].filter(Boolean);
  const { index, from: start, to: end } = runs[0];
  // The end of the first run that is at the corner.
  const isAtEnd = (runs[0] === from) === (runs[0].side === 1);
  const {
    tar: tarSheet,
    footpath,
    paint
  } = allPieces[index].getPiece(isAtEnd ? end : start);
  footpath.addOutline([...kerb, ...[...wall].reverse()], PATH_HEIGHT);
  if (tar.length > 0) {
    tarSheet.addOutline([...kerb, ...[...tar].reverse()], TAR_HEIGHT, NO_WEAR);
  }
  // The bigger road says how the kerb is painted.
  const [{ index: biggest }] = [...runs].sort(
    (one, other) => routes[other.index].halfWidth - routes[one.index].halfWidth
  );
  const colours = getKerbColours(routes[biggest]);
  const inner = shiftRight(kerb, KERB.width);
  const length = kerb
    .slice(1)
    .reduce((sum, [x, z], i) => sum + Math.hypot(x - kerb[i][0], z - kerb[i][1]), 0);
  // The colours go on from one strip and lead to the next. Strips begin with the first colour, seen in the
  // direction of their road.
  const getColourAt = (run, isStart) => {
    if (!run) return 0;
    return isStart === (run.side === 1) ? 0 : (countBlocks(run.to - run.from) - 1) % 2;
  };
  const first = 1 - getColourAt(from, false);
  const last = 1 - getColourAt(to, true);
  let count = countBlocks(length);
  if (runs.length === 2 && (first + count - 1) % 2 !== last) {
    count += length / count > KERB.block || count === 1 ? 1 : -1;
  }
  const pairs = kerb.map((place, i) => [place, inner[i]]);
  cutLine(pairs, count).forEach((block, i) =>
    addKerb(paint, block, colours[(first + i) % 2])
  );
}

// The painted lines and crossings. Nothing is painted on the tar of another road.
function addMarkings(route, index, kinds, network, pieces) {
  const { path, junctions, kerbHalfWidth } = route;
  // Only here can there be other tar, which is slow to look for.
  const isNearJunction = (along) =>
    junctions.some(
      ({ from, to }) => along > from - OVERLAP_REACH && along < to + OVERLAP_REACH
    );
  for (const marking of planMarkings(route, kinds)) {
    const { from, to, left, right, slant, colour, shade } = marking;
    const [here, there] = [from, to].map((along) =>
      [
        [along, left],
        [along + slant, right]
      ].map(([place, offset]) => {
        const { x, z } = path.at(place, offset);
        return [x, PAINT_HEIGHT, z];
      })
    );
    const centre = [0, 1, 2].map((axis) => (here[0][axis] + there[1][axis]) / 2);
    const isCrossed =
      (isNearJunction(from) || isNearJunction(to)) &&
      [...here, ...there, centre].some(([x, , z]) =>
        network.isOnCrossingTar(index, x, z)
      );
    // Where roads merge, the lines of one can end up on the kerb of the other.
    const planned = kerbHalfWidth - Math.max(Math.abs(left), Math.abs(right));
    const room = Math.min(PAINT_ROOM, planned - 0.1);
    const isAtKerb =
      (isNearJunction(from) || isNearJunction(to)) &&
      [...here, ...there].some(([x, , z]) => network.getKerbGap(x, z) > -room);
    if (isCrossed || isAtKerb) continue;
    const value = new THREE.Color(colour).multiplyScalar(shade).toArray();
    pieces.getPiece((from + to) / 2).paint.add(here, there, [value, value, value, value]);
  }
}

// The tar, the footpaths and the paint of the roads around the main road.
export function createRouteSurfaces({ network }) {
  const surface = (options, scan) =>
    chooseScan(
      new THREE.MeshStandardMaterial({
        side: THREE.DoubleSide,
        roughness: 1,
        ...options
      }),
      scan
    );
  const materials = {
    tar: wearTar(surface({ color: 0x4a4a4a }, 'asphalt')),
    footpath: surface({ color: 0x7b7164 }, 'paving'),
    // Lines and kerbs share one material, which saves a draw call for every piece.
    paint: surface({ vertexColors: true }, 'asphalt')
  };
  const kinds = Object.fromEntries(network.routes.map(({ id, kind }) => [id, kind]));
  const group = new THREE.Group();
  const { routes } = network;
  const allPieces = routes.map(({ path }) => createPieces(path.length));
  const { runs, corners } = createEdgeLines(network);
  for (const run of runs) addStrip(routes[run.index], run, allPieces[run.index]);
  for (const corner of corners) addCorner(corner, routes, allPieces);
  routes.forEach((route, index) => {
    const pieces = allPieces[index];
    addTar(route, pieces);
    addMarkings(route, index, kinds, network, pieces);
    for (const piece of pieces.finish()) group.add(mergeParts(materials, [piece]));
  });
  return group;
}
