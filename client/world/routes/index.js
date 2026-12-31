import * as THREE from 'three';
import { patientPause } from '../../patientPause.js';
import { enableShadows } from '../sun.js';
import { weatherGroup } from '../weathering.js';
import { createRouteBuildings } from './buildings.js';
import { createRouteFurniture } from './furniture.js';
import { createRouteSurfaces } from './surfaces.js';

const GROUND_WEAR = { grime: 0.6, bump: 0.008 };
const WALL_WEAR = { grime: 0.5, splash: 0.55, bump: 0.006, clouds: 0.2 };

// Everything along the roads of `map.network`, which lead from the main road and back to it.
export async function createRoutesView(map) {
  const surfaces = weatherGroup(createRouteSurfaces(map), GROUND_WEAR);
  await patientPause();
  const buildings = weatherGroup(await createRouteBuildings(map), WALL_WEAR);
  enableShadows(surfaces, { cast: false });
  await patientPause();
  const furniture = createRouteFurniture(map);
  enableShadows(buildings);
  enableShadows(furniture);
  return new THREE.Group().add(surfaces, buildings, furniture);
}
