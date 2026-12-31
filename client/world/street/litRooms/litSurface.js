import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { changeShader } from '../../../shaderChanges.js';
import { nightfall } from '../../nightfall.js';
import { LOOKS } from './looks.js';
import { createRoomPicture, PICTURE, PICTURES } from './roomPicture.js';

// How much of the lamps can be seen by day, when they are on as well.
const DAY_LAMPS = 0.2;
const NIGHT_LAMPS = 1;
// Keeps the edges of a picture away from the one beside it, in pixels.
const INSET = 2;

// Turns a place in one of the PICTURES, both from 0 to 1, into one in the whole picture.
function toPicture({ x, y, width, height }, across, up) {
  return [
    (x + INSET + across * (width - INSET * 2)) / PICTURE.width,
    1 - (y + INSET + (1 - up) * (height - INSET * 2)) / PICTURE.height
  ];
}

// Which two axes of the space a surface lies along, by where it faces.
function pickAxes(normal, i) {
  const [x, y, z] = [normal.getX(i), normal.getY(i), normal.getZ(i)].map(Math.abs);
  if (y > x && y > z) return ['getX', 'getZ'];
  return x > z ? ['getZ', 'getY'] : ['getX', 'getY'];
}

// Lays a picture that repeats every `metres` on a shape made of separate rectangles, which are six corners each. Those
// that would run over its edge are moved back into it.
function layPicture({ position, normal }, picture, uvs) {
  const { metres } = picture;
  for (let start = 0; start < position.count; start += 6) {
    const axes = pickAxes(normal, start);
    const corners = Array.from({ length: 6 }, (_, i) =>
      axes.map((axis) => position[axis](start + i) / metres)
    );
    const [across, up] = [0, 1].map((axis) => {
      const values = corners.map((corner) => corner[axis]);
      const least = Math.min(...values);
      const span = Math.max(...values) - least;
      const scale = Math.max(1, span);
      const begin = Math.min(least - Math.floor(least + 1e-4), 1 - span / scale);
      return values.map((value) => (value - least) / scale + Math.max(0, begin));
    });
    corners.forEach((_, i) => {
      uvs.set(toPicture(picture, across[i], up[i]), (start + i) * 2);
    });
  }
}

// Where each point lies in the picture.
function getUvs({ attributes }, { picture = 'plain', isWhole }) {
  const { position, uv } = attributes;
  const place = PICTURES[picture];
  const uvs = new Float32Array(position.count * 2);
  if (picture !== 'plain' && !isWhole) {
    layPicture(attributes, place, uvs);
    return uvs;
  }
  for (let i = 0; i < position.count; i++) {
    const spot = isWhole ? [uv.getX(i), uv.getY(i)] : [0.5, 0.5];
    uvs.set(toPicture(place, ...spot), i * 2);
  }
  return uvs;
}

// Gives a shape its colour, its picture and the light of the lamps on every point.
function finishShape(shape, look, { getLampLight, getDayShare }) {
  // Rectangles need corners of their own for a picture.
  const needsCorners = (look.picture && !look.isWhole) || !shape.index;
  const geometry = needsCorners && shape.index ? shape.toNonIndexed() : shape;
  const { position, normal, color, glow, halo } = geometry.attributes;
  const { count } = position;
  const plain = new THREE.Color(look.colour);
  const colours = new Float32Array(count * 3);
  // The last one is how rough it is.
  const lamps = new Float32Array(count * 4);
  const point = new THREE.Vector3();
  const facing = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    point.fromBufferAttribute(position, i);
    facing.fromBufferAttribute(normal, i);
    const own = color ? [color.getX(i), color.getY(i), color.getZ(i)] : [1, 1, 1];
    const day = look.glow || glow ? 1 : getDayShare(point);
    colours.set(
      plain.toArray().map((value, channel) => value * own[channel] * day),
      i * 3
    );
    const light = glow
      ? [glow.getX(i), glow.getY(i), glow.getZ(i)]
      : (look.glow ?? getLampLight(point, facing));
    const extra = halo ? [halo.getX(i), halo.getY(i), halo.getZ(i)] : [0, 0, 0];
    // The shader multiplies it with the colour, which the shade of the day is in already.
    lamps.set(
      [...light.map((value, channel) => (value + extra[channel]) / day), look.roughness],
      i * 4
    );
  }
  const finished = new THREE.BufferGeometry();
  const set = (name, list, size) =>
    finished.setAttribute(name, new THREE.BufferAttribute(list, size));
  finished.setAttribute('position', position);
  finished.setAttribute('normal', normal);
  set('uv', getUvs(geometry, look), 2);
  set('color', colours, 3);
  set('lamp', lamps, 4);
  finished.setIndex(geometry.index ?? Array.from({ length: count }, (_, i) => i));
  return finished;
}

// A material for all that stands in the light of the lamps of a room, which every point brings along.
function createLitMaterial(map) {
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true });
  // Dirt is painted on it already.
  material.userData.staysClean = true;
  return changeShader(material, 'room lamps', (shader) => {
    shader.uniforms.nightfall = nightfall;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 lamp;\nvarying vec4 vLamp;'
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vLamp;\nuniform float nightfall;'
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = vLamp.w;'
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vLamp.rgb
          * mix(${DAY_LAMPS.toFixed(2)}, ${NIGHT_LAMPS.toFixed(2)}, nightfall);`
      );
  });
}

let materials = null;

// The two materials that all lit rooms of the street share, with one picture: `shell` for what can be seen from outside,
// and `inside` for what is so deep in a room that nobody would see its shadow.
export function getRoomMaterials() {
  if (!materials) {
    const map = createRoomPicture();
    materials = { shell: createLitMaterial(map), inside: createLitMaterial(map) };
    materials.inside.userData.castsNoShadow = true;
  }
  return materials;
}

// Joins shapes listed by the names in looks.js, such as { red: [...], floor: [...] }, into one mesh. `light` has the
// `getLampLight` and `getDayShare` of lampLight.js. A shape can bring its own `color`, its own `glow` instead of the
// light of the lamps, and a `halo` that comes on top of it, for every point.
export function mergeLit(material, parts, light) {
  const shapes = parts.flatMap((part) =>
    Object.entries(part).flatMap(([name, geometries]) =>
      geometries.map((geometry) => finishShape(geometry, LOOKS[name], light))
    )
  );
  return new THREE.Mesh(mergeGeometries(shapes), material);
}
