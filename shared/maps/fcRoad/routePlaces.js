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

// The famous places along these roads. `along` is where the gate or the name is, in metres along the road.
// - `gateWidth`: there is a gate in the wall with the name over it, or beside it at the `boardSide`, which
//   is -1 for its left and 1 for its right as seen from the road.
// - `grounds`: the ground behind the wall that stays free of other buildings, `depth` metres deep.
// - `hasOwnBuilding`: it is modelled in client/maps/fcRoad/, with its origin in the middle of the gate.
// - `signWidth`: the name is on the wall of the building from the map that stands there,
//   `signHeight` metres up or as high as fits.
export const ROUTE_LANDMARKS = {
  jmRoad: [
    {
      name: 'Jangli Maharaj Mandir',
      marathi: 'जंगली महाराज मंदिर',
      colour: '#8c2f22',
      side: 1,
      along: 409,
      gateWidth: 7,
      boardSide: 1,
      grounds: { from: 394, to: 424, depth: 46 },
      hasOwnBuilding: true
    },
    {
      name: 'Balgandharva Rangmandir',
      marathi: 'बालगंधर्व रंगमंदिर',
      colour: '#5b2318',
      side: -1,
      along: 868,
      gateWidth: 12,
      boardSide: -1,
      grounds: { from: 846, to: 908, depth: 104 },
      hasOwnBuilding: true
    },
    {
      name: 'Sambhaji Park',
      marathi: 'संभाजी उद्यान',
      colour: '#24502f',
      side: -1,
      along: 1375,
      gateWidth: 7,
      grounds: { from: 1369, to: 1381, depth: 16 }
    }
  ],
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
  universityRoad: [
    {
      name: 'The Pride Hotel',
      marathi: 'द प्राईड हॉटेल',
      colour: '#2b2f3a',
      side: -1,
      along: 259.5,
      signWidth: 9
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
