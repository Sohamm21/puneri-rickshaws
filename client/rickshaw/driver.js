import * as THREE from 'three';
import { box, limb, mergeParts, sphere } from '../geometry.js';
import { createDriverMaterials } from './materials.js';

// Joints the driver bends at, in the space of the rickshaw.
const WAIST = new THREE.Vector3(0, 0.82, -0.18);
const NECK = new THREE.Vector3(0, 1.22, -0.23);
const MOUTH = new THREE.Vector3(0, 1.315, -0.36);
const SHOULDER = new THREE.Vector3(0.2, 1.13, -0.22);
const HAND = new THREE.Vector3(0.26, 1.01, -0.6);
const ARM_AXIS = new THREE.Vector3(0, 0, 1);
// How he leans all the way out of the right side: shifting along the seat in metres, and bending
// and turning in radians.
const LEAN_OUT = { slide: 0.42, waist: 0.7, neck: 0.35, turn: 1.25 };

// Puts a part that was modelled in place into a group that turns around `joint`.
function hinge(part, joint) {
  part.position.sub(joint);
  const group = new THREE.Group().add(part);
  group.position.copy(joint);
  return group;
}

function createLegs(materials) {
  const trousers = [];
  const dark = [];
  for (const side of [-1, 1]) {
    trousers.push(
      limb([side * 0.09, 0.76, -0.2], [side * 0.17, 0.74, -0.52], 0.075),
      limb([side * 0.17, 0.74, -0.52], [side * 0.17, 0.46, -0.52], 0.055)
    );
    dark.push(box(0.09, 0.06, 0.22, side * 0.17, 0.4, -0.57));
  }
  return mergeParts(materials, [{ trousers, dark }]);
}

function createTorso(materials) {
  const shirt = [
    limb([0, 0.82, -0.18], [0, 1.1, -0.22], 0.15),
    limb([-0.14, 1.14, -0.22], [0.14, 1.14, -0.22], 0.075)
  ];
  return mergeParts(materials, [{ shirt }]);
}

function createHead(materials) {
  const skin = [
    limb([0, 1.2, -0.23], [0, 1.27, -0.24], 0.05),
    sphere(0.105, 0, 1.38, -0.25).scale(0.95, 1, 1),
    sphere(0.025, 0, 1.37, -0.36)
  ];
  const dark = [
    new THREE.SphereGeometry(0.115, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)
      .rotateX(0.35)
      .translate(0, 1.4, -0.24),
    box(0.09, 0.02, 0.025, 0, 1.338, -0.35)
  ];
  return mergeParts(materials, [{ skin, dark }]);
}

// An arm that keeps hold of the handlebar while the shoulder moves. `side` is -1 for left.
function createArm(materials, side) {
  const shoulder = SHOULDER.clone().setX(side * SHOULDER.x);
  const hand = HAND.clone().setX(side * HAND.x);
  const reach = hand.clone().sub(shoulder);
  const restLength = reach.length();
  const straighten = new THREE.Quaternion().setFromUnitVectors(
    reach.normalize(),
    ARM_AXIS
  );
  // Modelled in place, then laid along one axis so it can be aimed and stretched.
  const lay = (geometry) =>
    geometry.translate(-shoulder.x, -shoulder.y, -shoulder.z).applyQuaternion(straighten);
  const arm = mergeParts(materials, [
    {
      shirt: [lay(limb([side * 0.2, 1.13, -0.22], [side * 0.28, 0.96, -0.32], 0.05))],
      skin: [
        lay(limb([side * 0.28, 0.96, -0.32], [side * 0.26, 1.0, -0.56], 0.036)),
        lay(sphere(0.045, side * 0.26, 1.01, -0.6))
      ]
    }
  ]);
  const direction = new THREE.Vector3();

  function follow(waist) {
    arm.position.copy(shoulder).sub(WAIST).applyQuaternion(waist.quaternion);
    arm.position.add(waist.position);
    direction.copy(hand).sub(arm.position);
    arm.scale.z = direction.length() / restLength;
    arm.quaternion.setFromUnitVectors(ARM_AXIS, direction.normalize());
  }

  return { arm, follow };
}

// The driver on his seat. `setLean` takes 0 for sitting up to 1 for his head out of the right
// side, as when he spits.
export function createDriver() {
  const materials = createDriverMaterials();
  const waist = hinge(createTorso(materials), WAIST);
  const neck = hinge(createHead(materials), NECK);
  neck.position.sub(WAIST);
  waist.add(neck);
  const mouth = new THREE.Object3D();
  mouth.position.copy(MOUTH).sub(NECK);
  neck.add(mouth);
  const arms = [-1, 1].map((side) => createArm(materials, side));
  const root = new THREE.Group();
  root.add(createLegs(materials), waist, ...arms.map(({ arm }) => arm));

  function setLean(lean) {
    waist.position.x = WAIST.x + LEAN_OUT.slide * lean;
    waist.rotation.z = -LEAN_OUT.waist * lean;
    neck.rotation.set(0, -LEAN_OUT.turn * lean, -LEAN_OUT.neck * lean, 'ZYX');
    for (const { follow } of arms) follow(waist);
  }

  setLean(0);
  return { root, mouth, setLean };
}
