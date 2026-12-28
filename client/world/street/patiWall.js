import * as THREE from 'three';
import { GARBAGE } from '../../../shared/config.js';
import { box, mergeColoured } from '../../geometry.js';
import { createPatiTexture, WALL_COLOUR } from './patiPicture.js';

const COLOURS = { plaster: WALL_COLOUR, ledge: 0xa79c82, pillar: 0xb5aa8d };
const LEDGE = { height: 0.08, out: 0.05 };
const PILLAR = { size: 0.36, above: 0.12 };

// A plain length of wall with its ledge, from one place to another, `thickness` deep.
function createPiece(from, to, height, thickness) {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const place = (geometry) =>
    geometry
      .rotateY(Math.atan2(to.x - from.x, to.z - from.z))
      .translate((from.x + to.x) / 2, 0, (from.z + to.z) / 2);
  const depth = thickness + LEDGE.out * 2;
  return {
    plaster: [place(box(thickness, height, length, 0, height / 2, 0))],
    ledge: [place(box(depth, LEDGE.height, length, 0, height + LEDGE.height / 2, 0))]
  };
}

// A square pillar where a piece of wall ends or bends.
function createPillar({ x, z }, height) {
  const top = height + PILLAR.above;
  return { pillar: [box(PILLAR.size, top, PILLAR.size, x, top / 2, z)] };
}

// The compound wall from garbage.js with a Puneri pati about the heap in front of it.
export function createPatiWall({ x, z, yaw, bend, end }) {
  const { width, height, thickness } = GARBAGE.wall;
  // A place inside the wall, behind its painted side.
  const pointAt = (right) => ({
    x: x + right * Math.cos(yaw) - (Math.sin(yaw) * thickness) / 2,
    z: z - right * Math.sin(yaw) - (Math.cos(yaw) * thickness) / 2
  });
  const [left, right] = [pointAt(-width / 2), pointAt(width / 2)];
  const group = mergeColoured(
    COLOURS,
    [
      createPiece(left, right, height, thickness),
      createPiece(bend, end, height, thickness),
      ...[left, bend, end].map((place) => createPillar(place, height))
    ],
    0.95
  );
  const pati = new THREE.PlaneGeometry(width, height)
    .translate(0, height / 2, 0.006)
    .rotateY(yaw)
    .translate(x, 0, z);
  const material = new THREE.MeshStandardMaterial({
    map: createPatiTexture(width / height),
    roughness: 0.95
  });
  group.add(new THREE.Mesh(pati, material));
  return group;
}
