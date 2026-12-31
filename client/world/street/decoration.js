import * as THREE from 'three';
import { patientPause } from '../../patientPause.js';
import { enableShadows } from '../sun.js';
import { createGutkaStains } from './gutkaStains.js';
import { createLitter } from './litter.js';

// What shops sell whose customers drop cups and wrappers at the door.
const SNACKS = ['snacks', 'sweets'];

// The small things that nobody can hit, and that a slow phone can do without: litter and dried gutka. `garbage` comes
// from shared/street/garbage.js, `shops` are the ordinary ones, and `buildings` and `fronts` are as in cornerStains.js.
// Returns { group, update }, with the `update` of litter.js.
export async function createDecoration(map, { garbage, shops, buildings, fronts }) {
  const snackShops = shops.filter(({ stock }) => SNACKS.includes(stock));
  const litter = createLitter(map, garbage, snackShops);
  await patientPause();
  const group = new THREE.Group().add(
    litter.group,
    createGutkaStains(map, buildings, fronts)
  );
  enableShadows(group);
  return { group, update: litter.update };
}
