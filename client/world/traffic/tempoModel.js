import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { box, cushion, loft, mergeColoured, sideProfile } from '../../geometry.js';
import { createContactShadow } from '../contactShadow.js';
import { reflectSky } from '../street/glass.js';
import { pole } from '../street/pole.js';
import { createHeavyWheel } from './heavyWheel.js';
import { findLamps, setIndicators } from './indicatorLamps.js';
import { createTextBoard } from './textBoard.js';

const SIDES = [-1, 1];
const WHEEL_RADIUS = 0.28;
const AXLES = [-1.3, 1.15];
const CAB_BACK = -0.72;
const BED = { floor: 0.66, wall: 1.06, from: -0.64, to: 1.92, halfWidth: 0.74 };
const COLOURS = {
  glass: 0x1b252b,
  dark: 0x18191b,
  tyre: 0x1b1b1c,
  rim: 0x8b8f92,
  lamp: 0xe3e6e6,
  tailLamp: 0x9a1712,
  indicator: 0xc8660f,
  plate: 0xe2d27a,
  sackcloth: 0xa88a5c,
  sackPale: 0xc9b58d,
  crate: 0x2f6a8a,
  rope: 0x6a5a40
};

// Snub-nosed cab with a sloping windscreen.
function createCab() {
  const slope = (y) => -1.95 + ((y - 0.98) / 0.77) * 0.42;
  const screen = [1.04, 1.66].map((y) =>
    [-0.62, 0.62].map((x) => [x, y, slope(y) - 0.012])
  );
  return {
    body: [
      sideProfile(
        [
          [-1.9, 0.36],
          [-1.9, 0.96],
          [-1.48, 1.74],
          [CAB_BACK, 1.76],
          [CAB_BACK, 0.36]
        ],
        1.46,
        0.05
      )
    ],
    glass: [
      reflectSky(loft(screen), 1.6, 4.2),
      ...SIDES.map((side) => {
        const x = side * 0.738;
        const rows = [
          [-1.74, -0.92].map((z) => [x, 1.05, z]),
          [-1.44, -0.92].map((z) => [x, 1.6, z])
        ];
        return reflectSky(
          loft(side > 0 ? rows : rows.map((row) => row.reverse())),
          0.9,
          2.4
        );
      })
    ],
    dark: [
      box(1.4, 0.2, 0.08, 0, 0.42, -1.95),
      box(0.8, 0.09, 0.03, 0, 0.72, -1.955),
      ...SIDES.flatMap((side) => [
        box(0.012, 0.62, 0.012, side * 0.735, 0.72, -0.86),
        pole([side * 0.72, 1.2, -1.66], [side * 0.88, 1.28, -1.78], 0.01),
        box(0.12, 0.17, 0.03, side * 0.89, 1.3, -1.78)
      ])
    ],
    lamp: SIDES.map((side) => box(0.22, 0.15, 0.03, side * 0.54, 0.74, -1.955)),
    indicator: SIDES.map((side) => box(0.06, 0.12, 0.03, side * 0.69, 0.74, -1.955)),
    plate: [box(0.4, 0.1, 0.01, 0, 0.5, -1.995)]
  };
}

// Open back with low walls.
function createBed() {
  const { floor, wall, from, to, halfWidth } = BED;
  const length = to - from;
  const middle = (from + to) / 2;
  const wallY = (floor + wall) / 2;
  return {
    body: [
      box(halfWidth * 2, 0.07, length, 0, floor, middle),
      box(halfWidth * 2, wall - floor, 0.04, 0, wallY, to),
      ...SIDES.map((side) =>
        box(0.04, wall - floor, length, side * halfWidth, wallY, middle)
      )
    ],
    dark: [box(0.9, 0.22, 3.3, 0, 0.46, 0.1)],
    tailLamp: SIDES.map((side) => box(0.2, 0.09, 0.03, side * 0.58, 0.55, to)),
    indicator: SIDES.map((side) => box(0.08, 0.09, 0.03, side * 0.43, 0.55, to)),
    plate: [box(0.4, 0.1, 0.01, 0, 0.54, to + 0.01)]
  };
}

// More than it was built to carry, tied down with one rope.
function createLoad(seed) {
  const random = createRandom(seed);
  const load = { sackcloth: [], sackPale: [], crate: [], rope: [] };
  // The walls hide the bottom layer.
  load.sackcloth.push(box(1.36, 0.3, 2.4, 0, BED.floor + 0.18, 0.62));
  for (let layer = 1; layer < 3; layer++) {
    for (const x of [-0.37, 0.37]) {
      for (const z of [-0.2, 0.62, 1.42]) {
        // Gaps in the top layer keep it from looking like one block.
        if (layer === 2 && random() < 0.4) continue;
        const isCrate = random() < 0.25;
        const make = isCrate ? box : cushion;
        const name = isCrate ? 'crate' : random() < 0.5 ? 'sackcloth' : 'sackPale';
        const height = 0.28;
        load[name].push(
          make(
            0.68 - random() * 0.08,
            height,
            0.76 - random() * 0.08,
            x + (random() - 0.5) * 0.05,
            BED.floor + 0.18 + layer * height * 0.95,
            z + (random() - 0.5) * 0.06
          )
        );
      }
    }
  }
  load.rope.push(
    pole([-0.75, 1.06, 0.2], [0, 1.58, 0.6], 0.012),
    pole([0, 1.58, 0.6], [0.75, 1.06, 1.1], 0.012)
  );
  return load;
}

// Small goods truck heading for -z, overloaded as usual.
export function createTempo({ colour, seed }, isNear = true) {
  const wheels = SIDES.flatMap((side) =>
    AXLES.map((z) =>
      createHeavyWheel(
        { radius: WHEEL_RADIUS, width: 0.17, x: side * 0.665, side, z },
        isNear
      )
    )
  );
  // Far away the load is one lumpy heap.
  const load = isNear
    ? createLoad(seed)
    : { sackcloth: [box(1.4, 0.75, 2.3, 0, 1.08, 0.62)] };
  const parts = [createCab(), createBed(), load, ...wheels];
  const tempo = new THREE.Group();
  setIndicators(tempo, findLamps(parts));
  tempo.add(
    ...mergeColoured({ ...COLOURS, body: colour }, parts, 0.5).children,
    createContactShadow(2.4, 4.9, { y: 0.045, strength: 0.75 })
  );
  if (isNear) {
    tempo.add(
      createTextBoard({
        text: 'HORN OK PLEASE',
        width: 1.3,
        height: 0.24,
        colour: '#f6d13c',
        background: '#7a1c1c',
        place: [0, 0.88, BED.to + 0.024],
        isFacingBack: true
      })
    );
  }
  return tempo;
}
