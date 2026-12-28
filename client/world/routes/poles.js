import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { isAtGate } from '../../../shared/street/routeLandmarks.js';
import { createInstances, mergeColoured } from '../../geometry.js';
import { pole } from '../street/pole.js';

// The kinds of roads with poles. Wide roads have their cables below the ground.
const KINDS = ['street', 'lane'];
const HEIGHT = 7.6;
const SPACING = 27;
// From the wall behind the footpath to the middle of a pole, where nobody drives against it.
const FROM_WALL = 0.12;
// Metres of wall that a pole keeps free on both sides, and to trees and lamps.
const FROM_WALL_END = 3;
const ROOM = 1;
// Wires reach over a junction, but not over a longer gap.
const LONGEST_WIRE = SPACING * 1.8;
// How high each wire hangs at a pole, how deep it sags, and where it is fixed to the crossbar.
const WIRES = [
  { height: 6.95, sag: 0.7, across: -0.55 },
  { height: 7.35, sag: 1, across: 0 },
  { height: 7.35, sag: 0.6, across: 0.6 }
];
const WIRE_PIECES = 4;

// A concrete pole with two iron crossbars.
function createPoleModel() {
  return mergeColoured({ concrete: 0x8d8a83, iron: 0x3a3d3f }, [
    {
      concrete: [pole([0, 0, 0], [0, HEIGHT, 0], 0.13, 0.09)],
      iron: [6.9, 7.3].map((y) => pole([-0.7, y, 0], [0.7, y, 0], 0.035))
    }
  ]);
}

// Places for poles along one side of a road, wherever it has a wall and nothing else stands there.
function placePoles(route, side, things) {
  const { path, halfWidth, walls } = route;
  const places = [];
  for (let along = SPACING / 2; along < path.length; along += SPACING) {
    const hasWall = walls.some(
      (wall) =>
        wall.side === side &&
        along > wall.from + FROM_WALL_END &&
        along < wall.to - FROM_WALL_END
    );
    const { x, z, yaw } = path.at(along, side * (halfWidth - FROM_WALL));
    const isFree = things.every((thing) => Math.hypot(thing.x - x, thing.z - z) > ROOM);
    if (hasWall && isFree && !isAtGate(route, side, along, ROOM))
      places.push({ x, y: STREET.footpathHeight, z, yaw });
  }
  return places;
}

// The points of the wires between two poles, two for each straight piece.
function hangWires(one, other) {
  const fixAt = ({ x, y, z, yaw }, { height, across }) =>
    new THREE.Vector3(x + Math.cos(yaw) * across, y + height, z - Math.sin(yaw) * across);
  return WIRES.flatMap((wire) => {
    const [from, to] = [fixAt(one, wire), fixAt(other, wire)];
    const points = Array.from({ length: WIRE_PIECES + 1 }, (_, i) => {
      const share = i / WIRE_PIECES;
      const point = from.clone().lerp(to, share);
      point.y -= 4 * share * (1 - share) * wire.sag;
      return point;
    });
    return points.slice(1).flatMap((point, i) => [points[i], point]);
  });
}

// Electric poles along the narrower roads, with wires that sag from one to the next. The wires of each road
// are one line, so that those out of sight cost nothing.
export function createRoutePoles({ network, layout }) {
  const things = [...layout.trees, ...layout.lamps];
  const material = new THREE.LineBasicMaterial({
    color: 0x2a2c2e,
    transparent: true,
    opacity: 0.6
  });
  const group = new THREE.Group();
  const poles = [];
  network.routes
    .filter(({ kind }) => KINDS.includes(kind))
    .forEach((route, i) => {
      const places = placePoles(route, i % 2 === 0 ? -1 : 1, things);
      const wires = places.slice(1).flatMap((place, j) => {
        const previous = places[j];
        const length = Math.hypot(place.x - previous.x, place.z - previous.z);
        return length < LONGEST_WIRE ? hangWires(previous, place) : [];
      });
      poles.push(...places);
      if (wires.length === 0) return;
      const geometry = new THREE.BufferGeometry().setFromPoints(wires);
      group.add(new THREE.LineSegments(geometry, material));
    });
  return group.add(createInstances(createPoleModel(), poles));
}
