// What stands along each road around FC Road, from one end to the other. Each part has one of the
// characters in client/world/routes/characters.js, and the last part that fits a place counts. `from`
// and `to` are metres along the road, `side` is -1 for its left and 1 for its right, and what is left
// out means all of it.
export const ROUTE_PLACES = {
  garwareChowk: [{ character: 'shops' }],
  fcRoadNorth: [
    { character: 'shops' },
    { character: 'institution', side: -1, from: 90, to: 330 }
  ],
  jmRoad: [
    { character: 'bigShops' },
    { character: 'offices', side: -1, from: 0, to: 120 },
    // Sambhaji Park
    { character: 'park', side: -1, from: 1240, to: 1510 }
  ],
  universityRoad: [
    { character: 'offices' },
    { character: 'institution', side: -1, from: 260, to: 540 },
    { character: 'institution', side: 1, from: 640, to: 800 }
  ],
  shivajiRoad: [
    { character: 'offices' },
    { character: 'institution', side: 1, from: 130, to: 290 }
  ],
  modernCollegeRoad: [
    { character: 'hostels' },
    { character: 'shops', from: 0, to: 90 },
    { character: 'institution', side: 1, from: 130, to: 420 },
    { character: 'institution', side: -1, from: 480, to: 640 },
    { character: 'shops', from: 700 }
  ],
  gholeRoad: [
    { character: 'oldPune' },
    { character: 'shops', from: 0, to: 80 },
    { character: 'shops', from: 660 }
  ],
  shiroleRoad: [
    { character: 'oldPune' },
    { character: 'shops', from: 0, to: 60 },
    { character: 'shops', from: 480 }
  ],
  apteRoad: [{ character: 'oldPune' }, { character: 'hotels', from: 260, to: 420 }],
  limayePath: [{ character: 'oldPune' }],
  vazePath: [{ character: 'homes' }],
  gholeLink: [{ character: 'homes' }],
  balgandharvaLane: [{ character: 'homes' }],
  kanitkarPath: [{ character: 'homes' }],
  joglekarPath: [{ character: 'homes' }]
};

// Trees, parked vehicles and people along some of these roads, where they differ from others of their
// kind in ROUTE_LAYOUT and PEOPLE.routes in shared/config.js.
export const ROUTE_THINGS = {
  fcRoadNorth: { rows: { scooters: 5, cars: 0 } },
  jmRoad: { treeGap: [11, 17], treeScale: [1, 1.25], rows: { scooters: 6, cars: 4 } },
  // The college is in the middle of its road.
  modernCollegeRoad: {
    parkedWithin: [0.35, 0.75],
    rows: { scooters: 5, cars: 0 },
    people: { busyness: 'busy', isYoung: true }
  },
  shivajiRoad: { people: { busyness: 'few' } },
  gholeRoad: { rows: { scooters: 2, cars: 3 } },
  shiroleRoad: { rows: { scooters: 1, cars: 3 } },
  apteRoad: { rows: { scooters: 1, cars: 4 } }
};
