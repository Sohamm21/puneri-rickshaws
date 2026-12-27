import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from '../../../shared/math.js';
import { box, loft, mergeColoured } from '../../geometry.js';
import { createContactShadow } from '../contactShadow.js';
import { pole } from '../street/pole.js';
import { BUS_GREEN, getPaintPosition } from './busPaint.js';
import { BUS, getFrontAt, getLean, getRearAt, getRing } from './busShape.js';
import { createHeavyWheel } from './heavyWheel.js';

import { createTextBoard } from './textBoard.js';
import { setLamps } from './vehicleLamps.js';

const SIDES = [-1, 1];
// The paint sits this far off the bodywork, so the two never flicker.
const PAINT_GAP = 0.008;
// The painted panels shine like the bodywork in finishes.js.
const PAINT_ROUGHNESS = 0.3;
const COLOURS = {
  body: BUS_GREEN,
  roof: 0xb7cfa6,
  dark: 0x18191b,
  rail: 0x26292b,
  arch: 0x0e0f0f,
  tyre: 0x2c2c2d,
  rim: 0x8b8f92,
  lamp: 0xe3e6e6
};
// Positions across the front and back. They are closer together at the round corners.
const ACROSS = [-1, -0.98, -0.93, -0.85, -0.73, 0, 0.73, 0.85, 0.93, 0.98, 1];
const BOARD = { width: 1.72, height: 0.27, y: 2.45 };

// Bodywork with round corners, and a roof that curves in from the shoulder.
function createShell(isNear) {
  const steps = isNear ? 5 : 2;
  const rings = (levels) => loft(levels.map(([y, inset]) => getRing(y, inset, steps)));
  const roofEdge = [2.94, 0.2];
  return {
    body: [
      rings([
        [BUS.bottom, 0],
        [1.1, 0],
        [2.55, 0],
        [BUS.shoulder, 0.005],
        [2.82, 0.06],
        roofEdge
      ])
    ],
    roof: [rings([roofEdge, [3.01, 0.45], [3.03, 1.1]])]
  };
}

// One painted panel. `getPoint(across, y)` places it, with `across` from 0 to 1 as seen from
// outside.
function createPanel(name, columns, heights, getPoint) {
  const rows = heights.map((y) => columns.map((across) => getPoint(across, y)));
  const panel = loft(rows);
  const positions = heights.flatMap((y) =>
    columns.flatMap((across) => getPaintPosition(name, across, y))
  );
  return panel.setAttribute('uv', new THREE.Float32BufferAttribute(positions, 2));
}

// The four painted panels as one mesh.
function createPaintedPanels(map) {
  const { bottom, shoulder, halfWidth, side } = BUS;
  // From the top down, so the paint faces outwards.
  const heights = [shoulder, 1.1, bottom];
  const ends = ACROSS.map((x) => (x + 1) / 2);
  const x = halfWidth + PAINT_GAP;
  const panels = [
    createPanel('left', [0, 1], heights, (across, y) => [
      -x,
      y,
      lerp(side.from, side.to, across)
    ]),
    createPanel('right', [0, 1], heights, (across, y) => [
      x,
      y,
      lerp(side.to, side.from, across)
    ]),
    createPanel('front', ends, heights, (across, y) => {
      const at = lerp(halfWidth, -halfWidth, across);
      return [at, y, getFrontAt(at, y) - PAINT_GAP];
    }),
    createPanel('rear', ends, heights, (across, y) => {
      const at = lerp(-halfWidth, halfWidth, across);
      return [at, y, getRearAt(at) + PAINT_GAP];
    })
  ];
  return new THREE.Mesh(
    mergeGeometries(panels),
    new THREE.MeshStandardMaterial({ map, roughness: PAINT_ROUGHNESS })
  );
}

// Bars across the windows, mirrors, wipers, bumpers and the boxes on the roof.
function createDetails() {
  const { front, rear, halfWidth, wheelRadius } = BUS;
  const bars = [
    { side: -1, from: -3.42, to: 3.12 },
    { side: 1, from: -3.42, to: -0.98 },
    { side: 1, from: 0.68, to: 4.6 }
  ];
  const wiperZ = (y) => front + getLean(y) - 0.03;
  return {
    rail: bars.flatMap(({ side, from, to }) =>
      [1.5, 1.62].map((y) =>
        box(0.02, 0.022, to - from, side * (halfWidth + 0.03), y, (from + to) / 2)
      )
    ),
    body: [
      box(1.74, 0.1, 0.06, 0, 0.42, front - 0.01),
      box(1.94, 0.12, 0.06, 0, 0.44, rear + 0.01),
      box(1.5, 0.12, 1.5, 0, 3.05, -2.9),
      box(1.1, 0.1, 1.1, 0, 3.05, 1.6),
      // Fins on the back corners of the roof.
      ...SIDES.map((side) => box(0.05, 0.1, 0.4, side * 0.93, 2.97, rear - 0.45))
    ],
    dark: [
      box(1.9, 0.4, 9, 0, 0.42, 0),
      box(0.9, 0.02, 0.9, 0, 3.12, -2.9),
      ...SIDES.flatMap((side) => [
        pole([side * 1.1, 2.5, front + 0.2], [side * 1.38, 2.42, front - 0.12], 0.018),
        box(0.18, 0.36, 0.06, side * 1.38, 2.2, front - 0.12),
        pole([side * 0.1, 1.2, wiperZ(1.2)], [side * 0.72, 1.36, wiperZ(1.36)], 0.012)
      ])
    ],
    // The inside of the wheel arches never shows more than a dark gap.
    arch: BUS.axles.map((z) => box(1.9, 0.5, wheelRadius * 2, 0, 0.6, z))
  };
}

// The lamps that busPaint.js paints on the front and the back.
function findPaintedLamps() {
  const atFront = (x, y) =>
    SIDES.map((side) => [side * x, y, getFrontAt(side * x, y) - PAINT_GAP]);
  const atRear = (x, y) =>
    SIDES.map((side) => [side * x, y, getRearAt(side * x) + PAINT_GAP]);
  return {
    indicators: [...atFront(1.1, 0.82), ...atRear(1.05, 0.94)],
    front: atFront(0.87, 0.78),
    rear: atRear(1.05, 0.8)
  };
}

// Low-floor city bus heading for -z, green with a black window band like the buses of Pune.
// `paint` comes from createBusPaint and can be shared by every bus.
export function createBus({ route, name, marathi, paint }, isNear = true) {
  const wheels = SIDES.flatMap((side) =>
    BUS.axles.map((z) =>
      createHeavyWheel(
        { radius: BUS.wheelRadius, width: 0.3, x: side * 1.072, side, z },
        isNear
      )
    )
  );
  const parts = [createShell(isNear), createDetails(), ...wheels];
  const bus = new THREE.Group();
  setLamps(bus, findPaintedLamps());
  bus.add(
    ...mergeColoured(COLOURS, parts, 0.8).children,
    createPaintedPanels(paint),
    createContactShadow(3.3, 11.2, { y: 0.045, strength: 0.75 })
  );
  if (isNear) {
    const { width, height, y } = BOARD;
    bus.add(
      createTextBoard({
        text: `${route}  ${name}  ${marathi}`,
        width,
        height,
        colour: '#ff8f2a',
        background: '#120d0a',
        place: [0, y, BUS.front + getLean(y - height / 2) - 0.02],
        isFacingBack: false
      })
    );
  }
  return bus;
}
