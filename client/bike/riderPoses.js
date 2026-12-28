import * as THREE from 'three';
import { BIKE } from '../../shared/config.js';
import { clamp, easeBetween, lerp } from '../../shared/math.js';
import { JOINTS } from '../world/street/bodyShape.js';
import { SIDES } from './riderBody.js';
import { SEAT } from './rider.js';

// Poses of the rider on his way back to the bike. One in the world is { hip, body, head, hands, feet }:
// where the middle of his hips is, how his body and head are turned, and for each side where a hand
// or an ankle is (`end`), where the elbow or knee points (`hint`) and how it is turned. A hand is
// turned like its arm, or by `hold` from 0 to 1 like what it holds.

const ANKLE = JOINTS.ankle.y;
// How high a wrist and an ankle are when hand and foot lie on the road.
const WRIST_HEIGHT = 0.05;
const ANKLE_HEIGHT = 0.07;
const { remount: REMOUNT } = BIKE.fall;
const ONE = new THREE.Vector3(1, 1, 1);
const vector = (values) => new THREE.Vector3(...values);

const turnLeft = (angle) =>
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);

// Turned back by `pitch` (below 0 is forward), over to the right by `roll`.
const turnBy = (pitch, roll = 0) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, -roll));

// A pose from plain numbers. Hands and feet are listed left and right, as [across, up, back].
// `elbowBack` is how far behind him his elbows point, unless
// `elbows` and `knees` say towards where. `headTurn` turns his head to the left.
export function createPose({
  hip,
  pitch,
  roll = 0,
  head = 0,
  headTurn = 0,
  hands,
  feet,
  toes = [0, 0],
  elbowBack = 0.35,
  elbows = null,
  knees = null
}) {
  const body = turnBy(pitch, roll);
  const middle = vector(hip);
  const pose = {
    hip: middle,
    body,
    head: turnBy(head).premultiply(turnLeft(headTurn)),
    hands: {},
    feet: {}
  };
  for (const [i, side] of SIDES.entries()) {
    const end = vector(hands[i]);
    // Elbows point back and out, and knees to where the body faces.
    const elbow = new THREE.Vector3(side * 0.45, 0.2, elbowBack)
      .applyQuaternion(body)
      .add(middle);
    pose.hands[side] = {
      end,
      hint: elbows ? vector(elbows[i]) : elbow,
      turn: new THREE.Quaternion(),
      hold: 0
    };
    const ankle = vector(feet[i]);
    const knee = new THREE.Vector3(side * 0.2, 0, -1)
      .applyQuaternion(body)
      .add(ankle.clone().add(middle).multiplyScalar(0.5));
    pose.feet[side] = {
      end: ankle,
      hint: knees ? vector(knees[i]) : knee,
      turn: turnBy(toes[i])
    };
  }
  return pose;
}

// Moves a pose from its own place into the world.
export function placePose(pose, matrix) {
  const turn = new THREE.Quaternion().setFromRotationMatrix(matrix);
  const move = (point) => point.clone().applyMatrix4(matrix);
  const rotate = (rotation) => turn.clone().multiply(rotation);
  const moveLimbs = (limbs) =>
    Object.fromEntries(
      SIDES.map((side) => {
        const limb = limbs[side];
        const placed = {
          end: move(limb.end),
          hint: move(limb.hint),
          turn: rotate(limb.turn)
        };
        return [side, { ...limb, ...placed }];
      })
    );
  return {
    hip: move(pose.hip),
    body: rotate(pose.body),
    head: rotate(pose.head),
    hands: moveLimbs(pose.hands),
    feet: moveLimbs(pose.feet)
  };
}

// The same pose for somebody who is `height` times as tall.
export function scalePose(pose, height) {
  const scaleLimbs = (limbs) =>
    Object.fromEntries(
      SIDES.map((side) => {
        const { end, hint, ...rest } = limbs[side];
        const scaled = {
          end: end.clone().multiplyScalar(height),
          hint: hint.clone().multiplyScalar(height)
        };
        return [side, { ...rest, ...scaled }];
      })
    );
  return {
    ...pose,
    hip: pose.hip.clone().multiplyScalar(height),
    hands: scaleLimbs(pose.hands),
    feet: scaleLimbs(pose.feet)
  };
}

// Lays hands and feet of a pose in the world on the road instead of into it.
export function raiseAboveRoad({ hands, feet }, getGroundHeight) {
  for (const [limbs, least] of [
    [hands, WRIST_HEIGHT],
    [feet, ANKLE_HEIGHT]
  ]) {
    for (const side of SIDES) {
      const { end } = limbs[side];
      const height = Math.max(end.y, getGroundHeight(end.x, end.z) + least);
      limbs[side] = { ...limbs[side], end: end.clone().setY(height) };
    }
  }
}

// A pose between two others of the same place.
export function blendPoses(from, to, share) {
  if (share <= 0) return from;
  if (share >= 1) return to;
  const mix = (one, other) => one.clone().lerp(other, share);
  const turn = (one, other) => one.clone().slerp(other, share);
  const mixLimbs = (one, other) =>
    Object.fromEntries(
      SIDES.map((side) => {
        const [a, b] = [one[side], other[side]];
        const limb = { end: mix(a.end, b.end), hint: mix(a.hint, b.hint) };
        if (a.hold === undefined) return [side, { ...limb, turn: turn(a.turn, b.turn) }];
        // A free hand has no turn of its own to start from.
        const free = a.hold === 0 ? b.turn.clone() : b.hold === 0 ? a.turn.clone() : null;
        const hold = lerp(a.hold, b.hold, share);
        return [side, { ...limb, turn: free ?? turn(a.turn, b.turn), hold }];
      })
    );
  return {
    hip: mix(from.hip, to.hip),
    body: turn(from.body, to.body),
    head: turn(from.head, to.head),
    hands: mixLimbs(from.hands, to.hands),
    feet: mixLimbs(from.feet, to.feet)
  };
}

// The place for placePose of somebody who stands at { x, y, z } and faces `yaw`.
export function getStandingPlace({ x, y, z, yaw }) {
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), turn, ONE);
}

// Sitting on the bike with his hands on the grips, as rider.js has him, `back` metres further back.
export function createSeatPose(holds, back = 0) {
  const shift = new THREE.Vector3(0, 0, back);
  const mirror = ([across, up, behind], side) =>
    vector([side * across, up, behind]).add(shift);
  const pose = {
    hip: vector([0, SEAT.hip.y, SEAT.hip.z]).add(shift),
    body: turnBy(-SEAT.lean),
    head: turnBy(0),
    hands: {},
    feet: {}
  };
  for (const side of SIDES) {
    pose.hands[side] = {
      end: holds[side].at.clone().add(shift),
      hint: mirror(SEAT.elbow, side),
      turn: holds[side].turn.clone(),
      hold: 1
    };
    pose.feet[side] = {
      end: mirror(SEAT.foot, side).add(new THREE.Vector3(0, ANKLE, 0)),
      hint: mirror(SEAT.knee, side),
      turn: turnBy(0)
    };
  }
  return pose;
}

// Beside him on the road instead of in it.
const LYING_ELBOWS = -0.03;
// Limp on his back, for a body that fallenPerson.js turns from standing to lying.
export const LIMP = createPose({
  hip: [0, JOINTS.hip.y, 0],
  pitch: 0,
  elbowBack: LYING_ELBOWS,
  hands: [
    [-0.55, 1.2, 0.04],
    [0.46, 0.98, 0.03]
  ],
  feet: [
    [-0.24, 0.34, 0.03],
    [0.17, 0.1, 0.03]
  ]
});

// The same with the legs together, as a saree keeps them.
export const LIMP_IN_SAREE = createPose({
  hip: [0, JOINTS.hip.y, 0],
  pitch: 0,
  elbowBack: LYING_ELBOWS,
  hands: [
    [-0.42, 1.02, 0.04],
    [0.4, 0.96, 0.03]
  ],
  feet: [
    [-0.14, 0.14, 0.03],
    [0.04, 0.1, 0.03]
  ]
});

// How far ahead of where he lay his feet end up, see REMOUNT.feetAhead.
const FEET = [
  [-0.12, ANKLE, -0.38],
  [0.12, ANKLE, -0.46]
];
// Getting up from his back: he sits up on one hand, pulls his feet in, and pushes himself up.
const RISING = [
  {
    at: 0,
    hip: [0, 0.12, 0],
    pitch: Math.PI / 2,
    elbowBack: LYING_ELBOWS,
    head: Math.PI / 2 - 0.3,
    hands: [
      [-0.55, 0.08, 0.28],
      [0.46, 0.08, 0.06]
    ],
    feet: [
      [-0.2, 0.09, -0.6],
      [0.17, 0.09, -0.82]
    ],
    toes: [0.6, 1.2]
  },
  {
    at: 0.36,
    hip: [0, 0.13, 0],
    pitch: 0.35,
    head: -0.1,
    hands: [
      [-0.3, 0.3, -0.3],
      [0.36, 0.09, 0.24]
    ],
    feet: FEET
  },
  {
    at: 0.64,
    hip: [0.02, 0.4, -0.18],
    pitch: -0.75,
    head: -0.1,
    hands: [
      [-0.16, 0.5, -0.5],
      [0.34, 0.12, -0.04]
    ],
    feet: FEET
  },
  {
    at: 1,
    hip: [0, 0.88, -0.42],
    pitch: -0.18,
    head: 0,
    hands: [
      [-0.27, 0.85, -0.55],
      [0.27, 0.85, -0.45]
    ],
    feet: FEET
  }
].map(({ at, ...numbers }) => ({ at, pose: createPose(numbers) }));

// The same for a passenger, who ends up standing exactly as walkCycle.js lets people stand, so that
// somebody of the crowd can take over.
const PASSENGER_RISING = [
  ...RISING.slice(0, -1),
  {
    at: 1,
    pose: createPose({
      hip: [0, JOINTS.hip.y, -REMOUNT.feetAhead],
      pitch: 0,
      hands: [-1, 1].map((side) => [side * 0.22, 0.837, -REMOUNT.feetAhead - 0.036]),
      feet: [-1, 1].map((side) => [
        side * JOINTS.ankle.x,
        ANKLE,
        0.01 - REMOUNT.feetAhead
      ])
    })
  }
];

// Where his feet stand once he is up, seen from where he lay.
export const RISEN_FEET = Object.fromEntries(
  SIDES.map((side, i) => [side, { right: FEET[i][0], back: FEET[i][2] }])
);

// The pose at `share` of a list of { at, pose }.
function readPoses(keys, share) {
  const next = keys.findIndex(({ at }) => at > share);
  if (next < 0) return keys.at(-1).pose;
  const [from, to] = [keys[next - 1], keys[next]];
  return blendPoses(from.pose, to.pose, easeBetween(from.at, to.at, share));
}

// Getting up, seen from where he lies, with `share` from 0 to 1.
export const getRisingPose = (share) => readPoses(RISING, share);
export const getPassengerRisingPose = (share) => readPoses(PASSENGER_RISING, share);

// On his feet at `place`, walking or running at `speed`. `feet` are those of createSteps, seen in
// the world, and `getHeight` is how high the road is.
export function getWalkingPose(place, speed, feet, getHeight) {
  const run = clamp(speed / 5, 0, 1);
  const { yaw } = place;
  const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  // How far each foot is ahead of the body. The arm of the other side swings along.
  const ahead = Object.fromEntries(
    feet.map(({ side, x, z }) => [
      side,
      clamp((x - place.x) * forward.x + (z - place.z) * forward.z, -0.6, 0.6)
    ])
  );
  const apart = Math.abs(ahead[1] - ahead[-1]);
  const pose = placePose(
    createPose({
      hip: [0, 0.905 - 0.09 * apart, 0],
      pitch: -0.08 - 0.22 * run,
      hands: SIDES.map((side) => [
        side * (0.27 - 0.05 * run),
        0.84 + 0.2 * run + 0.12 * Math.max(0, ahead[-side]),
        -0.06 - 0.12 * run - 0.6 * ahead[-side]
      ]),
      feet: SIDES.map((side) => [side * 0.1, ANKLE, 0])
    }),
    getStandingPlace(place)
  );
  for (const { side, x, z, lift } of feet) {
    // The heel comes up first behind him.
    const heel = Math.max(0, -ahead[side]) * run;
    const height = ANKLE + lift * (0.08 + 0.16 * run) + heel * 0.15;
    const foot = pose.feet[side];
    foot.end.set(x, getHeight(x, z) + height, z);
    foot.turn.multiply(turnBy(-heel * 1.6));
    foot.hint.copy(pose.hip).add(foot.end).multiplyScalar(0.5).add(forward);
  }
  return pose;
}

// Bends down to the bike and takes hold of it. `pose` is how he stands there, `grips` are the holds
// on the handlebar in the world, and `lying` is from 1 for a bike on the road to 0 for upright.
export function getLiftingPose(pose, grips, lying) {
  const drop = 0.3 * lying;
  const bent = pose.body.clone().multiply(turnBy(-0.25 - 0.55 * lying));
  const hip = pose.hip.clone();
  hip.y -= drop;
  // His weight goes back while he pulls.
  hip.add(new THREE.Vector3(0, 0, 0.16 * lying).applyQuaternion(pose.feet[1].turn));
  const hands = Object.fromEntries(
    SIDES.map((side) => {
      const { at, turn } = grips[side];
      const hint = new THREE.Vector3(side * 0.5, 0.1, 0.1).applyQuaternion(bent).add(hip);
      return [side, { end: at, hint, turn, hold: 1 }];
    })
  );
  return { ...pose, hip, body: bent, hands };
}

// Swings the far leg over the tail, sits down and puts his feet on the pegs. Seen from the bike:
// `side` is where he stands, and `seat` comes from createSeatPose.
export function getMountingPose(standing, seat, side, share) {
  const far = -side;
  const over = {
    hip: vector([side * 0.27, 0.91, 0.26]),
    body: turnBy(-0.6, -side * 0.3),
    head: turnBy(-0.15),
    hands: seat.hands,
    feet: {
      [side]: standing.feet[side],
      [far]: {
        end: vector([side * 0.04, 1.12, 0.86]),
        hint: vector([side * 0.2, 0.2, 0.7]),
        turn: turnBy(-1.1)
      }
    }
  };
  const astride = {
    ...over,
    hip: vector([side * 0.05, 0.92, 0.21]),
    body: turnBy(-0.35, -side * 0.06),
    head: turnBy(0),
    feet: {
      [side]: standing.feet[side],
      [far]: {
        end: vector([far * 0.34, 0.5, 0.3]),
        hint: vector([far * 0.4, 0.7, -0.6]),
        turn: turnBy(-0.3)
      }
    }
  };
  return readPoses(
    [
      { at: 0, pose: standing },
      { at: 0.42, pose: over },
      { at: 0.74, pose: astride },
      { at: 1, pose: seat }
    ],
    share
  );
}
