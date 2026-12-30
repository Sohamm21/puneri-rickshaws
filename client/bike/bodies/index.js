import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeParts, recolour } from '../../recolour.js';
import { createBikeArt } from '../bikeArt.js';
import { getBikePaint } from '../bikePaints.js';
import { HEADLAMP, TAIL_LAMP } from '../measures.js';
import { mergePainted } from '../paint.js';
import { createOutsideGrips } from '../steering.js';
import { createClassicBody } from './classic.js';
import { createCollegeBody } from './college.js';
import { createElectricBody } from './electric.js';
import { createNightBody } from './night.js';
import { createOldBody } from './old.js';
import { createRoyalBody } from './royal.js';

// The bodies of all bikes, by their id in BIKE_LOOKS of shared/looks.js. They only look different: all of them are as
// large, as heavy and as fast, and have the wheels, the grips, the seat and the pegs in the same places.
const BODIES = {
  classic: createClassicBody,
  electric: createElectricBody,
  college: createCollegeBody,
  night: createNightBody,
  royal: createRoyalBody,
  old: createOldBody
};
// The parts that move by themselves. Each one is a mesh of model.js.
export const SECTIONS = [
  'bodywork',
  'steering',
  'lowerFork',
  'swingarm',
  'frontWheel',
  'rearWheel',
  'outsideGrips'
];
// The section that the details of `body` and `steering` are joined to.
const HOLDERS = { bodywork: 'body', steering: 'steering' };

const shapes = new Map();

// Gives a shape of the painter the attribute that only details and old paint have, so that both can be joined.
function addWear(geometry) {
  if (geometry.attributes.wear) return;
  const wear = new Float32Array(geometry.attributes.position.count);
  geometry.setAttribute('wear', new THREE.BufferAttribute(wear, 1));
}

// One section in the paint of its look, together with its `details`, which are parts for bakeParts.
function createSection(parts, paint, details = []) {
  const painted = mergePainted(parts);
  recolour(painted, paint);
  if (details.length === 0) return painted;
  addWear(painted);
  return mergeGeometries([painted, bakeParts(details)]);
}

const joinLabels = (geometries) =>
  geometries.length > 0 ? mergeGeometries(geometries) : null;

// Builds the shapes of a look.
function build(id) {
  const body = BODIES[id]();
  const paint = getBikePaint(id);
  const parts = { ...body, outsideGrips: createOutsideGrips() };
  const sections = SECTIONS.map((name) => [
    name,
    createSection(parts[name], paint, body.details?.[HOLDERS[name]])
  ]);
  return {
    ...Object.fromEntries(sections),
    labels: {
      body: joinLabels(body.labels.body),
      steering: joinLabels(body.labels.steering)
    },
    art: createBikeArt(id),
    headlamp: body.headlamp ?? HEADLAMP,
    tailLamp: body.tailLamp ?? TAIL_LAMP
  };
}

// Whether the shapes of a look are there already.
export const hasBikeShapes = (id) => shapes.has(id);

// The painted shapes of a look by the names of SECTIONS, with those of its `labels` (or null), its `art` as in bikeArt.js, and
// where its `headlamp` and `tailLamp` are. All bikes with this look share them, so nobody may change them.
export function getBikeShapes(id) {
  const known = BODIES[id] ? id : 'classic';
  if (!shapes.has(known)) shapes.set(known, build(known));
  return shapes.get(known);
}
