import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { signedOffset } from '../../../shared/street/streetLayout.js';
import { box, createInstances, mergeColoured } from '../../geometry.js';
import { createSignAtlas, drawText } from './signAtlas.js';

const CELL = { width: 512, height: 720 };
const YELLOW = '#dba01c';
const BLACK = '#1b1a18';
const RED = '#b3202a';
const SIGN = {
  // How many metres before the breaker it stands.
  before: 16,
  // From the footpath to the middle of the board.
  middle: 2.5,
  width: 0.92,
  height: (0.92 * CELL.height) / CELL.width,
  frame: 0.03
};
const POLE = { radius: 0.036, bands: 7 };

// Fills a triangle that stands on `bottom` with its tip at `top`.
function fillTriangle(context, { top, bottom, halfWidth, colour }) {
  context.fillStyle = colour;
  context.beginPath();
  context.moveTo(CELL.width / 2, top);
  context.lineTo(CELL.width / 2 + halfWidth, bottom);
  context.lineTo(CELL.width / 2 - halfWidth, bottom);
  context.closePath();
  context.fill();
}

// The black hump inside the triangle: a low arch on a flat bar.
function drawHump(context) {
  const middle = CELL.width / 2;
  context.fillStyle = BLACK;
  context.fillRect(middle - 100, 338, 200, 24);
  context.beginPath();
  context.moveTo(middle - 80, 340);
  context.bezierCurveTo(middle - 40, 280, middle + 40, 280, middle + 80, 340);
  context.closePath();
  context.fill();
}

// The heads of the screws that hold the sheet to its frame.
function drawScrews(context) {
  context.fillStyle = '#8d7a48';
  for (const x of [14, CELL.width / 2, CELL.width - 14]) {
    for (const y of [14, 246, 474, CELL.height - 14]) {
      if (x === CELL.width / 2 && y > 14 && y < CELL.height - 14) continue;
      context.beginPath();
      context.arc(x, y, 5, 0, Math.PI * 2);
      context.fill();
    }
  }
}

// The picture on the board: the warning triangle, with the words below it.
function drawBreakerSign(context) {
  fillTriangle(context, { top: 40, bottom: 405, halfWidth: 212, colour: RED });
  fillTriangle(context, { top: 106, bottom: 376, halfWidth: 157, colour: '#eeece4' });
  drawHump(context);
  const centre = { x: CELL.width / 2, maxWidth: CELL.width - 70, colour: BLACK };
  drawText(context, 'SPEED BREAKER', { ...centre, y: 528, size: 56 });
  drawText(context, 'AHEAD', { ...centre, y: 616, size: 56 });
  drawScrews(context);
}

// The striped pole in its lump of concrete, with the frame and the bare back of the board.
function createPost() {
  const { width, height, middle, frame } = SIGN;
  const top = middle + height / 2 - 0.05;
  const band = top / POLE.bands;
  const bands = Array.from({ length: POLE.bands }, (_, i) =>
    new THREE.CylinderGeometry(POLE.radius, POLE.radius, band, 10, 1, true).translate(
      0,
      (i + 0.5) * band,
      -0.075
    )
  );
  const concrete = new THREE.SphereGeometry(0.2, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2)
    .scale(1, 0.5, 0.85)
    .translate(0, 0, -0.075);
  return mergeColoured(
    { black: 0x1d1c1a, white: 0xd6d3ca, back: 0x868a8c, foot: 0x6f6c66 },
    [
      {
        black: [
          ...bands.filter((_, i) => i % 2 === 0),
          box(width + 2 * frame, height + 2 * frame, 0.03, 0, middle, -0.02)
        ],
        white: bands.filter((_, i) => i % 2 === 1),
        back: [box(width, height, 0.006, 0, middle, -0.036)],
        foot: [concrete]
      }
    ]
  );
}

// Where the warning signs stand that the city got round to: only breakers with a `signSide`.
export function placeBreakerSigns({ road, places }) {
  return places.roadBreakers
    .filter(({ signSide }) => signSide)
    .map(({ distance, signSide }) => {
      const offset = signedOffset(signSide, STREET.boundaryOffset - 1);
      const { x, z, yaw } = road.at(distance - SIGN.before, offset);
      return { x, y: STREET.footpathHeight, z, yaw };
    });
}

// The boards that warn of a speed breaker, each on its own pole.
export function createBreakerSigns(map) {
  const group = new THREE.Group();
  const places = placeBreakerSigns(map);
  if (places.length === 0) return group;
  const boards = places.map((place) => ({
    ...place,
    y: place.y + SIGN.middle,
    name: 'Speed breaker ahead',
    colour: YELLOW,
    width: SIGN.width
  }));
  const atlas = { columns: 1, cellWidth: CELL.width, cellHeight: CELL.height };
  return group.add(
    createInstances(createPost(), places),
    createSignAtlas(boards, { ...atlas, draw: drawBreakerSign })
  );
}
