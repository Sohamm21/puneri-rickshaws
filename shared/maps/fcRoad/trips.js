// The trips that the traffic drives, over FC Road and the roads around it. `roads` are followed one after
// the other, and the last one leads back to the first: '+' along the road and '-' against it. A road with
// both, one after the other, is one where they turn round at its end. The lane that carries on as a route
// has a name of its own. FC Road is one-way, so a '-' there is somebody who goes the wrong way. With
// `isThrough` they come in at the far end of the first road and leave at that of the last one. `fleet` is how many of
// each kind drive there, and `eveningFleet` how many more in the evening.
export const TRIPS = [
  {
    // The only one that passes both bus stops.
    roads: ['limayeLane-', 'fcRoad+', 'shiroleLane+'],
    isThrough: true,
    fleet: { bus: 2, car: 4, tempo: 1, scooter: 4, delivery: 1 },
    eveningFleet: { car: 2 }
  },
  {
    // Out past Vaishali.
    roads: ['bhandarkarLane-', 'fcRoad+', 'paranjapeLane+'],
    isThrough: true,
    fleet: { car: 3, tempo: 1, scooter: 4, delivery: 1, bikeTaxi: 1 },
    eveningFleet: { car: 2, scooter: 1 }
  },
  {
    roads: ['kelkarLane-', 'fcRoad+', 'shiroleLane+'],
    isThrough: true,
    fleet: { car: 3, tempo: 1, scooter: 3, delivery: 1, bikeTaxi: 1 },
    eveningFleet: { car: 2, scooter: 1 }
  },
  {
    // Past the Ranade Institute.
    roads: [
      'fcRoad+',
      'agarkarLane+',
      'agarkarRoad+',
      'laneThree+',
      'westsideLane-',
      'westsideEntry-'
    ],
    fleet: { car: 4, tempo: 1, scooter: 7, delivery: 2, bikeTaxi: 1 },
    eveningFleet: { car: 2, scooter: 1 }
  }
];

// The lanes of FC Road that carry on as a route, by their names in the list above, and where along FC Road
// they leave it.
export const TRIP_LANES = {
  limayeLane: { side: 'east', distance: 171.7 },
  bhandarkarLane: { side: 'west', distance: 171.7 },
  shiroleLane: { side: 'east', distance: 740.7 },
  kelkarLane: { side: 'east', distance: 433.1 },
  paranjapeLane: { side: 'east', distance: 524.6 },
  agarkarLane: { side: 'west', distance: 369.3 },
  westsideEntry: { side: 'west', distance: 256.8 }
};
