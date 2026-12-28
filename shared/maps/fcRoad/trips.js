// The round trips that the traffic drives, over FC Road and the roads around it. `roads` are followed one
// after the other, and the last one leads back to the first: '+' along the road and '-' against it. The two
// lanes that carry on as routes are named after them. FC Road, JM Road and Shivaji Road are one-way, so a
// '-' on FC Road is somebody who goes the wrong way. `fleet` is how many of each kind drive there.
export const TRIPS = [
  {
    roads: ['fcRoad+', 'fcRoadNorth+', 'universityRoad+', 'jmRoad+', 'garwareChowk-'],
    fleet: { bus: 5, car: 14, tempo: 4, scooter: 8, delivery: 4, bikeTaxi: 3 }
  },
  {
    roads: ['fcRoad+', 'gholeRoad+', 'jmRoad+', 'garwareChowk-'],
    fleet: { car: 5, tempo: 1, scooter: 5, delivery: 2, bikeTaxi: 1 }
  },
  {
    roads: ['fcRoad+', 'shiroleLane+', 'shiroleRoad+', 'jmRoad+', 'garwareChowk-'],
    fleet: { car: 4, scooter: 4, delivery: 1, bikeTaxi: 1 }
  },
  {
    roads: ['fcRoad+', 'limayeLane+', 'limayePath+', 'jmRoad+', 'garwareChowk-'],
    fleet: { car: 1, scooter: 2 }
  },
  {
    roads: ['fcRoad+', 'fcRoadNorth+', 'modernCollegeRoad+', 'jmRoad+', 'garwareChowk-'],
    fleet: { car: 3, tempo: 1, scooter: 3, delivery: 1, bikeTaxi: 1 }
  },
  {
    roads: ['fcRoadNorth+', 'universityRoad+', 'jmRoad+', 'modernCollegeRoad-'],
    fleet: { car: 6, tempo: 1, scooter: 5, delivery: 1, bikeTaxi: 1 }
  },
  {
    // Turns round where Pune University Road begins.
    roads: ['universityRoad+', 'jmRoad+', 'shivajiRoad-', 'universityRoad-'],
    fleet: { car: 9, tempo: 1, scooter: 5, delivery: 2, bikeTaxi: 1 }
  },
  {
    roads: ['gholeRoad-', 'fcRoadNorth+', 'modernCollegeRoad+', 'jmRoad+'],
    fleet: { car: 3, scooter: 4, delivery: 1 }
  },
  {
    roads: ['shiroleRoad-', 'apteRoad+', 'gholeLink-', 'gholeRoad+', 'jmRoad+'],
    fleet: { car: 2, scooter: 3, bikeTaxi: 1 }
  },
  {
    roads: ['shiroleRoad-', 'apteRoad+', 'gholeLink-', 'balgandharvaLane+', 'jmRoad+'],
    fleet: { car: 1, scooter: 2 }
  },
  {
    roads: [
      'fcRoad+',
      'fcRoadNorth+',
      'universityRoad+',
      'jmRoad+',
      'modernCollegeRoad-',
      'kanitkarPath-',
      'joglekarPath+',
      'jmRoad+',
      'garwareChowk-'
    ],
    fleet: { car: 1, scooter: 2, delivery: 1 }
  },
  {
    roads: [
      'fcRoad+',
      'fcRoadNorth+',
      'modernCollegeRoad+',
      'jmRoad+',
      'gholeRoad-',
      'vazePath-',
      'apteRoad-',
      'limayePath+',
      'jmRoad+',
      'garwareChowk-'
    ],
    fleet: { car: 3, scooter: 3, delivery: 1 }
  },
  {
    roads: [
      'gholeRoad-',
      'fcRoad-',
      'shiroleLane+',
      'shiroleRoad+',
      'apteRoad+',
      'gholeLink-'
    ],
    fleet: { scooter: 2, delivery: 1 }
  }
];

// The lanes of FC Road that carry on as routes, by their name in the list above and by how many metres
// along FC Road they leave it.
export const TRIP_LANES = { limayeLane: 171.7, shiroleLane: 740.7 };
