import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft } from '../../geometry.js';
import { HEIGHTS } from './heights.js';

const PIECES = 14;
// As high as the pieces in roadWear.js, which is above the painted lines.
const LIFT = 0.017;
// A mark this close to the middle of a pothole would flicker through the edge of its picture.
const POTHOLE_ROOM = 2.9;
const MARK_WIDTH = 0.34;
// From the middle of the path of a turning vehicle to its tyres.
const HALF_TRACK = 0.62;
const COLOUR = [0.012, 0.011, 0.01];
const DARKNESS = 0.42;
// Where a turn starts on the main road and ends in the lane, in metres past the arc of the corner and
// from the middle of each road.
const ON_ROAD = { past: 5, offset: 2.9 };
const IN_LANE = { past: 6, offset: 1.5 };
// How far towards the corner of the two paths the curve is pulled.
const PULL = 0.75;

// Places along a turn round one corner, from the main road into the lane.
function createTurn([lane, road]) {
  const [start, finish] = [
    [road, ON_ROAD],
    [lane, IN_LANE]
  ].map(([{ path, side, direction, arcStart }, { past, offset }]) => ({
    outside: path.at(arcStart + direction * past, side * offset),
    inside: path.at(arcStart - direction * past, side * offset)
  }));
  const pullTowards = ({ outside, inside }) =>
    new THREE.Vector2(outside.x, outside.z).lerp(
      new THREE.Vector2(inside.x, inside.z),
      PULL / 2
    );
  const curve = new THREE.CubicBezierCurve(
    new THREE.Vector2(start.outside.x, start.outside.z),
    pullTowards(start),
    pullTowards(finish),
    new THREE.Vector2(finish.outside.x, finish.outside.z)
  );
  return Array.from({ length: PIECES + 1 }, (_, i) => ({
    share: i / PIECES,
    point: curve.getPoint(i / PIECES),
    tangent: curve.getTangent(i / PIECES)
  }));
}

// One dark band that fades away towards its sides and both ends.
function createMark(turn, shift, getHeight) {
  const offsets = [-MARK_WIDTH / 2, 0, MARK_WIDTH / 2];
  const colours = [];
  const rows = turn.map(({ share, point, tangent }) =>
    offsets.map((offset) => {
      const x = point.x - tangent.y * (shift + offset);
      const z = point.y + tangent.x * (shift + offset);
      const strength = offset === 0 ? Math.sin(share * Math.PI) * DARKNESS : 0;
      colours.push(...COLOUR, strength);
      return [x, getHeight(x, z) + LIFT, z];
    })
  );
  return loft(rows).setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
}

// The dark bands that tyres have left at every corner where vehicles turn between the main road and a
// lane.
export function createTyreMarks({ kerbs, road, potholes, surfaceHeightAt }) {
  const getHeight = (x, z) => HEIGHTS.road + surfaceHeightAt(x, z);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 0.7,
    side: THREE.DoubleSide,
    // They lie flat, so both sides fit in one go.
    forceSinglePass: true
  });
  const isClear = ({ point }) =>
    potholes.every(({ x, z }) => Math.hypot(point.x - x, point.y - z) > POTHOLE_ROOM);
  const marks = kerbs.corners
    .filter(({ ends }) => ends[1].path === road)
    .map(({ ends }) => createTurn(ends))
    .filter((turn) => turn.every(isClear))
    .flatMap((turn) =>
      [-HALF_TRACK, HALF_TRACK].map((shift) => createMark(turn, shift, getHeight))
    );
  return new THREE.Mesh(mergeGeometries(marks), material);
}
