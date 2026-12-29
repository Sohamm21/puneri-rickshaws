import * as THREE from 'three';
import { PASSENGERS } from '../../shared/config.js';
import {
  ANKLE,
  createStandingPose,
  createTurnedPose,
  reverseMovement
} from '../world/passengers/boardingPoses.js';
import { PASSENGER_PEG } from './measures.js';
import { createPose, placePose } from './riderPoses.js';

// Sitting a little higher than the rider, with the left hand on his shoulder and the right one on the
// thigh. As in riderPoses.js, seen from the middle of the bike.
const ASTRIDE = createPose({
  hip: [0, 0.945, 0.6],
  pitch: -0.05,
  hands: [
    [-0.165, 1.4, 0.2],
    [0.17, 1.0, 0.38]
  ],
  elbows: [
    [-0.4, 1.12, 0.5],
    [0.42, 1.05, 0.62]
  ],
  feet: [-1, 1].map((side) => [
    side * PASSENGER_PEG.x,
    PASSENGER_PEG.top + ANKLE,
    PASSENGER_PEG.z + 0.07
  ]),
  knees: [
    [-0.26, 0.84, 0.215],
    [0.26, 0.84, 0.215]
  ]
});
// In a saree: both legs to the left, one hand on the rider and the other one in the lap.
const SIDEWAYS = placePose(
  createPose({
    hip: [0, 0.96, 0.02],
    pitch: 0.02,
    headTurn: -0.7,
    hands: [
      [-0.08, 1.125, -0.24],
      [0.38, 1.36, -0.08]
    ],
    elbows: [
      [-0.45, 1.05, 0.1],
      [0.4, 0.95, 0.05]
    ],
    feet: [
      [-0.06, 0.56, -0.45],
      [0.07, 0.56, -0.43]
    ],
    knees: [
      [-0.07, 1.1, -0.6],
      [0.07, 1.1, -0.6]
    ]
  }),
  new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 0, 0.6)
);

const LEFT = Math.PI / 2;
// Where they stand beside the bike, and where a hand holds the rider's shoulder.
const DOOR = { right: -0.48, back: 0.62 };
const SHOULDER = [-0.165, 1.4, 0.2];
const LEFT_PEG = [-PASSENGER_PEG.x, PASSENGER_PEG.top + ANKLE, PASSENGER_PEG.z + 0.07];

// Steps on the left peg with a hand on the rider's shoulder, and swings the right leg over the tail.
function getAstrideMovement(ground, height) {
  return [
    { at: 0, pose: createStandingPose(DOOR, 0, ground, height) },
    {
      at: 0.2,
      pose: createTurnedPose({
        hip: [-0.42, 0.91, 0.64],
        pitch: -0.25,
        hands: [SHOULDER, [-0.12, 1.02, 0.42]],
        feet: [
          [-0.36, 0.5, 0.4],
          [-0.388, ground + ANKLE, 0.63]
        ]
      })
    },
    {
      at: 0.32,
      pose: createTurnedPose({
        hip: [-0.36, 0.95, 0.62],
        pitch: -0.32,
        hands: [SHOULDER, [0, 1.1, 0.4]],
        feet: [LEFT_PEG, [-0.388, ground + ANKLE, 0.63]]
      })
    },
    {
      at: 0.56,
      pose: createTurnedPose({
        hip: [-0.17, 1.17, 0.54],
        pitch: -0.38,
        roll: 0.12,
        hands: [SHOULDER, [0.08, 1.2, 0.36]],
        feet: [LEFT_PEG, [-0.06, 1.17, 1.13]],
        toes: [0, -0.9],
        knees: [
          [-0.36, 0.95, 0.1],
          [0.1, 0.4, 0.8]
        ]
      })
    },
    {
      at: 0.78,
      pose: createTurnedPose({
        hip: [-0.02, 1.08, 0.58],
        pitch: -0.2,
        hands: [SHOULDER, [0.15, 1.12, 0.36]],
        feet: [LEFT_PEG, [0.4, 0.72, 0.6]],
        toes: [0, -0.3],
        knees: [
          [-0.33, 0.9, 0.15],
          [0.6, 1, 0.3]
        ]
      })
    },
    { at: 1, pose: ASTRIDE }
  ];
}

// In a saree: with her back to the bike and a hand on the rider's shoulder, she pushes herself up.
function getSidewaysMovement(ground, height) {
  const reach = [-0.08, 1.36, 0.22];
  return [
    { at: 0, pose: createStandingPose(DOOR, LEFT, ground, height) },
    {
      at: 0.35,
      pose: createTurnedPose({
        facing: LEFT,
        hip: [-0.38, 0.84, 0.62],
        pitch: -0.3,
        hands: [[-0.1, 0.96, 0.86], reach],
        feet: [
          [-0.47, ground + ANKLE, 0.71],
          [-0.47, ground + ANKLE, 0.53]
        ]
      })
    },
    {
      at: 0.7,
      pose: createTurnedPose({
        facing: LEFT,
        hip: [-0.14, 1.01, 0.61],
        pitch: -0.12,
        hands: [[-0.05, 0.98, 0.84], reach],
        feet: [
          [-0.47, 0.34, 0.68],
          [-0.47, 0.34, 0.55]
        ]
      })
    },
    { at: 1, pose: SIDEWAYS }
  ];
}

const getMovement = ({ isSaree }, ground, height) =>
  (isSaree ? getSidewaysMovement : getAstrideMovement)(ground, height);

// The seat of a bike for passenger.js. `getSeat` is how somebody with a look of PASSENGER_LOOKS sits,
// `door` and `getFacing` where they stand before and after, `getClimb` and `getDescent` the movements on
// and off for a `ground` seen from the vehicle and somebody `height` times as tall, `outAt` the share
// of the latter when a foot is on the ground, and `pace` how quick all that is.
export const BIKE_SEAT = {
  door: DOOR,
  getSeat: ({ isSaree }) => (isSaree ? SIDEWAYS : ASTRIDE),
  getFacing: ({ isSaree }) => (isSaree ? LEFT : 0),
  getExitFacing: ({ isSaree }) => (isSaree ? LEFT : 0),
  getClimb: getMovement,
  getDescent: (...how) => reverseMovement(getMovement(...how)),
  outAt: 0.65,
  pace: PASSENGERS.boarding.quick
};
