import * as THREE from 'three';
import { PERSON_COLOURS } from '../world/street/personMesh.js';
import { getPassengerLook, PASSENGER_LOOKS } from '../world/passengers/looks.js';
import { putOnLook } from './passengerLook.js';
import { BIKE_SEAT } from './passengerPoses.js';
import { createPersonMaterial } from './rider.js';
import { createRiderBody } from './riderBody.js';

// One kind of passenger as a body of riderBody.js that can be anybody of that kind, and sits as the
// `place` of createPassengerSeat says.
function createKind(kind, place, material, detail) {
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
    look,
    isSaree: Boolean(look.isSaree),
    seat: place.getSeat(look),
    // Becomes the passenger numbered `id`.
    become(id) {
      this.id = id;
      this.size = getPassengerLook(id);
      putOnLook(geometry, plain, this.size);
      body.setSize(this.size);
    }
  };
}

// The seat behind the driver, for whoever was waiting at the kerb. Every kind is made ahead, so nothing
// stops the picture at a pickup. `root` belongs on the vehicle. `place` says how people sit there and how
// they get on and off, as BIKE_SEAT does.
export function createPassengerSeat(detail, place = BIKE_SEAT) {
  const material = createPersonMaterial({ hasPattern: true });
  const bodies = Object.fromEntries(
    Object.keys(PASSENGER_LOOKS).map((kind) => [
      kind,
      createKind(kind, place, material, detail)
    ])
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

  // Puts a body that was on its way back on the seat.
  function settle(body) {
    root.add(body.mesh);
    body.setPose(body.seat);
    body.mesh.visible = true;
  }

  return { root, place, show, takeOff, settle, getSitting: () => sitting };
}
