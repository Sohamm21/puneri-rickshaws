import {
  ANKLE,
  createStandingPose,
  createTurnedPose
} from '../world/passengers/boardingPoses.js';

// How a passenger sits on the back seat, and gets there and out again by the doorway on the left. All
// places are in metres, seen from the rickshaw. The bar over the doorway is 1.3 m high.

const INWARDS = -Math.PI / 2;
const OUTWARDS = Math.PI / 2;
const DOOR = { right: -1, back: 0.33 };
// An ankle over the floor.
const FLOOR = 0.335 + ANKLE;
// The bar beside the doorway that they hold on to.
const POST = [-0.62, 1.1, 0.1];
// Somebody with a backpack has to sit further forward.
const BACKPACK_ROOM = 0.13;

// Sitting upright with both hands on the thighs.
function getSeat({ hasBackpack, isSaree }) {
  const ahead = hasBackpack ? BACKPACK_ROOM : 0;
  const apart = isSaree ? 0.08 : 0.12;
  const mirror = (across, up, back) => [-1, 1].map((side) => [side * across, up, back]);
  return createTurnedPose({
    hip: [0, 0.79, 0.9 - ahead],
    pitch: 0.04,
    hands: mirror(0.14, 0.95, 0.56 - ahead),
    elbows: mirror(0.42, 0.95, 0.95 - ahead),
    feet: mirror(apart, FLOOR, 0.44 - ahead * 0.8),
    knees: mirror(apart + 0.03, 1.3, 0.2)
  });
}

// Puts the right foot on the floor, ducks under the bar, turns and sits down.
function getClimb(look, ground, height) {
  const onGround = [-0.99, ground + ANKLE, 0.238];
  return [
    { at: 0, pose: createStandingPose(DOOR, INWARDS, ground, height) },
    {
      at: 0.17,
      pose: createTurnedPose({
        facing: INWARDS,
        hip: [-1.02, 0.86, 0.33],
        pitch: -0.4,
        hands: [POST, [-0.7, 1, 0.52]],
        feet: [onGround, [-0.74, 0.54, 0.42]]
      })
    },
    {
      at: 0.34,
      pose: createTurnedPose({
        facing: INWARDS,
        hip: [-0.99, 0.8, 0.33],
        pitch: -0.95,
        head: -0.5,
        hands: [POST, [-0.58, 0.95, 0.54]],
        feet: [onGround, [-0.42, FLOOR, 0.42]]
      })
    },
    {
      at: 0.58,
      pose: createTurnedPose({
        facing: INWARDS,
        hip: [-0.47, 0.8, 0.38],
        pitch: -1,
        head: -0.4,
        hands: [
          [-0.25, 1.03, 0.1],
          [-0.3, 0.85, 0.62]
        ],
        feet: [
          [-0.56, 0.55, 0.27],
          [-0.42, FLOOR, 0.42]
        ]
      })
    },
    {
      at: 0.8,
      pose: createTurnedPose({
        facing: -0.5,
        hip: [-0.14, 0.86, 0.62],
        pitch: -0.5,
        hands: [
          [-0.18, 1.03, 0.1],
          [0.2, 0.83, 0.72]
        ],
        feet: [
          [-0.18, FLOOR, 0.36],
          [-0.02, FLOOR + 0.05, 0.42]
        ]
      })
    },
    { at: 1, pose: getSeat(look) }
  ];
}

// Leans forward, turns to the doorway, ducks, puts the left foot on the ground and stands up.
function getDescent(look, ground, height) {
  const onGround = [-0.99, ground + ANKLE, 0.422];
  const onFloor = [-0.4, FLOOR, 0.27];
  return [
    { at: 0, pose: getSeat(look) },
    {
      at: 0.2,
      pose: createTurnedPose({
        facing: 0.5,
        hip: [-0.2, 0.83, 0.64],
        pitch: -0.55,
        hands: [
          [-0.36, 0.83, 0.72],
          [-0.2, 1.03, 0.1]
        ],
        feet: [
          [-0.32, FLOOR, 0.42],
          [-0.12, FLOOR + 0.04, 0.34]
        ]
      })
    },
    {
      at: 0.4,
      pose: createTurnedPose({
        facing: OUTWARDS,
        hip: [-0.46, 0.79, 0.36],
        pitch: -1,
        head: -0.4,
        hands: [[-0.58, 0.95, 0.54], POST],
        feet: [[-0.78, 0.5, 0.43], onFloor]
      })
    },
    {
      at: 0.56,
      pose: createTurnedPose({
        facing: OUTWARDS,
        hip: [-0.62, 0.75, 0.34],
        pitch: -0.95,
        head: -0.4,
        hands: [[-0.58, 0.95, 0.54], POST],
        feet: [onGround, onFloor]
      })
    },
    {
      at: 0.78,
      pose: createTurnedPose({
        facing: OUTWARDS,
        hip: [-0.97, 0.87, 0.33],
        pitch: -0.35,
        hands: [[-0.95, 0.9, 0.6], POST],
        feet: [onGround, [-0.76, 0.52, 0.25]]
      })
    },
    { at: 1, pose: createStandingPose(DOOR, OUTWARDS, ground, height) }
  ];
}

// The back seat for passenger.js, as BIKE_SEAT is that of a bike.
export const AUTO_SEAT = {
  door: DOOR,
  getSeat,
  getFacing: () => INWARDS,
  getExitFacing: () => OUTWARDS,
  getClimb,
  getDescent,
  outAt: 0.56
};
