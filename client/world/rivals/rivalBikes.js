import * as THREE from 'three';
import { pause } from '../../pause.js';
import { createRivalBike } from './rivalBike.js';

// The bikes of up to `most` other players, built one after the other so that the page never stops.
// `surroundings` are those of rivalBike.js.
export async function createRivalBikes(most, surroundings) {
  const free = [];
  for (let i = 0; i < most; i++) {
    free.push(createRivalBike(surroundings));
    await pause();
  }
  const all = [...free];
  const group = new THREE.Group().add(...all.map((bike) => bike.group));
  // Which bike each player has, by their id. It stays the same one, because it remembers its fall.
  const taken = new Map();

  // The bike of the player `id` with their number `plate`, or undefined if there are none left.
  function get(id, plate) {
    if (!taken.has(id) && free.length > 0) {
      const bike = free.pop();
      bike.setPlate(plate);
      taken.set(id, bike);
    }
    return taken.get(id);
  }

  // Takes away the bike of somebody who left.
  function release(id) {
    const bike = taken.get(id);
    if (!bike) return;
    bike.reset();
    taken.delete(id);
    free.push(bike);
  }

  function setNightfall(amount) {
    for (const bike of all) bike.setNightfall(amount);
  }

  // Everybody who has come off one of them and lies on the road, for suspension.js.
  const getPeopleOnRoad = () =>
    [...taken.values()].flatMap((bike) => bike.getPeopleOnRoad());

  return { group, get, release, getPeopleOnRoad, setNightfall };
}
