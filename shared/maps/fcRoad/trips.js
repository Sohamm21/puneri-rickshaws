// The round trips that the traffic drives, over FC Road and the roads around it. `roads` are followed one
// after the other, and the last one leads back to the first: '+' along the road and '-' against it. A road
// with both, one after the other, is one where they turn round at its end. The lane that carries on as a
// route is named after it. FC Road is one-way, so a '-' there is somebody who goes the wrong way. `fleet`
// is how many of each kind drive there.
export const TRIPS = [
  {
    roads: [
      'fcRoad+',
      'fcRoadNorth+',
      'modernCollegeRoad+',
      'kanitkarPath-',
      'gholeRoad-',
      'vazePath-',
      'apteRoad-',
      'limayeLane-'
    ],
    fleet: { car: 14, tempo: 3, scooter: 10, delivery: 3, bikeTaxi: 2 }
  },
  {
    roads: ['fcRoad+', 'gholeRoad+', 'gholeLink+', 'apteRoad-', 'limayeLane-'],
    fleet: { car: 9, tempo: 2, scooter: 7, delivery: 2, bikeTaxi: 1 }
  },
  {
    roads: [
      'fcRoad+',
      'fcRoadNorth+',
      'modernCollegeRoad+',
      'kanitkarPath-',
      'gholeRoad-',
      'gholeLink+',
      'apteRoad-',
      'limayePath+',
      'limayePath-',
      'limayeLane-'
    ],
    fleet: { car: 4, scooter: 5, delivery: 1, bikeTaxi: 1 }
  },
  {
    roads: [
      'apteRoad+',
      'vazePath+',
      'gholeRoad-',
      'fcRoadNorth+',
      'modernCollegeRoad+',
      'kanitkarPath-',
      'gholeRoad-',
      'vazePath-',
      'apteRoad-',
      'limayePath+',
      'limayePath-'
    ],
    fleet: { car: 5, tempo: 1, scooter: 5, delivery: 1, bikeTaxi: 1 }
  },
  {
    roads: ['gholeRoad-', 'fcRoad-', 'limayeLane+', 'apteRoad+', 'gholeLink-'],
    fleet: { scooter: 2, delivery: 1 }
  }
];

// The lane of FC Road that carries on as a route, by its name in the list above and by how many metres
// along FC Road it leaves it.
export const TRIP_LANES = { limayeLane: 171.7 };
