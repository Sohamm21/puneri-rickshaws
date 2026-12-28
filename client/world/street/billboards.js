import * as THREE from 'three';
import { signedOffset } from '../../../shared/street/streetLayout.js';
import { box, createInstances, mergeParts } from '../../geometry.js';
import { pole } from './pole.js';
import { createSignAtlas, drawText } from './signAtlas.js';

const CELL_WIDTH = 512;
const CELL_HEIGHT = 288;
const WIDTH = 7.6;
const HEIGHT = (WIDTH * CELL_HEIGHT) / CELL_WIDTH;
const CENTRE_Y = 9;
const OFFSET = 9.4;
// Turned part of the way towards oncoming drivers so they can read it.
const TURN = 0.95;

function drawBillboard(context, { name, marathi, textColour = '#ffffff' }) {
  const centre = { x: CELL_WIDTH / 2, maxWidth: CELL_WIDTH - 44, colour: textColour };
  drawText(context, marathi, { ...centre, y: 118, size: 74 });
  drawText(context, name, { ...centre, y: 214, size: 34 });
}

// Steel frame standing on the ground, with the bracing visible from behind.
function createFrame() {
  const top = CENTRE_Y + HEIGHT / 2;
  const bottom = CENTRE_Y - HEIGHT / 2;
  const posts = [-1.2, 1.2].map((x) => pole([x, 0, -0.35], [x, top, -0.35], 0.13));
  const braces = [-1, 1].flatMap((side) => [
    pole([side * 1.2, bottom - 1.6, -0.35], [side * 3.6, bottom, -0.1], 0.06),
    pole([side * 1.2, bottom, -0.35], [side * 3.6, top, -0.1], 0.05)
  ]);
  const steel = new THREE.MeshStandardMaterial({ color: 0x5b5148, roughness: 0.9 });
  return mergeParts({ steel }, [
    { steel: [...posts, ...braces, box(WIDTH, HEIGHT, 0.1, 0, CENTRE_Y, -0.06)] }
  ]);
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
      cellWidth: CELL_WIDTH,
      cellHeight: CELL_HEIGHT,
      draw: drawBillboard
    })
  );
  return group;
}
