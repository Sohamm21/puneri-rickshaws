import RAPIER from '@dimforge/rapier3d-compat';
import { ANIMALS, PEOPLE } from '../../shared/config.js';
import { placeAnimals } from '../../shared/street/animals.js';
import { placeStallPeople } from '../../shared/street/stallPeople.js';

// Makes the animals and the people at the stalls as solid as something parked, so that nobody drives
// through them and nothing happens to them.
export function addBystanderColliders(world, map) {
  const add = ({ x, z, yaw }, { halfWidth, halfLength, height }) =>
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfWidth, height / 2, halfLength)
        .setTranslation(x, height / 2, z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
    );
  const { dogs, cows } = placeAnimals(map);
  for (const dog of dogs) add(dog, ANIMALS.dog.size);
  for (const cow of cows) add(cow, ANIMALS.cow.size);
  for (const person of placeStallPeople(map)) add(person, PEOPLE.stalls.size);
}
