import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { findMeeting } from '../../../shared/street/laneCorners.js';
import { getTarHeight } from '../../../shared/street/roadSurface.js';
import { signedOffset } from '../../../shared/street/streetLayout.js';
import { loft } from '../../geometry.js';
import { getLaneMixSpot, getMixSpot } from './groundMix.js';
import { HEIGHTS } from './heights.js';

const ROW_LENGTH = 5;
const { edgeOffset, shoulderWidth } = STREET.tar;
const APRON = {
  rowLength: 1.5,
  offsets: [edgeOffset, edgeOffset + shoulderWidth, 5.6, STREET.roadHalfWidth]
};
// Worn paint across the mouth, measured from the middle of the main road. Stripes lie where people walk
// on along the footpath, and the line in front of them only on the half that comes out.
const ZEBRA = { near: 7, far: 9.1, gap: 1.1, halfWidth: 0.26, edgeRoom: 0.5 };
const STOP_LINE = { offset: 10.1, width: 0.3 };
const CENTRE_LINE = { from: 17, gap: 9, length: 2.5, halfWidth: 0.045, leastLane: 4.2 };

// Rows between two distances, at most `spacing` metres apart.
function divide(from, to, spacing) {
  const count = Math.max(1, Math.ceil((to - from) / spacing));
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
}

// A surface through rows of { x, y, z, spot }, where `spot` is its place in the picture from
// groundMix.js.
function createSplatSurface(rows) {
  return loft(rows.map((row) => row.map(({ x, y, z }) => [x, y, z]))).setAttribute(
    'splatSpot',
    new THREE.Float32BufferAttribute(
      rows.flat().flatMap(({ spot }) => spot),
      2
    )
  );
}

// A point on a lane, `outward` metres from the middle of the main road in a line along the lane.
function findOnLane(road, { path, side }, offset, outward) {
  return findMeeting(
    { path, offset },
    { path: road, offset: signedOffset(side, outward) },
    path.at(outward, offset)
  );
}

function getLaneSpot(road, lane, index, { x, z }) {
  const { distance, offset } = lane.path.nearest(x, z);
  return getLaneMixSpot(road, index, distance, offset);
}

// The tar of a lane, from the edge of the main road to its end.
function createLaneTar(road, lane, index) {
  const { path, kerbHalfWidth, end } = lane;
  // A lane that runs into another one ends below its tar.
  const y = end === null ? HEIGHTS.joinedLane : HEIGHTS.sideStreet;
  const offsets = [-kerbHalfWidth, kerbHalfWidth];
  const mouth = offsets.map((offset) =>
    findOnLane(road, lane, offset, STREET.roadHalfWidth)
  );
  const start = Math.max(...mouth.map(({ x, z }) => path.nearest(x, z).distance)) + 0.5;
  const rows = [
    mouth,
    ...divide(start, path.length, ROW_LENGTH).map((along) =>
      offsets.map((offset) => path.at(along, offset))
    )
  ];
  return createSplatSurface(
    rows.map((row) =>
      row.map(({ x, z }) => ({ x, y, z, spot: getLaneSpot(road, lane, index, { x, z }) }))
    )
  );
}

// The tar between a rounded corner and the straight edges of the two roads.
function createCornerTar(road, lanes, { arc, tip, ends }) {
  const outline = [tip, ...arc];
  const { lane } = ends[0];
  const index = lanes.indexOf(lane);
  const vertices = outline.flatMap(([x, z]) => [x, HEIGHTS.sideStreet, z]);
  const spots = outline.flatMap(([x, z]) => getLaneSpot(road, lane, index, { x, z }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('splatSpot', new THREE.Float32BufferAttribute(spots, 2));
  geometry.setIndex(arc.slice(1).flatMap((_, i) => [0, i + 1, i + 2]));
  geometry.computeVertexNormals();
  return geometry;
}

// Tar over the parking strip at the mouth of a lane. It runs down from the edge of the main road without
// a step.
function createApron(road, side, { from, to }, kerbs) {
  return createSplatSurface(
    divide(from, to, APRON.rowLength).map((distance) =>
      APRON.offsets.map((outward) => {
        const offset = signedOffset(side, outward);
        const share = kerbs.getMouthShare(offset, distance);
        const { x, z } = road.at(distance, offset);
        const y = HEIGHTS.road + getTarHeight(offset, share);
        return { x, y, z, spot: getMixSpot(road, distance, offset) };
      })
    )
  );
}

// All tar of the lanes and their mouths.
export function createLaneSurfaces({ road, lanes, kerbs }) {
  return [
    ...lanes.map((lane, index) => createLaneTar(road, lane, index)),
    ...kerbs.corners.map((corner) => createCornerTar(road, lanes, corner)),
    ...Object.entries(kerbs.openings).flatMap(([side, openings]) =>
      openings.map((opening) => createApron(road, side, opening, kerbs))
    )
  ];
}

// The paint in the lanes: what is left of a zebra crossing and a line to stop at, and in wide lanes
// a line along the middle.
export function createLaneMarkings({ road, lanes }) {
  const markings = [];
  const y = HEIGHTS.sideStreet + HEIGHTS.paint;

  lanes.forEach((lane, index) => {
    const { path, end, name, halfWidth, kerbHalfWidth } = lane;
    if (end === null) return;
    const paint = (rows) =>
      markings.push(
        createSplatSurface(
          rows.map((row) =>
            row.map(({ x, z }) => ({
              x,
              y,
              z,
              spot: getLaneSpot(road, lane, index, { x, z })
            }))
          )
        )
      );
    // Paints between two distances from the main road and two offsets from the middle of the lane.
    const paintAcross = (near, far, left, right) =>
      paint(
        [near, far].map((outward) =>
          [left, right].map((offset) => findOnLane(road, lane, offset, outward))
        )
      );

    if (name) {
      const reach = kerbHalfWidth - ZEBRA.edgeRoom;
      const count = Math.floor((2 * reach) / ZEBRA.gap) + 1;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * ZEBRA.gap;
        const { near, far, halfWidth: half } = ZEBRA;
        paintAcross(near, far, offset - half, offset + half);
      }
    }
    // Everybody keeps left, so whoever comes out does so on the right seen from the main road.
    const { offset: stop, width } = STOP_LINE;
    paintAcross(stop, stop + width, 0.15, kerbHalfWidth - 0.3);

    if (halfWidth < CENTRE_LINE.leastLane) return;
    const { from, gap, length, halfWidth: half } = CENTRE_LINE;
    for (let along = from; along < path.length - 3; along += gap) {
      paint(
        [along, along + length].map((distance) =>
          [-half, half].map((offset) => path.at(distance, offset))
        )
      );
    }
  });
  return markings;
}
