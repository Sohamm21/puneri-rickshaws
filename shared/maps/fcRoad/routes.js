import data from './routeData.json' with { type: 'json' };
import { ROUTE_PLACES, ROUTE_THINGS } from './routePlaces.js';

// The roads around FC Road that can be driven too, for tools/importRoutes.js and shared/street/routes.js.
// `through` are places [x, z] in metres that each one goes through, in the metres of mapData.json. The
// tool follows the streets of OpenStreetMap from one to the next. `kind` is one of ROUTES.kinds in
// shared/config.js. They start and end inside whatever they join, so that no wall is left between. One with
// an `overrun` goes on for so many metres beyond its last junctions, up to the barricades. `startsAt` is
// the exact place where one begins that carries on a lane which had to move over for a building.
export const ROUTE_PLANS = [
  {
    id: 'agarkarRoad',
    kind: 'lane',
    name: 'Agarkar Road',
    marathi: 'आगरकर रस्ता',
    through: [
      [-125, -370],
      [-186, -384]
    ]
  },
  {
    id: 'laneThree',
    kind: 'lane',
    overrun: 16,
    name: 'Lane No. 3',
    marathi: 'गल्ली क्र. ३',
    through: [
      [-186, -384],
      [-208, -282]
    ]
  },
  {
    id: 'westsideLane',
    startsAt: [-112.6, -265.8],
    kind: 'lane',
    name: null,
    through: [
      [-113, -264],
      [-208, -282]
    ]
  }
];

// Each road with the `path` that was imported for it, and what stands along it.
export const ROUTES = ROUTE_PLANS.map((plan) => ({
  ...plan,
  path: data.paths[plan.id],
  places: ROUTE_PLACES[plan.id],
  things: ROUTE_THINGS[plan.id]
}));
export const ROUTE_BUILDINGS = data.buildings;
