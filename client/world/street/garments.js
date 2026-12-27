import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';
import { box, loft, mergeColoured, sideProfile } from '../../geometry.js';

// Dyed cotton, a little faded by the sun.
const FABRICS = {
  maroon: 0x7a2230,
  indigo: 0x2b3f6b,
  mustard: 0xb98a2f,
  cream: 0xd8cdb6,
  bottleGreen: 0x2c5a45,
  rani: 0xa83a6a,
  teal: 0x2f7478,
  peach: 0xcf8f72,
  white: 0xdedcd4,
  black: 0x2a2a2e
};
const FABRIC_NAMES = Object.keys(FABRICS);
const HANGER = { hanger: 0x55565a };

const KURTA = { length: 0.95, hemHalfWidth: 0.215, hasLongSleeves: true };
const SHIRT = { length: 0.66, hemHalfWidth: 0.185, hasLongSleeves: false };
const BORDER_HEIGHT = 0.05;
const FOLD_DEPTH = 0.03;
const FOLD_SPACING = 38;
const FOLD_SHADE = 0.45;
const CHEST = -0.2;
const DETAIL = {
  near: { bodySides: 18, bodyRows: 2, sleeveSides: 5, isRounded: true },
  far: { bodySides: 5, bodyRows: 1, sleeveSides: 3, isRounded: false }
};

const LAYER_HEIGHT = 0.05;
const LAYER_DEPTH = 0.34;

// Picks one item of a list at random.
const pick = (list, random) => list[Math.floor(random() * list.length)];

// Picks two different fabrics, one for the cloth and one for its trim.
function pickFabrics(random) {
  const main = pick(FABRIC_NAMES, random);
  const trim = pick(
    FABRIC_NAMES.filter((name) => name !== main),
    random
  );
  return { main, trim };
}

// Closed loop of points around the cloth at one height.
function createRing({ x = 0, y, halfWidth, halfDepth, bend = () => 0 }, sides) {
  return Array.from({ length: sides + 1 }, (_, i) => {
    const angle = (i / sides) * Math.PI * 2;
    const across = Math.cos(angle) * halfWidth;
    return [x + across, y, Math.sin(angle) * halfDepth + bend(across)];
  });
}

// How loosely the cloth hangs at a height: 0 at the chest, 1 at the hem.
function getLooseness(y, length) {
  return Math.max(0, (CHEST - y) / (length + CHEST));
}

// Darkens the hollows between folds, which would hardly show in the shade of a canopy.
function shadeFolds(geometry, length, phase) {
  const { position } = geometry.attributes;
  const shade = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const looseness = getLooseness(position.getY(i), length);
    const wave = Math.sin(position.getX(i) * FOLD_SPACING + phase);
    // A ridge seen from the front is a hollow seen from the back.
    const facing = position.getZ(i) > wave * FOLD_DEPTH * looseness ? 1 : -1;
    const hollow = (1 - wave * facing) / 2;
    shade[i] = 1 - FOLD_SHADE * hollow * looseness;
  }
  return geometry.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
}

// Body of the garment as two lofts, so the band along the hem can have its own colour.
function createBody({ length, hemHalfWidth }, { bodySides, bodyRows, isRounded }, phase) {
  // Folds are deepest at the hem and flatten out where the hanger stretches the cloth.
  const ringAt = (y) => {
    const looseness = getLooseness(y, length);
    const bend = (across) =>
      Math.sin(across * FOLD_SPACING + phase) * FOLD_DEPTH * looseness;
    const halfWidth = lerp(0.17, hemHalfWidth, looseness);
    return createRing({ y, halfWidth, halfDepth: 0.036, bend }, bodySides);
  };
  const borderTop = BORDER_HEIGHT - length;
  const skirt = Array.from({ length: bodyRows + 1 }, (_, i) =>
    ringAt(lerp(borderTop, CHEST, i / bodyRows))
  );
  const shoulders = [
    { y: -0.075, halfWidth: 0.185, halfDepth: 0.034 },
    ...(isRounded ? [{ y: -0.04, halfWidth: 0.15, halfDepth: 0.028 }] : []),
    { y: 0, halfWidth: 0.065, halfDepth: 0.024 }
  ].map((ring) => createRing(ring, bodySides));
  return {
    cloth: shadeFolds(loft([...skirt, ...shoulders]), length, phase),
    border: shadeFolds(loft([ringAt(-length), ringAt(borderTop)]), length, phase)
  };
}

// Empty sleeve hanging from the shoulder, on the left (-1) or right (1).
function createSleeve(side, { hasLongSleeves }, { sleeveSides, isRounded }) {
  const reach = hasLongSleeves ? 0.5 : 0.26;
  return loft(
    [
      { x: side * 0.262, y: -reach, halfWidth: 0.042, halfDepth: 0.024 },
      ...(isRounded
        ? [{ x: side * 0.235, y: -0.18, halfWidth: 0.048, halfDepth: 0.03 }]
        : []),
      { x: side * 0.17, y: -0.045, halfWidth: 0.035, halfDepth: 0.024 }
    ].map((ring) => createRing(ring, sleeveSides))
  );
}

// One kurta or shirt on a hanger, facing +z, with its collar at the origin.
function createGarment(random, detail) {
  const style = random() < 0.65 ? KURTA : SHIRT;
  const { main, trim } = pickFabrics(random);
  const { cloth, border } = createBody(style, detail, random() * Math.PI * 2);
  const sleeves = [-1, 1].map((side) => createSleeve(side, style, detail));
  const garment = {
    [main]: [cloth, ...sleeves],
    [trim]: [border]
  };
  if (detail.isRounded) {
    garment.hanger = [box(0.012, 0.09, 0.012, 0, 0.035, 0)];
    // Button strip down the chest, on both sides so it is right from either direction.
    garment[trim].push(box(0.026, 0.2, 0.074, 0, -0.14, 0));
  }
  return garment;
}

// Pile of folded clothes with its rounded folds facing +x and -x, standing on the origin.
function createPile(random, detail) {
  const isNear = detail.isRounded;
  // From far away a pile is two thick layers, about as tall as the real ones.
  const layers = isNear ? 3 + Math.floor(random() * 3) : 2;
  const spacing = isNear ? LAYER_HEIGHT : LAYER_HEIGHT * 2;
  const halfDepth = LAYER_DEPTH / 2;
  // Each point is [distance out, height] around the edge of one folded layer.
  const edge = [
    [halfDepth - 0.015, 0.002],
    [halfDepth, LAYER_HEIGHT / 2],
    [halfDepth - 0.015, LAYER_HEIGHT - 0.002]
  ];
  const outline = [...edge, ...edge.map(([out, y]) => [-out, y]).reverse()];
  const pile = {};
  for (let i = 0; i < layers; i++) {
    const { main } = pickFabrics(random);
    const width = 0.34 + random() * 0.05;
    const layer = isNear
      ? sideProfile(outline, width).rotateY(Math.PI / 2)
      : box(LAYER_DEPTH, spacing, width, 0, spacing / 2, 0);
    // Nobody stacks them perfectly.
    layer
      .rotateY((random() - 0.5) * 0.12)
      .translate((random() - 0.5) * 0.025, i * spacing, (random() - 0.5) * 0.02);
    (pile[main] ??= []).push(layer);
  }
  return pile;
}

// Moves every geometry of a part, turning it first.
function placePart(part, { x, y, z, yaw = 0 }) {
  for (const geometry of Object.values(part).flat()) {
    geometry.rotateY(yaw).translate(x, y, z);
  }
  return part;
}

// Garments hung at each { x, y, z, yaw }, and none exactly square to the rail.
export function hangGarments(places, random, detailName = 'near') {
  return places.map((place) => {
    const yaw = (place.yaw ?? 0) + (random() - 0.5) * 0.35;
    return placePart(createGarment(random, DETAIL[detailName]), { ...place, yaw });
  });
}

// Piles of folded clothes at each { x, y, z }.
export function stackGarments(places, random, detailName = 'near') {
  return places.map((place) => placePart(createPile(random, DETAIL[detailName]), place));
}

// Merges cloth of the given colours into one mesh that stays clean and shows both sides.
export function mergeCloth(colours, parts) {
  const group = mergeColoured(colours, parts, 0.95);
  for (const { material } of group.children) {
    material.side = THREE.DoubleSide;
    material.userData.staysClean = true;
  }
  return group;
}

// Merges garments and piles into one mesh.
export function mergeGarments(parts) {
  const group = mergeCloth({ ...FABRICS, ...HANGER }, parts);
  // They sit under canopies and awnings, where their own shadows would not show.
  for (const { material } of group.children) material.userData.castsNoShadow = true;
  return group;
}
