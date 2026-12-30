import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SURFACES } from './clothShader.js';
import { setMovement } from './walkCycle.js';

// Plain colours of the parts of a person, muted by sun and washing.
export const PERSON_COLOURS = {
  skin: 0x8f6244,
  hair: 0x1a1512,
  eyes: 0x140d0a,
  eyeWhites: 0xa89f93,
  phone: 0x15171a,
  white: 0xcfcabd,
  denim: 0x37435a,
  khaki: 0x776a53,
  charcoal: 0x303033,
  maroon: 0x5c2733,
  leggings: 0x26262b,
  gloves: 0x9c8b74,
  jacket: 0xb9b2a2,
  shoes: 0x2a211c,
  sneakers: 0xa39f95,
  sandals: 0x3f2b1f,
  soles: 0x4a4640,
  bag: 0x2a333b,
  buttons: 0x3a3128,
  helmetTrim: 0x1b1c1e,
  helmetFlash: 0x9a9c9c,
  visor: 0x4a5257,
  // Replaced by each person's own colour.
  dyed: 0xffffff,
  second: 0xffffff
};

const SURFACE_BY_COLOUR = {
  dyed: SURFACES.clothes,
  skin: SURFACES.skin,
  phone: SURFACES.phone,
  bag: SURFACES.bag,
  second: SURFACES.second,
  hair: SURFACES.hair,
  white: SURFACES.cloth,
  denim: SURFACES.cloth,
  khaki: SURFACES.cloth,
  charcoal: SURFACES.cloth,
  maroon: SURFACES.cloth,
  leggings: SURFACES.cloth,
  gloves: SURFACES.cloth,
  jacket: SURFACES.cloth,
  plainScarf: SURFACES.plainScarf,
  flowerScarf: SURFACES.flowerScarf,
  dottedScarf: SURFACES.dottedScarf,
  stripedScarf: SURFACES.stripedScarf,
  helmet: SURFACES.glossy,
  helmetFlash: SURFACES.glossy,
  visor: SURFACES.glossy,
  lenses: SURFACES.glossy
};

// Does not move by itself.
export const still = () => ({ limb: [0, 0, 0, 0], push: 0 });

// Collects shapes by colour, noting how each one moves.
export function createParts() {
  const parts = {};
  function add(colour, geometry, limb = still) {
    parts[colour] ??= [];
    parts[colour].push(
      setMovement(geometry, limb, SURFACE_BY_COLOUR[colour] ?? SURFACES.plain)
    );
  }
  return { parts, add };
}

// Paints a shape in one colour, times its own tint.
function paint(geometry, colour) {
  const { position, tint } = geometry.attributes;
  const values = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const tints = tint ? [tint.getX(i), tint.getY(i), tint.getZ(i)] : [1, 1, 1];
    values.set([colour.r * tints[0], colour.g * tints[1], colour.b * tints[2]], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
  geometry.deleteAttribute('tint');
  geometry.deleteAttribute('uv');
  return geometry;
}

// Joins all parts of a person into one shape. Triangles share their corners, so a crowd costs the
// graphics card only a few thousand points each.
export function mergePerson(parts, colours) {
  // Where each colour lies in the shape, for recolour.js.
  const ranges = [];
  let start = 0;
  const geometries = Object.entries(parts).flatMap(([name, shapes]) => {
    const colour = new THREE.Color(colours[name]);
    return shapes.map((shape) => {
      const { count } = shape.attributes.position;
      ranges.push({ name, start, count, colour: colours[name] });
      start += count;
      return paint(shape, colour);
    });
  });
  const merged = mergeGeometries(geometries);
  merged.userData.ranges = ranges;
  return merged;
}
