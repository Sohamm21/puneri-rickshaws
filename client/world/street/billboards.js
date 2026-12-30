import * as THREE from 'three';
import { signedOffset } from '../../../shared/street/streetLayout.js';
import { box, createInstances, mergeParts } from '../../geometry.js';
import { pole } from './pole.js';
import { drawBillboard, PICTURE } from './billboardPictures.js';
import { createSignAtlas } from './signAtlas.js';

const WIDTH = 7.6;
const HEIGHT = (WIDTH * PICTURE.height) / PICTURE.width;
const CENTRE_Y = 9;
const OFFSET = 9.4;
// Turned part of the way towards oncoming drivers so they can read it.
const TURN = 0.95;
const LAMPS = [-2.7, -0.9, 0.9, 2.7];
const POSTS = { across: 1.9, front: -0.3, back: -1 };

// The steel of a hoarding: two lattice posts, the angle iron round the flex, lamps on arms above it and a walkway below
// for whoever changes the print.
function createFrame() {
  const top = CENTRE_Y + HEIGHT / 2;
  const bottom = CENTRE_Y - HEIGHT / 2;
  const { across, front, back } = POSTS;
  const posts = [-across, across].flatMap((x) => {
    const legs = [front, back].map((z) => pole([x, 0, z], [x, top, z], 0.075));
    const lattice = [];
    for (let y = 0.4, i = 0; y < top - 1; y += 1, i++) {
      const [from, to] = i % 2 === 0 ? [front, back] : [back, front];
      lattice.push(pole([x, y, from], [x, y + 1, to], 0.03));
    }
    return [...legs, ...lattice];
  });
  const beams = [bottom + 0.3, CENTRE_Y, top - 0.3].map((y) =>
    box(WIDTH, 0.12, 0.1, 0, y, -0.2)
  );
  const edge = 0.09;
  const border = [
    box(WIDTH + 2 * edge, edge, 0.14, 0, top + edge / 2, -0.02),
    box(WIDTH + 2 * edge, edge, 0.14, 0, bottom - edge / 2, -0.02),
    box(edge, HEIGHT, 0.14, -(WIDTH + edge) / 2, CENTRE_Y, -0.02),
    box(edge, HEIGHT, 0.14, (WIDTH + edge) / 2, CENTRE_Y, -0.02)
  ];
  const walkway = bottom - 0.45;
  const walk = [
    box(WIDTH, 0.05, 0.55, 0, walkway, 0.3),
    ...[-across, across].map((x) =>
      pole([x, walkway - 0.5, front], [x, walkway, 0.55], 0.035)
    )
  ];
  const arms = LAMPS.flatMap((x) => [
    pole([x, top, -0.02], [x, top + 0.3, 0.55], 0.022),
    pole([x, top + 0.3, 0.55], [x, top + 0.24, 1], 0.022)
  ]);
  const lamps = LAMPS.map((x) => box(0.34, 0.1, 0.24, x, top + 0.2, 1.02));
  const paint = (color, roughness) =>
    new THREE.MeshStandardMaterial({ color, roughness });
  return mergeParts(
    {
      steel: paint(0x6a665f, 0.75),
      backing: paint(0x4b4640, 0.95),
      lamp: paint(0x2c2d2e, 0.6)
    },
    [
      {
        steel: [...posts, ...beams, ...border, ...walk, ...arms],
        // The back of the flex.
        backing: [box(WIDTH, HEIGHT, 0.04, 0, CENTRE_Y, -0.03)],
        lamp: lamps
      }
    ]
  );
}

export function createBillboards({ road, places }) {
  if (places.billboards.length === 0) return new THREE.Group();
  const billboards = places.billboards.map((billboard) => {
    const { side, distance } = billboard;
    const { x, z, yaw } = road.at(distance, signedOffset(side, OFFSET));
    return {
      ...billboard,
      x,
      z,
      yaw: yaw - signedOffset(side, TURN),
      y: CENTRE_Y,
      width: WIDTH
    };
  });
  const group = new THREE.Group();
  group.add(
    createInstances(
      createFrame(),
      billboards.map(({ x, z, yaw }) => ({ x, z, yaw }))
    ),
    createSignAtlas(billboards, {
      columns: 3,
      cellWidth: PICTURE.width,
      cellHeight: PICTURE.height,
      draw: drawBillboard,
      // Printed cloth in the sun, with lamps on it at night.
      glow: 0.04,
      nightGlow: 13,
      roughness: 0.82
    })
  );
  return group;
}
