import * as THREE from 'three';
import { PERSON_COLOURS } from '../world/street/personMesh.js';
import { getPassengerLook, PASSENGER_LOOKS } from '../world/passengers/looks.js';
import { PASSENGER_PEG } from './measures.js';
import { putOnLook } from './passengerLook.js';
import { createPersonMaterial } from './rider.js';
import { createRiderBody } from './riderBody.js';
import { createPose, placePose } from './riderPoses.js';

const ANKLE = 0.09;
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

// One kind of passenger as a body of riderBody.js that can be anybody of that kind.
function createKind(kind, material, detail) {
  const look = PASSENGER_LOOKS[kind];
  const colours = { ...PERSON_COLOURS, ...look.colours };
  const body = createRiderBody({ kind: look, colours }, material, detail);
  const { geometry } = body.mesh;
  const { position, color } = geometry.attributes;
  geometry.setAttribute(
    'pattern',
    new THREE.BufferAttribute(new Float32Array(position.count), 1)
  );
  const plain = { position: position.array.slice(), color: color.array.slice() };
  body.mesh.name = 'passenger';
  body.mesh.castShadow = true;
  body.mesh.receiveShadow = true;
  return {
    ...body,
    kind,
    id: null,
    isSaree: Boolean(look.isSaree),
    seat: look.isSaree ? SIDEWAYS : ASTRIDE,
    // Becomes the passenger numbered `id`.
    become(id) {
      this.id = id;
      this.size = getPassengerLook(id);
      putOnLook(geometry, plain, this.size);
      body.setSize(this.size);
    }
  };
}

// The seat behind the rider, for whoever was waiting at the kerb. Every kind is made ahead, so nothing
// stops the picture at a pickup. `root` belongs on the bike.
export function createPassengerSeat(detail) {
  const material = createPersonMaterial({ hasPattern: true });
  const bodies = Object.fromEntries(
    Object.keys(PASSENGER_LOOKS).map((kind) => [kind, createKind(kind, material, detail)])
  );
  const root = new THREE.Group();
  root.name = 'passengerSeat';
  root.add(...Object.values(bodies).map(({ mesh }) => mesh));
  // Who should sit there, as last told, and the body that does.
  let wanted = null;
  let sitting = null;

  // Lets the passenger { kind, id } sit down, or nobody for null. Does nothing if that is no news.
  function show(passenger) {
    if (wanted?.id === passenger?.id && wanted?.kind === passenger?.kind) return;
    wanted = passenger && { kind: passenger.kind, id: passenger.id };
    if (sitting) sitting.mesh.visible = false;
    sitting = null;
    if (!passenger) return;
    sitting = bodies[passenger.kind];
    // It may still belong to somebody who fell off before.
    root.add(sitting.mesh);
    sitting.become(passenger.id);
    sitting.setPose(sitting.seat);
    sitting.mesh.visible = true;
  }

  // Hands over the body of whoever sits there, for somebody who is thrown off, or null. The seat stays
  // empty until the next passenger.
  function takeOff() {
    const taken = sitting;
    sitting = null;
    return taken;
  }

  return { root, show, takeOff, getSitting: () => sitting };
}
