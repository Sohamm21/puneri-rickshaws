import { placeLanePati } from '../../../shared/maps/fcRoad/lanePati.js';
import { createBalgandharva } from './balgandharva.js';
import { ARCH_GATE_HALF_WIDTH, createCollegeGate } from './collegeGate.js';
import { createGoodluck } from './goodluck.js';
import { createHaldirams } from './haldirams.js';
import { createJangliMaharaj } from './jangliMaharaj.js';
import { createLanePati } from './lanePati.js';
import { createRoopali } from './roopali.js';
import { createVaishali, placeVaishaliHedges } from './vaishali.js';

// What is modelled only for FC Road, by the names in places.js and routePlaces.js in
// shared/maps/fcRoad/.
export const FC_ROAD_MODELS = {
  landmarks: {
    Vaishali: {
      create: createVaishali,
      placeHedges: placeVaishaliHedges,
      isWhole: true
    },
    'Hotel Roopali': { create: createRoopali },
    "Haldiram's": { create: createHaldirams },
    // At the corner of its own lane.
    'Cafe Goodluck': { create: createGoodluck, spot: { distance: 140.2, offset: 11.6 } }
  },
  gates: {
    'Fergusson College': { create: createCollegeGate, halfWidth: ARCH_GATE_HALF_WIDTH }
  },
  routeLandmarks: {
    'Balgandharva Rangmandir': { create: createBalgandharva },
    'Jangli Maharaj Mandir': { create: createJangliMaharaj }
  },
  createBoards: (map) => [createLanePati(placeLanePati(map))]
};
