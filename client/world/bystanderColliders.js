import RAPIER from '@dimforge/rapier3d-compat';
import { PEOPLE } from '../../shared/config.js';
import { placeBusStopPeople } from '../../shared/street/busStops.js';
import { placeStallPeople } from '../../shared/street/stallPeople.js';

// Makes the people at the stalls and bus stops as solid as something parked, so that nobody drives
// through them and nothing happens to them.
export function addBystanderColliders(world, map) {
  const add = ({ x, z, yaw }, { halfWidth, halfLength, height }) =>
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfWidth, height / 2, halfLength)
        .setTranslation(x, height / 2, z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
    );
  for (const person of [...placeStallPeople(map), ...placeBusStopPeople(map)]) {
    add(person, PEOPLE.stalls.size);
  }
}
