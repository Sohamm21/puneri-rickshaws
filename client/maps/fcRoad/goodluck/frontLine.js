import * as THREE from 'three';
import { loft } from '../../../geometry.js';

// Everything is in metres, seen from FC Road: x runs to the right along the front, z comes towards the road, and the
// building curves round the corner on the right into the side street.
export const LEFT = -7;
export const BACK = -6;
export const CORNER = { x: 2.5, z: -4.5, radius: 4.5 };
// The red sign box, and how far it stands out from the front.
export const BAND = { bottom: 2.95, top: 4.1, outset: 0.55 };
export const FLOOR = 0.28;
const CURVE_STEPS = 18;
const STRAIGHT = CORNER.x - LEFT;
const CURVE = (CORNER.radius * Math.PI) / 2;
export const FRONT_LENGTH = STRAIGHT + CURVE + CORNER.z - BACK;

// Place on the front `along` metres from its left end and `outset` metres in front of it, as { x, z, turn } with the
// direction it faces.
export function getPlace(along, outset = 0) {
  const { x, z, radius } = CORNER;
  if (along <= STRAIGHT) return { x: LEFT + along, z: outset, turn: 0 };
  const turn = Math.min((along - STRAIGHT) / radius, Math.PI / 2);
  const beyond = Math.max(0, along - STRAIGHT - CURVE);
  return {
    x: x + Math.sin(turn) * (radius + outset),
    z: z + Math.cos(turn) * (radius + outset) - beyond,
    turn
  };
}

// How far a place is in front of the building, or below 0 how deep inside.
export function getOutset(x, z) {
  if (x <= CORNER.x) return z;
  if (z <= CORNER.z) return x - CORNER.x - CORNER.radius;
  return Math.hypot(x - CORNER.x, z - CORNER.z) - CORNER.radius;
}

// Puts something modelled at the origin, facing +z, on the front.
export function placeOnFront(geometry, along, outset = 0) {
  const { x, z, turn } = getPlace(along, outset);
  return geometry.rotateY(turn).translate(x, 0, z);
}

// Bends something modelled at the origin, facing +z, so that all of it follows the front.
export function bendOnFront(geometry, along, outset = 0) {
  const { position, normal } = geometry.attributes;
  const direction = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < position.count; i++) {
    const place = getPlace(along + position.getX(i), outset + position.getZ(i));
    position.setXYZ(i, place.x, position.getY(i), place.z);
    direction.fromBufferAttribute(normal, i).applyAxisAngle(up, place.turn);
    normal.setXYZ(i, direction.x, direction.y, direction.z);
  }
  return geometry;
}

// Where strips along the front have their points: only a few on the straight parts, unless `step` metres are given.
function listStops(from, to, step) {
  if (step) {
    const count = Math.ceil((to - from) / step);
    return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
  }
  const curve = Array.from(
    { length: CURVE_STEPS + 1 },
    (_, i) => STRAIGHT + (CURVE * i) / CURVE_STEPS
  );
  return [from, ...curve.filter((along) => along > from && along < to), to];
}

// A strip that follows the front through `edges` of { y, outset }, from the upper one down.
export function createStrip(edges, { from = 0, to = FRONT_LENGTH, step } = {}) {
  const stops = listStops(from, to, step);
  return loft(
    edges.map(({ y, outset }) =>
      stops.map((along) => {
        const { x, z } = getPlace(along, outset);
        return [x, y, z];
      })
    )
  );
}
