// What stands along each road around FC Road, from one end to the other. Each part has one of the
// characters in client/world/routes/characters.js, and the last part that fits a place counts. `from`
// and `to` are metres along the road, `side` is -1 for its left and 1 for its right, and what is left
// out means all of it.
export const ROUTE_PLACES = {
  agarkarRoad: [{ character: 'shops' }],
  laneThree: [{ character: 'homes' }],
  westsideLane: [{ character: 'homes' }]
};

// Trees, parked vehicles and people along some of these roads, where they differ from others of their
// kind in ROUTE_LAYOUT and PEOPLE.routes in shared/config.js.
export const ROUTE_THINGS = {
  agarkarRoad: { people: { busyness: 'busy', isYoung: true } },
  laneThree: { people: { busyness: 'medium' } },
  westsideLane: { people: { busyness: 'medium' } }
};
