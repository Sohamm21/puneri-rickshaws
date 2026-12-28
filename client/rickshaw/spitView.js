import * as THREE from 'three';
import { SPIT } from '../../shared/config.js';
import { createRandom } from '../../shared/random.js';

// Rust brown like the old stains on the walls, and never red, or it looks like blood.
const GUTKA_COLOUR = 0x74481c;
const STAIN_COLOUR = 0x523617;
const STAIN_CORNERS = 14;
// Just above the road, so the two surfaces do not flicker through each other.
const STAIN_LIFT = 0.012;

// Flat blot with an uneven edge, one metre across.
function createStainShape() {
  const random = createRandom(5);
  const shape = new THREE.CircleGeometry(0.5, STAIN_CORNERS).rotateX(-Math.PI / 2);
  const { position } = shape.attributes;
  // Point 0 is the middle, and the last point closes the circle on top of the first.
  const stretches = Array.from({ length: STAIN_CORNERS }, () => 0.75 + random() * 0.45);
  for (let i = 1; i < position.count; i++) {
    const stretch = stretches[(i - 1) % STAIN_CORNERS];
    position.setXYZ(i, position.getX(i) * stretch, 0, position.getZ(i) * stretch);
  }
  return shape;
}

// Draws the drops and stains of gutkaSpit.js, with one draw call each.
export function createSpitView({ drops, stains }) {
  const dropMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.5, 6, 5),
    new THREE.MeshStandardMaterial({ color: GUTKA_COLOUR, roughness: 0.25 }),
    SPIT.maxDrops
  );
  const stainMesh = new THREE.InstancedMesh(
    createStainShape(),
    new THREE.MeshStandardMaterial({
      color: STAIN_COLOUR,
      roughness: 0.55,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    }),
    SPIT.maxStains
  );
  stainMesh.receiveShadow = true;
  const group = new THREE.Group().add(dropMesh, stainMesh);
  const copy = new THREE.Object3D();
  const flight = new THREE.Vector3();

  function place(mesh, items, apply) {
    items.forEach((item, i) => {
      apply(item);
      copy.updateMatrix();
      mesh.setMatrixAt(i, copy.matrix);
    });
    mesh.count = items.length;
    mesh.visible = items.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }

  function update() {
    // Drawn out along their flight, so together they look like a stream instead of beads.
    place(dropMesh, drops, ({ x, y, z, velocityX, velocityY, velocityZ, size }) => {
      copy.position.set(x, y, z);
      flight.set(velocityX, velocityY, velocityZ);
      const length = size * (1 + flight.length() * SPIT.stretch);
      copy.lookAt(flight.add(copy.position));
      copy.scale.set(size, size, length);
    });
    place(stainMesh, stains, ({ x, y, z, yaw, width, length, share }) => {
      copy.position.set(x, y + STAIN_LIFT, z);
      copy.rotation.set(0, yaw, 0);
      copy.scale.set(width * share, 1, length * share);
    });
  }

  // They move, so a fixed bounding box would hide them.
  for (const mesh of [dropMesh, stainMesh]) mesh.frustumCulled = false;
  update();
  return { group, update };
}
