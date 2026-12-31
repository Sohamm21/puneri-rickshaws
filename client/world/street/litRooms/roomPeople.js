import { box } from '../../../geometry.js';
import { getFaceZ } from '../faceShape.js';
import { createParts, mergePerson, PERSON_COLOURS } from '../personMesh.js';
import { createPersonParts, PERSON_KINDS } from '../personModel.js';
import { createSeatedPose } from '../personPose.js';

export const [STUDENT, WOMAN, GIRL, CLERK, KAKU] = PERSON_KINDS;
const LIPS = 0x5e342b;
// Metres from the middle of a table to the middle of a chair at which hands lie on the table.
export const CHAIR_DISTANCE = 0.62;

// Poses as in personPose.js, for people who face -z.
export const EATING = createSeatedPose({
  hip: { y: 0.55, z: 0.03 },
  lean: 0.16,
  knee: [0.11, 0.51, -0.37],
  foot: [0.12, 0, -0.33],
  elbow: [0.34, 0.8, -0.12],
  hand: [0.15, 0.86, 0.2 - CHAIR_DISTANCE]
});
export const LEANING_BACK = createSeatedPose({
  hip: { y: 0.55, z: 0.02 },
  lean: -0.07,
  knee: [0.13, 0.51, -0.39],
  foot: [0.13, 0, -0.42],
  elbow: [0.32, 0.8, 0.06],
  hand: [0.12, 0.62, -0.3]
});
const createStandingPose = (hand, elbow) =>
  createSeatedPose({
    hip: { y: 0.92, z: 0 },
    lean: 0.03,
    knee: [0.09, 0.5, -0.01],
    foot: [0.1, 0, 0.01],
    elbow,
    hand
  });
export const AT_COUNTER = createStandingPose([0.2, 0.99, -0.34], [0.36, 1.08, 0.05]);
export const CARRYING = createStandingPose([0.17, 1.12, -0.33], [0.3, 1.06, 0.02]);
export const STANDING = createStandingPose([0.25, 0.8, -0.03], [0.33, 1.1, 0.05]);

// Eyes, brows, nose and mouth in a few triangles, for somebody whose head has no face of its own.
function createPlainFace({ hasMoustache, isWoman }) {
  const { parts, add } = createParts();
  const put = (colour, x, y, width, height, depth) =>
    add(colour, box(width, height, depth, x, y, getFaceZ(x, y) + 0.004));
  for (const side of [-1, 1]) {
    put('eyes', side * 0.031, 1.6215, 0.022, 0.008, 0.012);
    put('hair', side * 0.032, 1.6405, 0.034, isWoman ? 0.004 : 0.007, 0.014);
  }
  put('skin', 0, 1.577, 0.02, 0.034, 0.03);
  put('lips', 0, 1.532, 0.038, 0.007, 0.014);
  if (hasMoustache) put('hair', 0, 1.546, 0.052, 0.01, 0.016);
  return parts;
}

// One person who keeps still at (x, z), in plain colours and with feet at `floor`. `isNear` is for somebody seen from
// close by.
export function createRoomPerson({ x, z, yaw, kind, shirt, pose, isNear }, floor) {
  const parts = createPersonParts(
    { ...kind, hasBackpack: false },
    isNear ? 'near' : 'far'
  );
  if (!isNear) {
    for (const [name, shapes] of Object.entries(createPlainFace(kind))) {
      parts[name] = [...(parts[name] ?? []), ...shapes];
    }
  }
  Object.values(parts).flat().forEach(pose.bend);
  const person = mergePerson(parts, { ...PERSON_COLOURS, lips: LIPS, dyed: shirt });
  for (const name of ['limb', 'surface']) person.deleteAttribute(name);
  return person.rotateY(yaw).translate(x, floor, z);
}

// Where a chair stands, `turn` quarters round its table. Whoever sits on it faces -z before the turn, as all people do.
export function getChairPlace({ x, z }, turn) {
  const yaw = (turn * Math.PI) / 2;
  return {
    x: x + Math.sin(yaw) * CHAIR_DISTANCE,
    z: z + Math.cos(yaw) * CHAIR_DISTANCE,
    yaw
  };
}
