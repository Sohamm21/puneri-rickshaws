import * as THREE from 'three';
import { RICKSHAW as R } from '../../shared/config.js';

const FRONT_WHEEL_Z = -R.wheelbase / 2;
const REAR_WHEEL_Z = R.wheelbase / 2;

const material = (color) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true });

export function createRickshawModel() {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const yellow = material(0xf2b90c);
  const black = material(0x1c1c1c);
  const seat = material(0x7a1f1f);
  const lamp = material(0xfff4c2);

  function addBox(mat, width, height, depth, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
    mesh.position.set(x, y, z);
    chassis.add(mesh);
    return mesh;
  }

  addBox(black, 1.25, 0.12, 2.1, 0, 0.32, 0.15);
  addBox(black, 1.25, 0.55, 0.5, 0, 0.62, 1.0);
  addBox(yellow, 0.7, 0.65, 0.12, 0, 0.62, -0.92);
  addBox(seat, 1.1, 0.16, 0.5, 0, 0.62, 0.55);
  addBox(seat, 0.5, 0.16, 0.35, 0, 0.62, -0.3);
  addBox(yellow, 1.3, 0.12, 2.0, 0, 1.6, 0.2);
  addBox(yellow, 1.25, 0.65, 0.1, 0, 1.22, 1.2);
  addBox(lamp, 0.2, 0.2, 0.06, 0, 0.75, -1.0);
  for (const side of [-1, 1]) {
    addBox(black, 0.06, 0.75, 0.06, side * 0.55, 1.22, -0.72);
    addBox(yellow, 0.06, 0.4, 0.9, side * 0.62, 0.56, 0.75);
  }

  const wheelGeometry = new THREE.CylinderGeometry(R.wheelRadius, R.wheelRadius, 0.12, 12);
  wheelGeometry.rotateZ(Math.PI / 2);

  function addWheel(x, z) {
    const mount = new THREE.Group();
    mount.position.set(x, R.wheelRadius, z);
    const wheel = new THREE.Mesh(wheelGeometry, black);
    mount.add(wheel);
    chassis.add(mount);
    return { mount, wheel };
  }

  const front = addWheel(0, FRONT_WHEEL_Z);
  const wheels = [front, addWheel(-R.halfWidth, REAR_WHEEL_Z), addWheel(R.halfWidth, REAR_WHEEL_Z)];

  const pivot = new THREE.Vector3(0, 0, FRONT_WHEEL_Z);
  const axis = new THREE.Vector3();

  // Rolls about the line from the front wheel to the outer rear wheel, so both stay on the road.
  function applyTilt(tilt) {
    axis.set(Math.sign(tilt) * R.halfWidth, 0, R.wheelbase).normalize();
    chassis.quaternion.setFromAxisAngle(axis, -tilt);
    chassis.position.copy(pivot).applyQuaternion(chassis.quaternion).negate().add(pivot);
  }

  function update(state, dt) {
    root.position.set(state.x, state.y, state.z);
    root.rotation.y = state.yaw;
    applyTilt(state.tilt);
    front.mount.rotation.y = state.steer * 0.5;
    for (const { wheel } of wheels) {
      wheel.rotation.x -= (state.speed / R.wheelRadius) * dt;
    }
  }

  return { root, update };
}
