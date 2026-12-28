import data from './routeData.json' with { type: 'json' };
import { ROUTE_LANDMARKS, ROUTE_PLACES, ROUTE_THINGS } from './routePlaces.js';

// The roads around FC Road that can be driven too, for tools/importRoutes.js and shared/street/routes.js.
// `through` are places [x, z] in metres that each one goes through, in the metres of mapData.json. The
// tool follows the streets of OpenStreetMap from one to the next. `kind` is one of ROUTES.kinds in
// shared/config.js. They start and end inside whatever they join, so that no wall is left between.
export const ROUTE_PLANS = [
  {
    id: 'fcRoadNorth',
    kind: 'main',
    name: 'FC Road',
    marathi: 'एफसी रोड',
    through: [
      [-65, -940],
      [-22, -1102],
      [23, -1197]
    ]
  },
  {
    id: 'modernCollegeRoad',
    kind: 'street',
    name: 'Modern College Road',
    marathi: 'मॉडर्न कॉलेज रस्ता',
    through: [
      [23, -1197],
      [92, -1178],
      [383, -1136],
      [613, -1069]
    ]
  },
  {
    id: 'gholeRoad',
    kind: 'street',
    name: 'Ghole Road',
    marathi: 'घोले रस्ता',
    through: [
      [-62, -953],
      [57, -932],
      [151, -913],
      [202, -902],
      [414, -848],
      [490, -817]
    ]
  },
  {
    id: 'limayePath',
    kind: 'street',
    name: 'Narubhau Limaye Path',
    marathi: 'नारुभाऊ लिमये पथ',
    through: [
      [52, -147],
      [113, -135],
      [124, -88]
    ]
  },
  {
    id: 'apteRoad',
    kind: 'street',
    name: 'Apte Road',
    marathi: 'आपटे रस्ता',
    through: [
      [52, -147],
      [166, -440],
      [275, -791]
    ]
  },
  {
    id: 'vazePath',
    kind: 'lane',
    name: 'R. S. Vaze Path',
    marathi: 'रा. शं. वझे पथ',
    through: [
      [275, -791],
      [208, -839],
      [202, -902]
    ]
  },
  {
    id: 'gholeLink',
    kind: 'lane',
    name: null,
    through: [
      [414, -848],
      [369, -797],
      [275, -791]
    ]
  },
  {
    id: 'kanitkarPath',
    kind: 'lane',
    name: 'Shankarrao Kanitkar Path',
    marathi: 'शंकरराव कानिटकर पथ',
    through: [
      [490, -817],
      [582, -1005],
      [613, -1069]
    ]
  }
];

// Each road with the `path` that was imported for it, and what stands along it.
export const ROUTES = ROUTE_PLANS.map((plan) => ({
  ...plan,
  path: data.paths[plan.id],
  places: ROUTE_PLACES[plan.id],
  things: ROUTE_THINGS[plan.id],
  landmarks: ROUTE_LANDMARKS[plan.id]
}));
export const ROUTE_BUILDINGS = data.buildings;
