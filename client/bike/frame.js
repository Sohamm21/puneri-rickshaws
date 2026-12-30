import * as THREE from 'three';
import { box } from '../geometry.js';
import { PASSENGER_PEG, REAR_AXLE, RIDER_PEG } from './measures.js';
import { createBlock, createDrum, createMudguard, createPipe, SIDES } from './shapes.js';

const COILS = 7;

// Rubber peg whose top is where the sole of a shoe is.
function createPeg(side, { x, top, z }) {
  const radius = 0.0135;
  const [from, to] = [side * (x - 0.05), side * (x + 0.05)].sort((a, b) => a - b);
  return createDrum(radius, from, to, 10).translate(0, top - radius, z);
}

// Tubes from the steering head round the engine to the seat, and the brackets of the pegs.
export function createFrame() {
  const pegY = (peg) => peg.top - 0.0135;
  return {
    black: [
      createPipe(
        [
          [0, 0.93, -0.4],
          [0, 0.76, 0.06],
          [0, 0.74, 0.12]
        ],
        0.024
      ),
      createPipe(
        [
          [0, 0.86, -0.37],
          [0, 0.6, -0.31],
          [0, 0.29, -0.23]
        ],
        0.021
      ),
      createPipe(
        [
          [0, 0.76, 0.1],
          [0, 0.5, 0.16],
          [0, 0.27, 0.14]
        ],
        0.026
      ),
      new THREE.CylinderGeometry(0.034, 0.034, 0.16, 12)
        .rotateX(0.42)
        .translate(0, 0.905, -0.44),
      ...SIDES.flatMap((side) => [
        createPipe(
          [
            [side * 0.05, 0.745, 0.1],
            [side * 0.1, 0.77, 0.5],
            [side * 0.07, 0.84, 0.92]
          ],
          0.013
        ),
        createPipe(
          [
            [side * 0.05, 0.4, 0.16],
            [side * 0.1, 0.6, 0.36],
            [side * 0.1, 0.78, 0.52]
          ],
          0.012
        ),
        createPipe(
          [
            [side * 0.06, 0.28, 0.1],
            [side * 0.12, pegY(RIDER_PEG), 0.03],
            [side * 0.135, pegY(RIDER_PEG), RIDER_PEG.z]
          ],
          0.012
        ),
        // Triangle that holds the peg of the passenger and the silencer.
        createPipe(
          [
            [side * 0.09, 0.42, 0.18],
            [side * 0.18, pegY(PASSENGER_PEG), PASSENGER_PEG.z]
          ],
          0.011
        ),
        createPipe(
          [
            [side * 0.1, 0.66, 0.42],
            [side * 0.18, pegY(PASSENGER_PEG), PASSENGER_PEG.z]
          ],
          0.011
        )
      ])
    ],
    rubber: SIDES.flatMap((side) => [
      createPeg(side, RIDER_PEG),
      createPeg(side, PASSENGER_PEG)
    ]),
    // Side stand, folded up on the left.
    steel: [
      createPipe(
        [
          [-0.1, 0.25, 0.1],
          [-0.125, 0.215, 0.24],
          [-0.13, 0.2, 0.36]
        ],
        0.009
      ),
      box(0.045, 0.008, 0.05, -0.14, 0.196, 0.37)
    ]
  };
}

// Twin shock absorbers with yellow springs.
export function createShocks() {
  const [bottom, top] = [
    new THREE.Vector3(0, 0.36, 0.6),
    new THREE.Vector3(0, 0.75, 0.5)
  ];
  const along = top.clone().sub(bottom).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    along
  );
  const coil = (side, i) => {
    const at = bottom.clone().lerp(top, 0.3 + (0.55 * i) / (COILS - 1));
    return new THREE.TorusGeometry(0.027, 0.0055, 4, 9)
      .applyQuaternion(turn)
      .translate(side * 0.142, at.y, at.z);
  };
  const rod = (side, from, to, radius) => {
    const [start, end] = [from, to].map((share) => bottom.clone().lerp(top, share));
    return createPipe(
      [
        [side * 0.142, start.y, start.z],
        [side * 0.142, end.y, end.z]
      ],
      radius
    );
  };
  return {
    body: SIDES.flatMap((side) => Array.from({ length: COILS }, (_, i) => coil(side, i))),
    chrome: SIDES.map((side) => rod(side, 0, 0.5, 0.0085)),
    black: SIDES.flatMap((side) => [
      rod(side, 0.4, 1, 0.016),
      createDrum(0.018, side * 0.142 - 0.016, side * 0.142 + 0.016, 10).translate(
        0,
        0.36,
        0.6
      ),
      createDrum(0.018, side * 0.142 - 0.04, side * 0.142 + 0.016, 10).translate(
        0,
        0.75,
        0.5
      )
    ])
  };
}

const REAR_MUDGUARD = { radius: 0.42, halfWidth: 0.075, from: 1.15, to: 2.5 };

// A mudguard over the rear wheel, as for createMudguard.
export const createRearMudguard = (mudguard) =>
  createMudguard(mudguard).translate(0, REAR_AXLE.y, REAR_AXLE.z);

// Rear `mudguard`, or null for none here, with the holder of the number plate, and the indicators beside it.
export function createRearEnd(mudguard = REAR_MUDGUARD) {
  return {
    black: [
      ...(mudguard ? [createRearMudguard(mudguard)] : []),
      createPipe(
        [
          [0, 0.82, 0.93],
          [0, 0.72, 0.985],
          [0, 0.6, 0.995]
        ],
        0.018
      ),
      box(0.23, 0.16, 0.008, 0, 0.665, 1.022),
      ...SIDES.map((side) =>
        createPipe(
          [
            [side * 0.04, 0.785, 0.955],
            [side * 0.13, 0.785, 0.965]
          ],
          0.008
        )
      )
    ],
    indicator: SIDES.map((side) =>
      createBlock(0.075, 0.042, 0.05, side * 0.155, 0.785, 0.97)
    ),
    red: [box(0.07, 0.025, 0.008, 0, 0.565, 1.024)]
  };
}
