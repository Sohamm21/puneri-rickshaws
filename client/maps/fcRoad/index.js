import { placeLanePati } from '../../../shared/maps/fcRoad/lanePati.js';
import { ARCH_GATE_HALF_WIDTH, createCollegeGate } from './collegeGate.js';
import { createGoodluck } from './goodluck.js';
import { createHaldirams } from './haldirams.js';
import { createLanePati } from './lanePati.js';
import { createRoopali } from './roopali.js';
import { createVaishali, placeVaishaliHedges } from './vaishali.js';

// What is modelled only for FC Road, by the names in shared/maps/fcRoad/places.js. The light of a famous place falls on
// the ground from `lightFront` metres in front of its wall, and `lightPower` makes it brighter than usual.
export const FC_ROAD_MODELS = {
  landmarks: {
    Vaishali: {
      create: createVaishali,
      placeHedges: placeVaishaliHedges,
      isWhole: true,
      // Its lamps hang outside, and a hedge keeps some of their light.
      lightFront: 3.2,
      lightPower: 2
    },
    'Hotel Roopali': { create: createRoopali, lightFront: 4.5 },
    "Haldiram's": { create: createHaldirams, lightFront: 5.6 },
    // At the corner of its own lane.
    'Cafe Goodluck': { create: createGoodluck, spot: { distance: 140.2, offset: 11.6 } }
  },
  gates: {
    'Fergusson College': { create: createCollegeGate, halfWidth: ARCH_GATE_HALF_WIDTH }
  },
  createBoards: (map) => [createLanePati(placeLanePati(map))]
};
