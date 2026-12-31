import * as THREE from 'three';
import { box } from '../../../geometry.js';
import {
  createSignLetters,
  getHalo
} from '../../../world/street/litRooms/signLetters.js';
import { DOWNLIGHTS } from './cafeLight.js';
import {
  BAND,
  bendOnFront,
  createStrip,
  FRONT_LENGTH,
  getPlace,
  placeOnFront
} from './frontLine.js';

const LETTER_DEPTH = 0.075;
// Raised a little off the sheets, as real letters on their pins.
const LETTER_GAP = 0.02;
// The name in our own sign font: `x` metres along the front to its middle, and the height of its baseline.
const TEXTS = [
  { text: 'Cafe Goodluck', x: 4.5, y: 3.26, size: 0.98 },
  { text: 'Since 1935', x: 9.05, y: 3.3, size: 0.4 },
  { text: 'कॅफे गुडलक', x: 12.9, y: 3.24, size: 0.82 }
];
// Light that the letters throw back on the red sheets, and how many metres it reaches.
const HALO = { colour: [0.95, 0.72, 0.52], reach: 0.55 };
const FACE_LIGHT = [0.4, 0.36, 0.33];
const ROWS = 5;

// The red sheets, brighter round the letters.
function createFace(rooms) {
  const { bottom, top, outset } = BAND;
  const edges = Array.from({ length: ROWS + 1 }, (_, i) => ({
    y: top - ((top - bottom) * i) / ROWS,
    outset
  }));
  const face = createStrip(edges, { step: 0.25 });
  const { count } = face.attributes.position;
  const columns = count / (ROWS + 1);
  const uvs = [];
  const glow = [];
  for (let i = 0; i < count; i++) {
    const across = (i % columns) / (columns - 1);
    const down = Math.floor(i / columns) / ROWS;
    uvs.push(across, 1 - down);
    const along = across * FRONT_LENGTH;
    const { y } = edges[Math.floor(i / columns)];
    const halo = getHalo(rooms, along, y, HALO.reach);
    glow.push(...FACE_LIGHT.map((light, channel) => light + halo * HALO.colour[channel]));
  }
  face.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  face.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 3));
  return face;
}

// The frame round the sheets, and the ends of the box.
function createFrame() {
  const { bottom, top, outset } = BAND;
  const out = outset + 0.05;
  const lip = (y) => [
    createStrip([
      { y: y + 0.035, outset: outset - 0.02 },
      { y: y + 0.035, outset: out }
    ]),
    createStrip([
      { y: y + 0.035, outset: out },
      { y: y - 0.035, outset: out }
    ]),
    createStrip([
      { y: y - 0.035, outset: out },
      { y: y - 0.035, outset: outset - 0.02 }
    ])
  ];
  const height = top - bottom + 0.07;
  const end = (along) =>
    placeOnFront(box(0.05, height, outset + 0.6, 0, (top + bottom) / 2, 0), along, -0.02);
  return [...lip(top), ...lip(bottom), end(0.02), end(FRONT_LENGTH - 0.02)];
}

// Little lamps on a wire and strands of tinsel below the sign, as they stay up all year.
function createTrimmings() {
  const parts = { bulb: [], tinselBlue: [], tinselGold: [], grille: [] };
  const count = 46;
  for (let i = 0; i < count; i++) {
    const { x, z } = getPlace(((i + 0.5) * FRONT_LENGTH) / count, 0.5);
    // The wire hangs down between every fourth lamp.
    const y = 2.86 - 0.05 * Math.sin(((i % 4) / 4) * Math.PI);
    parts.bulb.push(new THREE.OctahedronGeometry(0.022).translate(x, y, z));
  }
  for (let i = 0; i < 9; i++) {
    const along = 1.1 + i * 2;
    const name = i % 3 === 1 ? 'tinselGold' : 'tinselBlue';
    const { x, z } = getPlace(along, 0.44);
    const length = 0.24 + (i % 4) * 0.05;
    for (const turn of [0, 1.1, 2.2]) {
      parts[name].push(
        new THREE.ConeGeometry(0.017, length, 3, 1, true)
          .rotateY(turn)
          .translate(x + Math.sin(turn * 3) * 0.05, 2.93 - length / 2, z)
      );
    }
  }
  return parts;
}

// Turns something flat that faces +z towards the ground.
const lookDown = (geometry) => geometry.rotateX(Math.PI / 2);

// The red sign box that runs round the corner, with the name in raised letters, and its lit underside.
export function createSign() {
  const { parts: letters, rooms } = createSignLetters(TEXTS, {
    face: 'letterFace',
    side: 'letterSide',
    depth: LETTER_DEPTH,
    place: (shape, along) => bendOnFront(shape, along, BAND.outset + LETTER_GAP)
  });
  const { bottom, outset } = BAND;
  const inner = [outset, 0.15, -0.3, -0.75, -1.1].map((out) => ({
    y: bottom,
    outset: out
  }));
  return {
    ...letters,
    sign: [createFace(rooms)],
    signTrim: createFrame(),
    soffit: [createStrip(inner, { step: 0.5 })],
    lamp: DOWNLIGHTS.map(({ x, z }) =>
      lookDown(new THREE.CircleGeometry(0.085, 12)).translate(x, bottom - 0.012, z)
    ),
    steel: DOWNLIGHTS.map(({ x, z }) =>
      lookDown(new THREE.CircleGeometry(0.12, 12)).translate(x, bottom - 0.006, z)
    ),
    ...createTrimmings()
  };
}
