import data from './routeData.json' with { type: 'json' };
import { ROUTE_LANDMARKS, ROUTE_PLACES, ROUTE_THINGS } from './routePlaces.js';

// The roads around FC Road that can be driven too, for tools/importRoutes.js and shared/street/routes.js.
// `through` are places [x, z] in metres that each one goes through, in the metres of mapData.json. The
// tool follows the streets of OpenStreetMap from one to the next. `kind` is one of ROUTES.kinds in
// shared/config.js. They start and end inside whatever they join, so that no wall is left between.
export const ROUTE_PLANS = [
  {
    id: 'garwareChowk',
    kind: 'main',
    name: null,
    through: [
      [0, 0],
      [8, 41]
    ]
  },
  {
    id: 'fcRoadNorth',
    kind: 'main',
    name: 'FC Road',
    marathi: 'एफसी रोड',
    through: [
      [-65, -940],
      [-22, -1102],
      [23, -1197],
      [96, -1341],
      [279, -1692],
      [299, -1713]
    ]
  },
  {
    id: 'jmRoad',
    kind: 'avenue',
    name: 'JM Road',
    marathi: 'जंगली महाराज रस्ता',
    through: [
      [1117, -1453],
      [1113, -1428],
      [983, -1256],
      [891, -1126],
      [758, -912],
      [612, -693],
      [270, -262],
      [47, 14],
      [9, 20]
    ]
  },
  {
    id: 'universityRoad',
    kind: 'highway',
    name: 'Pune University Road',
    marathi: 'पुणे विद्यापीठ रस्ता',
    through: [
      [299, -1713],
      [525, -1651],
      [710, -1599],
      [827, -1569],
      [905, -1544],
      [985, -1519],
      [1117, -1453]
    ]
  },
  {
    id: 'shivajiRoad',
    kind: 'avenue',
    name: 'Shivaji Road',
    marathi: 'शिवाजी रस्ता',
    through: [
      [827, -1569],
      [833, -1500],
      [844, -1426],
      [906, -1293],
      [983, -1256]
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
      [695, -1028],
      [819, -1010]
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
      [490, -817],
      [578, -775],
      [657, -743]
    ]
  },
  {
    id: 'shiroleRoad',
    kind: 'street',
    name: 'Shirole Road',
    marathi: 'शिरोळे रस्ता',
    through: [
      [-5, -722],
      [215, -681],
      [509, -567]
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
    id: 'balgandharvaLane',
    kind: 'lane',
    name: null,
    through: [
      [369, -797],
      [570, -705],
      [607, -688]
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
  },
  {
    id: 'joglekarPath',
    kind: 'lane',
    name: 'Dadasaheb Joglekar Path',
    marathi: 'दादासाहेब जोगळेकर पथ',
    through: [
      [552, -943],
      [708, -871],
      [728, -862]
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
