import RAPIER from '@dimforge/rapier3d-compat';
import { PHYSICS, WORLD } from '../../shared/config.js';

export async function createPhysicsWorld() {
  await RAPIER.init();

  const world = new RAPIER.World({ x: 0, y: PHYSICS.gravity, z: 0 });
  world.timestep = PHYSICS.timestep;

  const groundColliderDesc = RAPIER.ColliderDesc.cuboid(
    WORLD.groundSize / 2,
    0.1,
    WORLD.groundSize / 2
  ).setTranslation(0, -0.1, 0);
  world.createCollider(groundColliderDesc);

  return world;
}
