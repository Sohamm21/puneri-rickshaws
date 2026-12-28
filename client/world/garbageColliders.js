import RAPIER from '@dimforge/rapier3d-compat';
import { GARBAGE } from '../../shared/config.js';

// Garbage heaps and bins stand where a rickshaw on the footpath can run into them. `garbage` comes
// from garbage.js, and everything in it faces the road along its own z axis.
export function addGarbageColliders(world, { heaps, bins }) {
  const add = ({ x, z, yaw }, halfWidth, height, halfDepth) =>
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfWidth, height / 2, halfDepth)
        .setTranslation(x, height / 2, z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
    );
  for (const heap of heaps) {
    add(heap, GARBAGE.heapHalfLength, GARBAGE.heapHeight, GARBAGE.heapHalfWidth);
  }
  for (const bin of bins) {
    add(bin, GARBAGE.binHalfLength, GARBAGE.binHeight, GARBAGE.binHalfWidth);
  }
}
