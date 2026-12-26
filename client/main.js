import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { createScene } from './world/scene.js';
import { createPhysicsWorld } from './world/physics.js';

async function main() {
  const container = document.getElementById('app');
  const { scene, camera, renderer } = createScene(container);
  const world = await createPhysicsWorld();

  // Temporary drop-test cube: confirms physics and rendering are wired together.
  const testGeometry = new THREE.BoxGeometry(1, 1, 1);
  const testMaterial = new THREE.MeshStandardMaterial({ color: 0xffaa00 });
  const testMesh = new THREE.Mesh(testGeometry, testMaterial);
  scene.add(testMesh);

  const testBodyDesc = RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 5, 0);
  const testBody = world.createRigidBody(testBodyDesc);
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5), testBody);

  function animate() {
    requestAnimationFrame(animate);

    world.step();

    const position = testBody.translation();
    const rotation = testBody.rotation();
    testMesh.position.set(position.x, position.y, position.z);
    testMesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);

    renderer.render(scene, camera);
  }

  animate();
}

main();
