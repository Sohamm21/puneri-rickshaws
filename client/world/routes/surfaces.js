import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { clamp } from '../../../shared/math.js';
import { mergeParts } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { HEIGHTS } from '../street/heights.js';
import { planMarkings } from './markings.js';
import { createQuadSheet } from './quadSheet.js';
import { wearTar } from './tarWear.js';

// A piece is drawn on its own, so that what is out of sight costs nothing.
const PIECE_LENGTH = 100;
const TAR_ROW = 6;
const PATH_HEIGHT = STREET.footpathHeight;
// Kerb blocks are long and faded because sharp ones flicker at speed.
const KERB = { top: PATH_HEIGHT + 0.06, width: 0.2, block: 2.4 };
const KERB_COLOURS = { painted: [0x2f2e2c, 0x9d7c2b], plain: [0x716c62, 0x69645b] };
// Close to its ends a footpath can meet the curve of a corner, so it is looked at more closely there.
const CORNER = { reach: 9, row: 0.3, step: 0.1, probe: 0.05 };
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
const NO_WEAR = [0, 0];
// Metres from an opening in the kerb over which the wear of a road fades out, so that two roads agree
// about the tar they share.
const WEAR_FADE = 4;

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
    tar: createQuadSheet('tarWear', 2),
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

// The tar from kerb to kerb, with dust along the kerbs that are closed.
function addTar({ path, kerbs, kerbHalfWidth, kind }, pieces) {
  const { dustWidth, dust, repairs } = WEAR[kind];
  const closedness = (side, along) =>
    Math.max(
      0,
      ...kerbs
        .filter((kerb) => kerb.side === side)
        .map(({ from, to }) =>
          clamp(Math.min(along - from, to - along) / WEAR_FADE, 0, 1)
        )
    );
  const places = sortPlaces([
    ...divide(0, path.length, TAR_ROW),
    ...pieces.ends,
    ...kerbs
      .flatMap(({ from, to }) => [from, from + WEAR_FADE, to - WEAR_FADE, to])
      .filter((along) => along > 0 && along < path.length)
  ]);
  const inner = kerbHalfWidth - dustWidth;
  const offsets = [-kerbHalfWidth, -inner, inner, kerbHalfWidth];
  const rows = places.map((along) => {
    const [left, right] = [closedness(-1, along), closedness(1, along)];
    const patched = Math.min(left, right) * repairs;
    return {
      along,
      wear: [left * dust, 0, 0, right * dust].map((amount) => [amount, patched]),
      points: offsets.map((offset) => {
        const { x, z } = path.at(along, offset);
        return [x, TAR_HEIGHT, z];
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

// Where the footpath begins and ends on one side of a route, as its distances from the middle. Tar of any
// road and the curves of the corners are left out. It is null if there is only tar.
function findFootpath({ path, kerbHalfWidth, halfWidth }, side, along, isOnTar) {
  const isTar = (outward) => {
    const { x, z } = path.at(along, side * outward);
    return isOnTar(x, z);
  };
  const whole = { inner: kerbHalfWidth, outer: halfWidth };
  // Most of it is paved from kerb to wall, which three looks tell.
  const looks = [
    kerbHalfWidth + CORNER.probe,
    (kerbHalfWidth + halfWidth) / 2,
    halfWidth
  ];
  if (!looks.some(isTar)) return whole;
  const count = Math.round((halfWidth - kerbHalfWidth) / CORNER.step);
  const isPaved = Array.from(
    { length: count },
    (_, i) => !isTar(kerbHalfWidth + CORNER.probe + i * CORNER.step)
  );
  const first = isPaved.indexOf(true);
  if (first < 0) return null;
  const next = isPaved.indexOf(false, first);
  return {
    inner: kerbHalfWidth + first * CORNER.step,
    outer: next < 0 ? halfWidth : kerbHalfWidth + next * CORNER.step
  };
}

// The footpath and the kerb along one closed part of an edge, and the tar in front of a round corner.
function addFootpath(route, index, { side, from, to }, network, pieces) {
  const { path, kerbHalfWidth, halfWidth, kind } = route;
  const isPainted = kind !== 'street' && kind !== 'lane';
  const colours = KERB_COLOURS[isPainted ? 'painted' : 'plain'].map((colour) =>
    new THREE.Color(colour).toArray()
  );
  const isNearEnd = (along) => Math.min(along - from, to - along) < CORNER.reach;
  const places = sortPlaces([
    ...divide(from, to, KERB.block),
    ...pieces.ends.filter((along) => along > from && along < to),
    ...divide(from, Math.min(to, from + CORNER.reach), CORNER.row),
    ...divide(Math.max(from, to - CORNER.reach), to, CORNER.row)
  ]);
  const isWhole = ({ ends }) => ends?.inner === kerbHalfWidth && ends.outer === halfWidth;
  const needed = new Set([...divide(from, to, KERB.block), ...pieces.ends]);
  // Close rows are only kept where the footpath is not a plain strip.
  const rows = places
    .map((along) => ({
      along,
      ends: isNearEnd(along)
        ? findFootpath(route, side, along, network.isOnTar)
        : { inner: kerbHalfWidth, outer: halfWidth }
    }))
    .filter(
      (row, i, all) =>
        needed.has(row.along) ||
        all.slice(Math.max(0, i - 1), i + 2).some((near) => !isWhole(near))
    );
  const point = (along, outward, y) => {
    const { x, z } = path.at(along, side * outward);
    return [x, y, z];
  };

  rows.slice(1).forEach((next, i) => {
    const row = rows[i];
    const middle = (row.along + next.along) / 2;
    const { tar, footpath, paint } = pieces.getPiece(middle);
    const both = [row, next];
    if (both.some(({ ends }) => !ends || ends.inner > kerbHalfWidth)) {
      const [here, there] = both.map(({ along }) =>
        [kerbHalfWidth, halfWidth].map((outward) => point(along, outward, TAR_HEIGHT))
      );
      tar.add(here, there, [NO_WEAR, NO_WEAR, NO_WEAR, NO_WEAR]);
    }
    if (!row.ends || !next.ends) return;
    footpath.add(
      ...both.map(({ along, ends }) =>
        [ends.inner, ends.outer].map((outward) => point(along, outward, PATH_HEIGHT))
      )
    );
    // The other road at a corner draws its own half of the curve.
    const [x, , z] = point(middle, (row.ends.inner + next.ends.inner) / 2, 0);
    if (isNearEnd(middle) && !network.isOwnKerb(index, x, z)) return;
    const colour = colours[Math.floor(middle / KERB.block) % 2];
    const [here, there] = both.map(({ along, ends: { inner } }) => [
      point(along, inner, 0),
      point(along, inner, KERB.top),
      point(along, inner + KERB.width, KERB.top)
    ]);
    const extra = [colour, colour, colour, colour];
    paint.add(here.slice(0, 2), there.slice(0, 2), extra);
    paint.add(here.slice(1), there.slice(1), extra);
  });
}

// The painted lines and crossings. Nothing is painted on the tar of another road.
function addMarkings(route, index, kinds, network, pieces) {
  const { path, junctions } = route;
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
    if (isCrossed) continue;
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
  network.routes.forEach((route, index) => {
    const pieces = createPieces(route.path.length);
    addTar(route, pieces);
    for (const kerb of route.kerbs) addFootpath(route, index, kerb, network, pieces);
    addMarkings(route, index, kinds, network, pieces);
    for (const piece of pieces.finish()) group.add(mergeParts(materials, [piece]));
  });
  return group;
}
