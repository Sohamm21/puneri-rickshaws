import * as THREE from 'three';
import { GLOW_RANGE, useFinishes } from '../../finishes.js';
import { lightFromDoor } from '../nightfall.js';
import { chooseScan } from '../scans.js';
import { MOST_BUMP, weatherMaterial } from '../weathering.js';
import { WALL_KINDS, wearWalls } from './wallWear.js';

const NO_WEAR = { grime: 0, splash: 0, bump: 0, clouds: 0 };
// The scan and the changes of the shader that the shared materials have too.
const SCAN = 'plaster';
const KNOWN_CHANGES = ['finishes', 'weather', 'wall wear', 'door light'];
// Pictures and settings that cannot be kept in a point.
const PICTURES = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap'
];
// Shares are kept in one byte each, which is exact enough for dirt.
const toByte = (share) => Math.round(share * 255);

const shared = new Map();

// One of the two materials that all plain things on the street share, for shapes that are seen from one `side` or from
// both. It takes everything else from their points.
function createMaterial(side) {
  const material = useFinishes(
    new THREE.MeshStandardMaterial({ vertexColors: true, side })
  );
  wearWalls(material);
  lightFromDoor(material, 1);
  weatherMaterial(material, { isPerPoint: true });
  return chooseScan(material, SCAN);
}

function getSharedMaterial(side) {
  if (!shared.has(side)) shared.set(side, createMaterial(side));
  return shared.get(side);
}

// Whether a material is plain enough for its looks to be kept in the points of a shape.
function isPlain(material) {
  const { userData, defines } = material;
  const changes = [...(userData.shaderChanges?.keys() ?? [])];
  return (
    material.isMeshStandardMaterial === true &&
    !material.isMeshPhysicalMaterial &&
    !material.transparent &&
    material.alphaTest === 0 &&
    !material.polygonOffset &&
    !material.flatShading &&
    material.emissive.getHex() === 0 &&
    PICTURES.every((name) => !material[name]) &&
    changes.every((name) => KNOWN_CHANGES.includes(name)) &&
    [undefined, SCAN].includes(userData.scan) &&
    !userData.staysDark &&
    !('WALL_FLOORS' in defines || 'WEATHER_MOVES' in defines)
  );
}

// The shared material that can show a `material` as it is now, or null if none can. Call it once the material is
// finished, and give the shapes to describePoints.
export function findSharedMaterial(material) {
  return isPlain(material) ? getSharedMaterial(material.side) : null;
}

// A list with the same values for every point.
function repeat(ArrayType, count, values) {
  const list = new ArrayType(count * values.length);
  list.set(values.slice(0, list.length));
  // Doubles what is there already.
  for (let done = values.length; done < list.length; done *= 2) {
    list.copyWithin(done, 0, done);
  }
  return list;
}

// The colour of every point, as the material would show it.
function getColours({ color }, { attributes }) {
  const { count } = attributes.position;
  const colours = repeat(Float32Array, count, color.toArray());
  if (!attributes.color) return colours;
  for (let i = 0; i < count; i++) {
    colours[i * 3] *= attributes.color.getX(i);
    colours[i * 3 + 1] *= attributes.color.getY(i);
    colours[i * 3 + 2] *= attributes.color.getZ(i);
  }
  return colours;
}

// The finish of every point, as in finishes.js, in bytes. They come in fours, which graphics cards read fastest.
function getFinishes({ roughness, metalness, userData }, { attributes }) {
  const pack = (rough, metal, glow) =>
    [rough, metal, (glow + 1) / GLOW_RANGE, 0].map(toByte);
  const { count } = attributes.position;
  const finishes = repeat(Uint8Array, count, pack(roughness, metalness, 0));
  if (!userData.shaderChanges?.has('finishes')) return finishes;
  const { finish } = attributes;
  for (let i = 0; i < count; i++) {
    finishes.set(pack(finish.getX(i), finish.getY(i), finish.getZ(i)), i * 4);
  }
  return finishes;
}

// A copy of a shape that looks the same with the shared material as it does with its own.
export function describePoints(geometry, material) {
  const { attributes, index } = geometry;
  const { count } = attributes.position;
  const { wear = NO_WEAR, scan, doorLight = 0, shaderChanges } = material.userData;
  const points = new THREE.BufferGeometry();
  const set = (name, list, size, isShare = false) =>
    points.setAttribute(name, new THREE.BufferAttribute(list, size, isShare));
  points.setIndex(index);
  points.setAttribute('position', attributes.position);
  points.setAttribute('normal', attributes.normal);
  set('color', getColours(material, geometry), 3);
  set('finish', getFinishes(material, geometry), 4, true);
  const { grime, splash, bump, clouds } = wear;
  const bytes = [grime, splash, bump / MOST_BUMP, clouds].map(toByte);
  set('pointWear', repeat(Uint8Array, count, bytes), 4, true);
  const coat = [scan ? 255 : 0, toByte(doorLight), 0, 0];
  set('pointCoat', repeat(Uint8Array, count, coat), 4, true);
  if (shaderChanges?.has('wall wear'))
    points.setAttribute('wallFace', attributes.wallFace);
  else set('wallFace', repeat(Float32Array, count, [0, WALL_KINDS.none]), 2);
  return points;
}
