import * as THREE from 'three';
import { easeBetween } from '../../../shared/math.js';
import { GRIP, JOINTS } from './bodyShape.js';
import { readTable } from './roundedShape.js';
import {
  blendDistances,
  getBoneDistance,
  getOutward,
  growSkin,
  settleOnSkin
} from './smoothSkin.js';

// The hands of the driver, which are right in front of the camera when looking through his eyes.
// They are described on a hand that holds a bar, as [inward, back, up] in metres from the middle of
// the grip: towards the thumb, towards the wrist and out of the back of the hand. Bones have their
// radius as a fourth number.

// Each finger from the wrist: the start and middle of its bone in the palm, its knuckle, its two
// joints and its tip.
const FINGERS = [
  [
    [0.013, 0.086, 0.027, 0.0115],
    [0.024, 0.046, 0.0312, 0.0088],
    [0.0335, 0.015, 0.036, 0.0116],
    [0.0365, -0.031, 0.0355, 0.0094],
    [0.036, -0.041, 0.008, 0.0082],
    [0.0345, -0.025, -0.018, 0.007]
  ],
  [
    [0.005, 0.088, 0.029, 0.0115],
    [0.0085, 0.046, 0.0338, 0.0088],
    [0.0112, 0.011, 0.038, 0.012],
    [0.013, -0.037, 0.0365, 0.0096],
    [0.013, -0.045, 0.008, 0.0083],
    [0.0125, -0.027, -0.02, 0.007]
  ],
  [
    [-0.005, 0.088, 0.028, 0.0112],
    [-0.0075, 0.047, 0.0324, 0.0085],
    [-0.0112, 0.015, 0.0364, 0.0114],
    [-0.0108, -0.032, 0.0355, 0.0091],
    [-0.0105, -0.042, 0.008, 0.0079],
    [-0.01, -0.026, -0.0185, 0.0067]
  ],
  [
    [-0.013, 0.086, 0.025, 0.0108],
    [-0.0225, 0.049, 0.0282, 0.0084],
    [-0.0325, 0.022, 0.0322, 0.0104],
    [-0.0335, -0.021, 0.0335, 0.0082],
    [-0.033, -0.035, 0.012, 0.0071],
    [-0.031, -0.028, -0.011, 0.0061]
  ]
];
// From the wrist to the tip, lying along the back of the bar.
const THUMB = [
  [0.018, 0.08, 0.018, 0.0145],
  [0.047, 0.046, 0.014, 0.0125],
  [0.071, 0.035, 0.001, 0.0102],
  [0.086, 0.027, -0.014, 0.0078]
];
// Skin between the thumb and the first finger.
const WEB = [
  [0.024, 0.045, 0.028, 0.008],
  [0.036, 0.05, 0.017, 0.0085]
];
const SOFTNESS = { palm: 0.0034, fingers: 0.006 };
// The forearm from the wrist up to the elbow: [height, half width, half depth].
const FOREARM = [
  [0.825, 0.0255, 0.0175],
  [0.85, 0.0265, 0.0185],
  [0.89, 0.029, 0.0225],
  [0.94, 0.033, 0.029],
  [1.0, 0.0375, 0.0355],
  [1.05, 0.0395, 0.0395],
  [1.09, 0.0375, 0.0385]
];
// The hand has its own skin up to here, a little over the end of the forearm.
const CUT = 0.893;
const OVERLAP = 0.012;
const BAR = { y: JOINTS.wrist.y - GRIP.down, z: JOINTS.wrist.z + GRIP.back };
const BOX = {
  min: [-0.052, -0.06, -0.034],
  max: [0.1, CUT - BAR.y, 0.06],
  cell: 0.0046
};
const NAIL = { halfWidth: 0.0056, halfLength: 0.0068, lift: 0.0005, rings: 3, sides: 12 };
const NAIL_TINT = [1.42, 1.5, 1.55];

const toVector = ([x, y, z]) => new THREE.Vector3(x, y, z);

// How far a point is from the skin of the forearm, which ends inside the wrist.
function getForearmDistance([inward, back, up]) {
  const y = BAR.y + back;
  const [, halfWidth, halfDepth] = readTable(FOREARM, y);
  const depth = up - BAR.z;
  const share = Math.sqrt((inward / halfWidth) ** 2 + (depth / halfDepth) ** 2);
  const slope = Math.hypot(inward / halfWidth ** 2, depth / halfDepth ** 2) || 1;
  const around = share < 0.01 ? -halfDepth : (share * (share - 1)) / slope;
  return Math.max(around, FOREARM[0][0] + 0.012 - y);
}

// The nearest of the bones along a path.
function getPathDistance(point, path) {
  let nearest = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    nearest = Math.min(nearest, getBoneDistance(point, path[i], path[i + 1]));
  }
  return nearest;
}

const PALM_BONES = FINGERS.map((finger) => finger.slice(0, 3));
const FINGER_BONES = FINGERS.map((finger) => finger.slice(2));

// Palm, forearm and thumb, all flowing into each other.
function getPalmDistance(point) {
  const distances = [
    ...PALM_BONES.map((path) => getPathDistance(point, path)),
    getPathDistance(point, THUMB),
    getPathDistance(point, WEB),
    getForearmDistance(point)
  ];
  const nearest = Math.min(...distances);
  const sum = distances.reduce(
    (total, distance) => total + Math.exp((nearest - distance) / SOFTNESS.palm),
    0
  );
  return nearest - SOFTNESS.palm * Math.log(sum);
}

// Fingers flow into the palm but not into each other.
function getHandDistance(point) {
  const palm = getPalmDistance(point);
  let nearest = palm;
  for (const path of FINGER_BONES) {
    const finger = getPathDistance(point, path);
    nearest = Math.min(nearest, blendDistances(palm, finger, SOFTNESS.fingers));
  }
  return nearest;
}

// Darker creases over the joints and between the fingers, and paler tendons behind the knuckles.
function getSkinTint(point) {
  const near = (place, reach) =>
    Math.exp(-((toVector(point).distanceTo(toVector(place)) / reach) ** 2));
  let shade = 1;
  for (const [, middle, knuckle, joint, lastJoint] of FINGERS) {
    shade -= 0.13 * near([knuckle[0], knuckle[1], knuckle[2] + knuckle[3]], 0.008);
    shade -= 0.2 * near([joint[0], joint[1], joint[2] + joint[3]], 0.0075);
    shade -=
      0.14 * near([lastJoint[0], lastJoint[1] - lastJoint[3], lastJoint[2]], 0.006);
    const tendon = getBoneDistance(point, middle, knuckle) + middle[3] - 0.011;
    shade += 0.09 * Math.exp(-((Math.max(0, tendon) / 0.003) ** 2));
  }
  const thumbJoint = THUMB[2];
  shade -=
    0.14 * near([thumbJoint[0], thumbJoint[1] + 0.009, thumbJoint[2] + 0.005], 0.007);

  const [first, second] = FINGER_BONES.map((path) => getPathDistance(point, path)).sort(
    (a, b) => a - b
  );
  const isOnFinger = 1 - easeBetween(0.001, 0.006, first);
  shade -= 0.55 * isOnFinger * (1 - easeBetween(0.001, 0.011, second));
  // Less light gets between the hand and the bar.
  shade -= 0.25 * (1 - easeBetween(0.022, 0.032, Math.hypot(point[1], point[2])));
  // Blood shows through where the skin is creased, so it turns reddish and not grey.
  const dark = 1 - shade;
  return [1 - dark * 0.85, 1 - dark * 1.05, 1 - dark * 1.1];
}

// An oval nail on the back of the end of the thumb, as rings round its middle.
function createThumbNail() {
  const [joint, tip] = [THUMB[2], THUMB[3]].map(toVector);
  const along = tip.clone().sub(joint).normalize();
  // Turned up and back, to the eyes of the driver.
  const outward = new THREE.Vector3(0, 0.75, 0.66).addScaledVector(
    along,
    -along.dot(new THREE.Vector3(0, 0.75, 0.66))
  );
  outward.normalize();
  const across = along.clone().cross(outward);
  const middle = tip.clone().addScaledVector(outward, THUMB[3][3]);
  const place = (ring, angle) => {
    const share = ring / NAIL.rings;
    const spot = middle
      .clone()
      .addScaledVector(across, Math.cos(angle) * share * NAIL.halfWidth)
      .addScaledVector(along, Math.sin(angle) * share * NAIL.halfLength)
      .toArray();
    const settled = settleOnSkin(getHandDistance, spot);
    const out = getOutward(getHandDistance, settled);
    // Its edge goes into the skin.
    const lift = ring === NAIL.rings ? -NAIL.lift : NAIL.lift;
    return settled.map((value, axis) => value + out[axis] * lift);
  };
  const points = [place(0, 0)];
  const triangles = [];
  for (let ring = 1; ring <= NAIL.rings; ring++) {
    for (let i = 0; i < NAIL.sides; i++) {
      points.push(place(ring, (i / NAIL.sides) * Math.PI * 2));
      const next = (i + 1) % NAIL.sides;
      const start = 1 + (ring - 1) * NAIL.sides;
      if (ring === 1) {
        triangles.push(0, start + i, start + next);
        continue;
      }
      const inner = start - NAIL.sides;
      triangles.push(inner + i, start + i, start + next);
      triangles.push(inner + i, start + next, inner + next);
    }
  }
  return { points, triangles };
}

// How much each point goes along with the two bones of the thumb that move.
function getThumbShares(point) {
  const thumb = getPathDistance(point, THUMB.slice(1));
  const rest = Math.min(
    ...PALM_BONES.map((path) => getPathDistance(point, path)),
    ...FINGER_BONES.map((path) => getPathDistance(point, path)),
    getBoneDistance(point, THUMB[0], THUMB[1])
  );
  const thumbShare = easeBetween(-0.006, 0.012, rest - thumb);
  const [middle, joint, tip] = THUMB.slice(1).map(toVector);
  const along = tip.sub(middle).normalize();
  const past = toVector(point).sub(joint).dot(along);
  const end = easeBetween(-0.007, 0.007, past);
  return { thumb: thumbShare, end };
}

let sharedHand = null;

// The hand as it holds the bar, made once: `points`, `triangles`, `tints` and `thumbShares`.
function getHand() {
  if (sharedHand) return sharedHand;
  const skin = growSkin(getHandDistance, BOX);
  const nail = createThumbNail();
  const points = [...skin.points, ...nail.points];
  sharedHand = {
    points,
    triangles: [
      ...skin.triangles,
      ...nail.triangles.map((corner) => corner + skin.points.length)
    ],
    tints: [...skin.points.map(getSkinTint), ...nail.points.map(() => NAIL_TINT)],
    thumbShares: points.map(getThumbShares)
  };
  return sharedHand;
}

// Returns a function that moves a point of a bone from where the bone was to where it is now.
function moveBone([from, to], [newFrom, newTo]) {
  const [before, after] = [to.clone().sub(from), newTo.clone().sub(newFrom)];
  const stretch = after.length() / before.length();
  const direction = before.clone().normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(
    direction,
    after.clone().normalize()
  );
  return (point) => {
    const offset = point.clone().sub(from);
    offset.addScaledVector(direction, offset.dot(direction) * (stretch - 1));
    return offset.applyQuaternion(turn).add(newFrom);
  };
}

// Stretches the thumb out until its tip is at `tip`. Returns all points of the hand.
function stretchThumb({ points, thumbShares }, tip) {
  const [root, joint, end] = THUMB.slice(1).map(toVector);
  const bone = joint.distanceTo(root);
  const share = bone / (bone + end.distanceTo(joint));
  const newJoint = root.clone().lerp(tip, share);
  // Bent a little upwards, as a thumb that presses.
  newJoint.z += 0.004;
  const moveFirst = moveBone([root, joint], [root, newJoint]);
  const moveLast = moveBone([joint, end], [newJoint, tip]);
  return points.map((point, i) => {
    const { thumb, end: endShare } = thumbShares[i];
    if (thumb === 0) return point;
    const place = toVector(point);
    const moved = moveFirst(place).lerp(moveLast(place), endShare);
    return place.lerp(moved, thumb).toArray();
  });
}

// The left (-1) or right (1) hand of somebody standing, already closed round a bar that goes
// across behind the palm. With a `thumbTip` of [x, y, z] the thumb is stretched out to there, and
// all points keep their order.
export function createCloseHand(side, thumbTip) {
  const hand = getHand();
  const toStanding = ([inward, back, up]) => [
    side * (JOINTS.wrist.x - inward),
    BAR.y + back,
    BAR.z - up
  ];
  const points = thumbTip
    ? stretchThumb(
        hand,
        new THREE.Vector3(
          JOINTS.wrist.x - side * thumbTip[0],
          thumbTip[1] - BAR.y,
          BAR.z - thumbTip[2]
        )
      )
    : hand.points;
  // The left hand is a mirror image, so its triangles are listed the other way round.
  const triangles =
    side > 0
      ? hand.triangles
      : hand.triangles.map((_, i, all) => all[i - (i % 3) + [0, 2, 1][i % 3]]);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(points.flatMap(toStanding), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(hand.tints.flat(), 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

// Rings of the forearm above the hand up to the elbow, as [height, half width, half depth].
export function getCloseForearm() {
  const start = CUT - OVERLAP;
  return [readTable(FOREARM, start), ...FOREARM.filter(([y]) => y > start)];
}
