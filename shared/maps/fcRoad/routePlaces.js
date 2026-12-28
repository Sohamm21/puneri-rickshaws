// What stands along each road around FC Road, from one end to the other. Each part has one of the
// characters in client/world/routes/characters.js, and the last part that fits a place counts. `from`
// and `to` are metres along the road, `side` is -1 for its left and 1 for its right, and what is left
// out means all of it.
export const ROUTE_PLACES = {
  fcRoadNorth: [{ character: 'shops' }, { character: 'institution', side: -1, from: 90 }],
  modernCollegeRoad: [
    { character: 'hostels' },
    { character: 'shops', from: 0, to: 90 },
    { character: 'institution', side: 1, from: 130, to: 420 },
    { character: 'institution', side: -1, from: 480 }
  ],
  gholeRoad: [{ character: 'oldPune' }, { character: 'shops', from: 0, to: 80 }],
  apteRoad: [{ character: 'oldPune' }, { character: 'hotels', from: 260, to: 420 }],
  limayePath: [{ character: 'oldPune' }],
  vazePath: [{ character: 'homes' }],
  gholeLink: [{ character: 'homes' }],
  kanitkarPath: [{ character: 'homes' }]
};

// The famous places along these roads. `along` is where the gate or the name is, in metres along the road.
// - `gateWidth`: there is a gate in the wall with the name over it.
// - `grounds`: the ground behind the wall that stays free of other buildings, `depth` metres deep.
// - `signWidth`: the name is on the wall of the building from the map that stands there,
//   `signHeight` metres up or as high as fits.
export const ROUTE_LANDMARKS = {
  modernCollegeRoad: [
    {
      name: 'Modern College',
      marathi: 'मॉडर्न कॉलेज',
      colour: '#5a3a22',
      side: 1,
      along: 341.5,
      gateWidth: 8,
      grounds: { from: 336, to: 347, depth: 6 }
    }
  ],
  apteRoad: [
    {
      name: 'Hotel Shreyas',
      marathi: 'हॉटेल श्रेयस',
      colour: '#6a2a24',
      side: -1,
      along: 356,
      signWidth: 7,
      // Close to the road, a higher one would be out of view.
      signHeight: 4
    }
  ]
};

// Trees, parked vehicles and people along some of these roads, where they differ from others of their
// kind in ROUTE_LAYOUT and PEOPLE.routes in shared/config.js.
export const ROUTE_THINGS = {
  fcRoadNorth: { rows: { scooters: 5, cars: 0 } },
  // The college is in the middle of its road.
  modernCollegeRoad: {
    parkedWithin: [0.35, 0.75],
    rows: { scooters: 5, cars: 0 },
    people: { busyness: 'busy', isYoung: true }
  },
  gholeRoad: { rows: { scooters: 2, cars: 3 } },
  apteRoad: { rows: { scooters: 1, cars: 4 } }
};
