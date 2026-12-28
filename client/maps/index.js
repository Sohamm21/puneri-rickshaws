import { FC_ROAD } from '../../shared/maps/fcRoad/index.js';
import { FC_ROAD_MODELS } from './fcRoad/index.js';

const MODELS = { [FC_ROAD.id]: FC_ROAD_MODELS };
const NO_MODELS = {
  landmarks: {},
  gates: {},
  routeLandmarks: {},
  createBoards: () => []
};

// What is modelled only for one map: `landmarks` for its shops with `hasOwnBuilding`, `gates` for its
// campuses with `hasArch`, `routeLandmarks` for
// the landmarks of its routes with `hasOwnBuilding`, all by name, and `createBoards`, which returns its own painted boards.
export function getMapModels(id) {
  return { ...NO_MODELS, ...MODELS[id] };
}
