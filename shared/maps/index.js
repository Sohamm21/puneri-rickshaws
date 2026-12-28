import { createMap } from '../street/createMap.js';
import { FC_ROAD } from './fcRoad/index.js';

// Every map of the game by its id. docs/MAPS.md says how to add one.
export const MAPS = { [FC_ROAD.id]: FC_ROAD };
export const DEFAULT_MAP_ID = FC_ROAD.id;

// Builds the map with this id. It is the same for everyone, each time.
export function loadMap(id = DEFAULT_MAP_ID) {
  if (!Object.hasOwn(MAPS, id)) throw new Error(`There is no map called "${id}"`);
  return createMap(MAPS[id]);
}
