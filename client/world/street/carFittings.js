import * as THREE from 'three';
import { box } from '../../geometry.js';
import { PLATE_SIZE } from './carAtlas.js';
import {
  connectRows,
  createMesh,
  createPair,
  createPlacer,
  spreadPoints,
  createTrim
} from './carBuild.js';
import { getHandlePlaces } from './carSidePaint.js';
import { roundCorners } from './paintBoard.js';
import { pole } from './pole.js';

const SIDES = [-1, 1];
const PLATE_THICKNESS = 0.008;
// The front plate hangs in front of the bars of the grille.
const GRILLE_ROOM = 0.01;
// A mirror from its back glass to its nose: [metres forwards, size, metres towards the car]. It gets smaller to the
// front, like a wedge.
const MIRROR_RINGS = {
  near: [
    [0, 0.93, 0],
    [0.008, 1, 0],
    [0.05, 0.95, 0.003],
    [0.095, 0.72, 0.012],
    [0.115, 0.4, 0.02]
  ],
  middle: [
    [0, 1, 0],
    [0.06, 0.92, 0.004],
    [0.11, 0.5, 0.02]
  ]
};
// Outline of the glass as [out, up] from its middle.
const MIRROR_OUTLINE = [
  [-0.1, -0.05],
  [0.07, -0.056],
  [0.1, -0.02],
  [0.095, 0.05],
  [0.06, 0.066],
  [-0.075, 0.056],
  [-0.105, 0.02]
];
const MIRROR_GLASS_SIZE = 0.84;

// The right mirror on its stalk beside the foot of the windscreen, as parts { shell, glass, stalk }.
function createMirror({ surface, shape }, detail) {
  const y = shape.belt + 0.075;
  const [doorX, , doorZ] = surface.getPoint(1.04, shape.belt);
  const [x, z] = [doorX + 0.135, doorZ + 0.13];
  const outline =
    detail === 'near'
      ? spreadPoints(roundCorners(MIRROR_OUTLINE, 0.03), 14)
      : MIRROR_OUTLINE;
  const closed = [...outline, outline[0]];
  const toRing = ([forwards, size, inwards]) =>
    closed.map(([out, up]) => [x + out * size - inwards, y + up * size, z - forwards]);
  const rings = MIRROR_RINGS[detail].map(toRing);
  const tip = rings.at(-1).map(() => {
    const [, , at] = rings.at(-1)[0];
    return [x - 0.02, y, at - 0.004];
  });
  const shell = createMesh(
    [...rings, tip].flat(),
    connectRows(rings.length + 1, closed.length)
  );
  const createDisc = (size, depth) => {
    const edge = closed.map(([out, up]) => [x + out * size, y + up * size, z + depth]);
    return createMesh(
      [...edge, ...edge.map(() => [x, y, z + depth])],
      connectRows(2, closed.length).reverse()
    );
  };
  return {
    shell,
    rim: createDisc(0.93, 0),
    glass: createDisc(MIRROR_GLASS_SIZE, 0.002),
    stalk: box(0.1, 0.028, 0.05, doorX + 0.03, y - 0.045, z - 0.055)
  };
}

// Handles on all four doors, a little off the paint.
function createHandles(place, body) {
  return getHandlePlaces(body.shape).flatMap(([z, y]) => {
    const [x] = place(body.surface.findColumn(z, y), y);
    const handle = new THREE.CapsuleGeometry(0.0115, 0.125, 1, 6)
      .rotateX(Math.PI / 2)
      .scale(0.8, 1, 1)
      .translate(x + 0.013, y, z);
    return SIDES.map((side) =>
      handle.clone().translate(side < 0 ? -2 * (x + 0.013) : 0, 0, 0)
    );
  });
}

// Two wipers resting at the foot of the windscreen.
function createWipers(place, { belt }) {
  return [
    [-0.58, 0.02],
    [-0.1, 0.44]
  ].map((ends) => {
    const [from, to] = ends.map((column, i) =>
      place(column, belt + 0.03 + i * 0.055, 0.014)
    );
    return pole(from, to, 0.0075, 0.005);
  });
}

// The wiper on the back window, with its round foot.
function createRearWiper(place, { rearGlass: { from } }) {
  const foot = place(3, from + 0.012, 0.012);
  return [
    pole(foot, place(3 + 0.3, from + 0.1, 0.014), 0.008, 0.005),
    pole(place(3, from + 0.012, -0.01), place(3, from + 0.012, 0.03), 0.02)
  ];
}

// Lip that carries the roof on over the back window, `length` metres long.
function createSpoiler(surface, { glassTop }, length) {
  const y = glassTop + 0.03;
  const { rear, halfWidth } = surface.getRing(surface.findRow(y));
  const lip = new THREE.BoxGeometry(halfWidth * 1.72, 0.035, length + 0.14, 6, 1, 1);
  const { position } = lip.attributes;
  // It bends down at both ends, and gets thinner towards the back.
  for (let i = 0; i < position.count; i++) {
    const across = position.getX(i) / halfWidth;
    const isBack = position.getZ(i) > 0;
    const isTop = position.getY(i) > 0;
    position.setY(
      i,
      position.getY(i) - across ** 2 * 0.045 - (isBack && isTop ? 0.018 : 0)
    );
    position.setZ(i, position.getZ(i) - (isBack ? across ** 2 * 0.09 : 0));
  }
  lip.computeVertexNormals();
  return lip.translate(0, y + 0.012, rear + length / 2 - 0.07);
}

// Rails along the roof of taller cars, on short feet.
function createRoofRails(surface, { glassTop }) {
  const y = glassTop + 0.05;
  const { front, rear, halfWidth } = surface.getRing(surface.findRow(y));
  const x = halfWidth - 0.03;
  const [from, to] = [front + 0.3, rear - 0.25];
  return SIDES.flatMap((side) => {
    const points = [
      [side * x, y, from],
      [side * x, y + 0.055, from + 0.14],
      [side * x, y + 0.055, to - 0.14],
      [side * x, y, to]
    ];
    return points.slice(1).map((point, i) => pole(points[i], point, 0.015));
  });
}

// Number plates in front and behind, as parts { faces, backs }. `plate` is its number in the picture.
export function createPlates({ surface, relief, atlas, front, rear }, plate) {
  const place = createPlacer(surface, relief);
  const { width, height } = PLATE_SIZE;
  const faces = [];
  const backs = [];
  for (const [column, y, out, standOff] of [
    [0, front.plateY, -1, GRILLE_ROOM],
    [3, rear.plateY, 1, 0]
  ]) {
    // The bodywork curves away from it on both sides, and it hangs upright.
    const z =
      [-1, 0, 1]
        .map((step) => place(column, y + (step * height) / 2)[2] * out)
        .reduce((most, value) => Math.max(most, value), -Infinity) + standOff;
    const face = new THREE.PlaneGeometry(width, height);
    const { position } = face.attributes;
    const uvs = Array.from({ length: position.count }, (_, i) =>
      atlas.getUv(`plate${plate}`, position.getX(i), position.getY(i))
    );
    face.setAttribute('carUv', new THREE.Float32BufferAttribute(uvs.flat(), 2));
    if (out < 0) face.rotateY(Math.PI);
    faces.push(face.translate(0, y, out * (z + PLATE_THICKNESS / 2 + 0.001)));
    backs.push(box(width, height, PLATE_THICKNESS, 0, y, out * z));
  }
  return { faces, backs };
}

// The frame and the bright bars of the openings in the nose, as parts by the name of their finish.
export function createGrilles(place, { surface, front }) {
  const parts = [];
  for (const { outline, radius, frame, bars = 0 } of front.openings) {
    if (!frame) continue;
    const inPlace = ([x, y]) => [Math.sign(x) * surface.findEndColumn(Math.abs(x), y), y];
    const half = roundCorners(outline, radius).filter(([x]) => x > 0.02);
    const loop = [...half, ...half.toReversed().map(([x, y]) => [-x, y])];
    parts.push({
      [frame]: [
        createTrim(place, loop.map(inPlace), {
          width: 0.024,
          rise: 0.015,
          isClosed: true
        })
      ]
    });
    const heights = half.map(([, y]) => y);
    const [low, high] = [Math.min(...heights), Math.max(...heights)];
    for (let i = 0; i < bars; i++) {
      const y = low + ((high - low) * (i + 1)) / (bars + 1);
      const crossed = half.findIndex(([, at], j) => j > 0 && at >= y);
      const [from, to] = [half[crossed - 1], half[crossed]];
      const end = from[0] + ((to[0] - from[0]) * (y - from[1])) / (to[1] - from[1] || 1);
      const bar = [-1, -0.5, 0, 0.5, 1].map((share) =>
        inPlace([share * (end - 0.012), y])
      );
      parts.push({
        [frame]: [createTrim(place, bar, { width: 0.013, rise: 0.007 })]
      });
    }
  }
  return parts;
}

// The bar above the rear number plate.
function createRearTrim(place, { surface, rear: { trim } }) {
  const path = [-1, -0.6, -0.2, 0.2, 0.6, 1].map((share) => {
    const x = share * trim.width;
    const column = surface.findEndColumn(Math.abs(x), trim.y, true);
    return [x < 0 ? 6 - column : column, trim.y];
  });
  // From right to left, as it is seen from behind.
  return createTrim(place, path, { width: 0.026, rise: 0.016 });
}

// Everything that stands off the bodywork, as parts by the name of their finish. `paint` is the name of the car's own
// finish.
export function createFittings(body, detail, { paint, isTaxi }) {
  const { surface, shape, relief, rear } = body;
  const isNear = detail === 'near';
  const place = createPlacer(surface, relief);
  const mirror = createMirror(body, detail);
  const parts = [
    {
      // The cheapest version, which taxis are, has bare black mirrors.
      [isTaxi ? 'plastic' : paint]: createPair(mirror.shell),
      gloss: createPair(mirror.rim),
      mirror: createPair(mirror.glass),
      dark: [
        mirror.stalk,
        mirror.stalk.clone().translate(-2 * mirrorX(mirror.stalk), 0, 0)
      ]
    }
  ];
  if (shape.spoiler) {
    const spoiler = createSpoiler(surface, shape, shape.spoiler);
    parts.push({ [shape.hasDarkSpoiler ? 'gloss' : paint]: [spoiler] });
  }
  if (shape.hasRoofRails) parts.push({ steel: createRoofRails(surface, shape) });
  parts.push({ dark: createWipers(place, shape) });
  if (!shape.hasBoot) parts.push({ dark: createRearWiper(place, shape) });
  if (!isNear) return parts;
  const { y, rear: roofEnd } = surface.getRing(surface.lastRow - 3);
  const trimFinish = rear.trim.finish === 'paint' ? paint : rear.trim.finish;
  parts.push(
    ...createGrilles(place, body),
    { [isTaxi ? 'plastic' : paint]: createHandles(place, body) },
    { [trimFinish]: [createRearTrim(place, body)] },
    { dark: [pole([0, y, roofEnd - 0.12], [0, y + 0.17, roofEnd + 0.02], 0.006, 0.003)] }
  );
  return parts;
}

// How far right the middle of a part is.
function mirrorX(geometry) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  return (min.x + max.x) / 2;
}
