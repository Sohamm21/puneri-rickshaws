import * as THREE from 'three';
import { box } from '../../geometry.js';
import { createTextBoard } from '../traffic/textBoard.js';
import {
  createPatch,
  createPatchPair,
  createSlantedPair,
  createSlantedPatch
} from './carPatches.js';
import { pole } from './pole.js';

const SIDES = [-1, 1];
const PLATE = {
  number: 'MH 12 TX 0420',
  width: 0.5,
  height: 0.115,
  frontY: 0.45,
  rearY: 0.75
};
const HOLES = 8;
const TUBE = { y: 0.33, gap: 0.05, halfLength: 0.56, end: 0.72, radius: 0.036 };
// Layers on the nose and tail, in metres above the paint.
const MIDDLE_LAYER = 0.022;
const TOP_LAYER = 0.03;

// Lamps, grille, bumpers and the reflective tape that taxis must carry. Every row of a slanted
// panel is [height, inner edge, outer edge].
export function createTaxiFaces(shape) {
  return {
    dark: [
      ...createSlantedPair(shape, true, [
        [0.545, 0.47, 0.7],
        [0.63, 0.41, 0.705],
        [0.745, 0.49, 0.67]
      ]),
      // Four columns, so that they follow the bulge in the middle of the nose.
      createSlantedPatch(
        shape,
        true,
        [
          [0.53, -0.35, 0.35],
          [0.65, -0.42, 0.42]
        ],
        { columns: 4 }
      ),
      createSlantedPatch(
        shape,
        true,
        [
          [0.23, -0.44, 0.44],
          [0.37, -0.37, 0.37]
        ],
        { columns: 4 }
      ),
      ...createSlantedPair(shape, true, [
        [0.25, 0.47, 0.66],
        [0.38, 0.52, 0.7]
      ]),
      createPatch(shape, false, [-0.6, 0.6], [0.54, 0.55], { columns: 4 }),
      ...SIDES.map((side) =>
        pole(
          [side * TUBE.halfLength, TUBE.y, shape.rear + TUBE.gap],
          [side * TUBE.end, TUBE.y, shape.rear + TUBE.gap - 0.03],
          TUBE.radius * 1.25
        )
      )
    ],
    lamp: [
      ...createSlantedPair(
        shape,
        true,
        [
          [0.565, 0.49, 0.64],
          [0.63, 0.44, 0.645],
          [0.725, 0.505, 0.62]
        ],
        { lift: MIDDLE_LAYER }
      ),
      // Fog lamps, then the clear part of the tail lamps.
      ...createPatchPair(shape, true, [0.56, 0.625], [0.285, 0.345], {
        lift: MIDDLE_LAYER
      }),
      ...createSlantedPair(
        shape,
        false,
        [
          [0.7, 0.57, 0.69],
          [0.78, 0.6, 0.7]
        ],
        { lift: MIDDLE_LAYER }
      )
    ],
    tailLamp: [
      ...createSlantedPair(shape, false, [
        [0.61, 0.49, 0.72],
        [0.78, 0.56, 0.725],
        [0.94, 0.62, 0.7]
      ]),
      createPatch(shape, false, [-0.52, 0.52], [0.43, 0.46], { columns: 4 })
    ],
    indicator: [
      ...createPatchPair(shape, true, [0.655, 0.69], [0.59, 0.67], { lift: TOP_LAYER }),
      ...createPatchPair(shape, false, [0.63, 0.695], [0.83, 0.89], {
        lift: MIDDLE_LAYER
      })
    ],
    chrome: [
      createPatch(shape, false, [-0.55, 0.55], [0.855, 0.895], { columns: 4 }),
      // The tube that everyone fits behind the bumper.
      pole(
        [-TUBE.halfLength, TUBE.y, shape.rear + TUBE.gap],
        [TUBE.halfLength, TUBE.y, shape.rear + TUBE.gap],
        TUBE.radius
      )
    ],
    plate: [
      box(0.54, 0.14, 0.02, 0, PLATE.frontY, shape.front - 0.02),
      box(0.54, 0.14, 0.02, 0, PLATE.rearY, shape.rear - 0.005)
    ]
  };
}

// Writes the number on both yellow plates.
export function createTaxiPlates({ front, rear }) {
  return [
    { y: PLATE.frontY, z: front - 0.032, isFacingBack: false },
    { y: PLATE.rearY, z: rear + 0.008, isFacingBack: true }
  ].map(({ y, z, isFacingBack }) =>
    createTextBoard({
      text: PLATE.number,
      width: PLATE.width,
      height: PLATE.height,
      colour: '#15130f',
      background: '#e9b000',
      place: [0, y, z],
      isFacingBack
    })
  );
}

// A plain pressed steel wheel with a ring of holes, facing `z` before it is turned to its side.
export function createSteelWheelFace(radius) {
  return {
    rim: [
      [new THREE.CircleGeometry(radius * 0.68, 16), 0.085],
      [new THREE.CircleGeometry(radius * 0.22, 10), 0.1]
    ],
    dark: [
      [new THREE.RingGeometry(radius * 0.22, radius * 0.27, 12), 0.092],
      ...Array.from({ length: HOLES }, (_, i) => {
        const angle = (i / HOLES) * Math.PI * 2;
        return [
          new THREE.CircleGeometry(radius * 0.075, 6).translate(
            Math.cos(angle) * radius * 0.47,
            Math.sin(angle) * radius * 0.47,
            0
          ),
          0.092
        ];
      })
    ]
  };
}
