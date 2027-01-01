export const PHYSICS = {
  gravity: -9.81,
  timestep: 1 / 60,
  maxFrameTime: 0.1
};

// Private rooms that friends join with a code. Times are in seconds.
export const ROOM = {
  minPlayers: 2,
  maxPlayers: 6,
  codeLength: 4,
  maxNameLength: 14,
  // How often the server looks for a free code before it gives up.
  codeTries: 50,
  // How long a seat is kept for somebody whose connection dropped, except in a match that others still drive in: there
  // it is kept until the end. Phones drop a page while its link is being sent to friends.
  reconnectTime: 120,
  // How long the loading screen waits for somebody who dropped out, and how long after that their vehicle stays on the
  // street, where it is in the way of everybody, and passengers still count on them.
  awayLoadTime: 20,
  awayTime: 5,
  // The longest pause between two tries to get back into the room, and how long one try may take.
  reconnectPause: 2,
  reconnectTryTime: 8,
  // Free hosting sleeps and needs about a minute to wake up. How long to wait for that, how long one
  // try may take, the pause between two, and when to tell the player about it.
  wakeTime: 90,
  wakeTryTime: 30,
  wakePause: 2,
  wakeNoticeTime: 3,
  // How long opening or joining may take once the server is awake.
  enterTime: 15,
  // How long the others wait at most for somebody whose street is still loading.
  loadTime: 60,
  // How long the loading screen shows the teams at least, so that everybody can read them.
  teamsTime: 4,
  serverPort: 2567,
  // More than this and somebody is cut off. It has to be far above what a page sends, because after
  // a bad moment on a phone everything from the last seconds arrives at once.
  mostMessagesPerSecond: 150
};

// How the line between a page and the server is watched. Seconds.
export const LINE = {
  // How often the page looks at it, and how often it asks the server for an answer.
  checkPause: 0.5,
  askPause: 2,
  // It is slow when nothing has come for `silence`, or when answers take longer than `answer`, and fine again after
  // `calm` without either.
  slow: { silence: 3, answer: 0.7, calm: 3 },
  // No news is shown for a shorter time than this.
  leastNotice: 1.5,
  // Without an answer for so long the page keeps its moves to itself, or they would all arrive at once later.
  holdMovesAfter: 1.5,
  // After this much silence the page gives the line up and tries a new one. Browsers can take minutes to notice.
  deadAfter: 10,
  // The server asks each page this often, and gives up when so many answers are missing. That is about as long.
  serverPing: { pause: 3, mostMissing: 3 }
};

// The sounds of the chat menu, in seconds: the least time between two of the same player, and how long a note says
// who it was.
export const CHAT = { pause: 5, noteTime: 5 };

// The match that most money wins. Seconds and metres.
export const MATCH = {
  length: 300,
  // The last part of it, when every fare counts `rushDemand` times.
  rushLength: 60,
  rushDemand: 1.5,
  // A rickshaw that stays within `within` metres for this long has stopped.
  stopped: { within: 0.4, time: 0.4 },
  // How often everybody hears how much time is left, even if nothing else happens.
  clockPause: 5,
  // Seconds before the end at which everybody is warned, and from which every second is counted.
  countdown: { warningAt: 30, countFrom: 10, lastTicks: 3 }
};

// The teams of Bike vs Auto Mafia. Autos count rupees and bikes finished trips.
export const TEAMS = {
  // What each member adds to the target of the team.
  perMember: { auto: 500, bike: 5 },
  // Everybody hears that a team is about to win when no more than this is missing: one ordinary fare, or one trip.
  closeLeft: { auto: 90, bike: 1 }
};

// The random target of somebody who practises alone. A simple driver, who asks for the right fare and gets no tips,
// brings an auto about 500 rupees or 5 trips in 5 minutes, and a bike 600 or 6. Players beat that easily, so these ask
// for about 30% more: short ways, higher prices and happy passengers.
export const GOAL = {
  minutes: [3, 4, 5],
  perMinute: { money: { auto: 125, bike: 150 }, trips: { auto: 1.3, bike: 1.55 } },
  // The target is this many times what the numbers above come to.
  difficulty: { from: 0.9, to: 1.1 },
  // Targets are multiples of these.
  steps: { money: 10, trips: 1 },
  // Seconds until the first passenger can have paid. Nobody is behind before that.
  firstTrip: 45,
  // The driver hears that he is nearly there when no more than this is missing.
  closeLeft: { money: 90, trips: 1 }
};

// What a trip costs, in rupees. The street is short, so a kilometre of the game has fewer metres.
export const FARES = {
  base: 30,
  perKilometre: 20,
  metresPerKilometre: 110,
  // What a driver can ask for, as a share of the right fare.
  quotes: [1, 1.25, 1.5, 2],
  quoteTime: 5,
  // After this many refusals the passenger walks off.
  mostRefusals: 2
};

// Who takes a rickshaw, and how likely they pay each of FARES.quotes.
export const PASSENGER_KINDS = {
  kaku: { accepts: [0.95, 0.4, 0.1, 0] },
  office: { accepts: [0.95, 0.9, 0.75, 0.45] },
  tourist: { accepts: [0.95, 0.9, 0.85, 0.65] }
};

// Where passengers wait and what they put up with. Seconds and metres.
// Several drivers beside one passenger, in the mode for the most money: they take turns going lower.
export const BARGAIN = {
  // What is left of the lowest price with each move, and the lowest one of all as a share of the right fare.
  moves: { lower: 0.85, drop: 0.7 },
  floor: 0.6,
  // Seconds to say something. Whoever is silent gives up.
  turnTime: 3,
  // A passenger who has just heard a price waits this long for another free driver within `comingReach` metres.
  waitTime: 2,
  comingReach: 30
};

// A match for the most money between two players, who would hardly meet otherwise.
export const DUEL = {
  // Only so many passengers wait at a time, so that both want the same one. Somebody who has lost them gets another.
  waiting: 1,
  // Instead of PASSENGERS.trip, in metres.
  trip: { shortest: 130, longest: 260 },
  // A new passenger waits where the way of one is at most `fairGap` metres longer than that of the other. If there is
  // no such place it is one of the `fewest` fairest.
  fairGap: 30,
  fewest: 3
};

export const PASSENGERS = {
  // More of them than there are players.
  extraWaiting: 2,
  // The next one comes this long after somebody was picked up or walked off.
  returnDelay: 2,
  // Pages hear about so many of those who left on foot last.
  walkedOffKept: 6,
  // Each one waits between `shortest` and `longest` seconds and then gives up, if nobody has come. The clock stands still
  // while a free driver is within `comingReach` metres. Their signs blink for the last `warning` seconds,
  // once `every` so many, and can be seen for `shownShare` of that.
  patience: {
    shortest: 45,
    longest: 75,
    comingReach: 30,
    warning: 10,
    blink: { every: 0.7, shownShare: 0.6 }
  },
  // How near a rickshaw has to stop, and how far it has to go before the talking is over.
  pickupReach: 5,
  leaveReach: 7,
  dropReach: 7,
  // The vehicle that is drawn may be this much farther on.
  dropSlack: 1.5,
  // A page can say that its driver ran over somebody who waits this near, because the server knows him a little later.
  runOverReach: 18,
  // How far they step aside at most for somebody who drives slowly into them.
  stepAside: 0.7,
  // Between two who wait, and between a new one and all rickshaws.
  spacing: 24,
  rickshawRoom: 35,
  // The first ones, one for each player, wait anywhere on a stretch of `firstStretch` metres. That of the first one
  // begins `firstFrom` metres from the start, and that of each other one `firstGap` farther on.
  firstFrom: 50,
  firstGap: 40,
  firstStretch: 150,
  trip: { shortest: 250, longest: 420 },
  // Share of the trips that go to a place with a name, if there is one.
  namedShare: 0.6,
  // Share of those who wait beside one of the smaller roads instead of the main road.
  sideRoadShare: 0.35,
  // They call out to a free auto within `reach`, until it is near enough to talk. The same one calls again after
  // `repeat` seconds, and two never closer together than `betweenTwo`.
  calls: {
    reach: 32,
    talkingReach: 7,
    repeat: 7,
    betweenTwo: 2.5,
    halfVolumeDistance: 14
  },

  // Somebody who fell off a bike walks to the footpath, metres and metres a second. They go round
  // parked vehicles, looking for a gap of `enoughRoom` within `search` metres, up to `beforeParked`
  // from the kerb, unless they are `footpathFrom` behind it already. On a smaller road they walk `lane`
  // behind the kerb. Then they walk `along` the footpath, and fade within `fading` more,
  // or as soon as they are `goneDistance` from the player.
  walkAway: {
    speed: 1.35,
    turnRate: 4,
    closeEnough: 0.35,
    search: 12,
    enoughRoom: 0.35,
    parkedReach: { scooter: 0.4, car: 2.2 },
    // They go round a vehicle slower than `standing`, and stop if a faster one is less than `lookAhead` in front of them.
    // One that touches them moves them aside this fast.
    vehicles: { standing: 1.5, lookAhead: 1.3, asideSpeed: 4 },
    beforeParked: 1.7,
    footpathFrom: 1.2,
    lane: 0.7,
    along: 7,
    fading: 5,
    goneDistance: 70,
    // Somebody who gives up waiting goes this far along the footpath, but no nearer than `endRoom` to its end. Beside a
    // hedge they first follow it to a gap, which they look for in steps of `gapStep`.
    fromKerb: { along: 30, endRoom: 2, gapStep: 0.5 }
  },

  // Getting on and off, in seconds, metres and metres a second. The way to the vehicle takes `least` to
  // `most`, unless that would be faster than `fastest`.
  boarding: {
    walk: { speed: 2.4, fastest: 3.8, least: 0.4, most: 1 },
    climbTime: 0.95,
    leaveTime: 1.35,
    // A bike is open on all sides and nobody has to duck, so everything takes a little more than half as long:
    // they jog the last steps and swing a leg over.
    quick: {
      walk: { speed: 3.4, fastest: 3.9, least: 0.25, most: 0.8 },
      climbTime: 0.58,
      leaveTime: 0.72,
      blendShare: 0.36
    },
    // Back to the bike after a fall: nobody runs who has just been lying on the road.
    walkAfterFall: { speed: 1.9, fastest: 2.4, least: 0.3, most: 4 },
    // They turn to the vehicle for the last part of the way.
    turnShare: 0.8,
    turnRate: 11,
    // Round a corner of the vehicle, for somebody who comes from its other side.
    corner: { side: 1.05, back: 1.75 },
    // Once the vehicle is faster than this, everything goes `hurriedRate` times as fast.
    movingFrom: 0.6,
    hurriedRate: 2.6,
    hurryRate: 12,
    cancelledRate: 1.25,
    // Nobody gets off a faster vehicle, however long it goes on. If something pushes it on when their feet are on the
    // road already, they run out their speed by `slowing`.
    offBelow: 0.6,
    slowing: 14,
    // How high they pick up their feet when it drives off with them.
    hopHeight: 0.2,
    // The waving hand comes down in this time, and the last step goes over into this share of the climb.
    lowerTime: 0.35,
    blendShare: 0.17,
    // Feet as those of BIKE.fall.remount.
    steps: { apart: 0.095, threshold: 0.14, time: 0.17 },
    // Farther than this from the vehicle, they are on the seat at once.
    tooFar: 9
  },

  // Free places at the kerb, `offset` from the middle of the road, or down on the road beside a
  // hedge. The rest is the room that they keep from other things along the road.
  spots: {
    offset: 6.75,
    besideHedge: 6.1,
    step: 2.5,
    endRoom: 16,
    openingRoom: 1.5,
    crossingRoom: 5,
    signalRoom: 6,
    // Scooters leave more of the kerb free than cars, which climb it.
    rooms: {
      parkedCars: 2.3,
      parkedScooters: 0.5,
      trees: 1.3,
      lamps: 0.9,
      stalls: 1.7,
      paanStalls: 2.2,
      cornerPosts: 0.9
    },
    hedgeRoom: 1.5,
    // Beside the smaller roads: metres from the kerb, to a junction, and to the middle of other things.
    fromKerb: 0.35,
    junctionRoom: 4,
    routeRooms: { trees: 1.3, lamps: 0.9, parkedScooters: 1.6, parkedCars: 3 },
    // How near a known place or a lane has to be to give a spot its name.
    nameReach: 16
  },

  // With no more than this share of the trip left, somebody who falls off a bike with its rider climbs back on.
  nearlyThere: 0.2,

  // From 100 for happy to 0, when they get off without paying. Everything that goes wrong on a trip adds up.
  mood: {
    // What the shallowest and the deepest pothole cost, and how deep those are in metres.
    pothole: { cost: [12, 30], depth: [0.07, 0.147] },
    // The lightest and the hardest crash with a vehicle.
    crash: [12, 35],
    // The black smoke of a bike, which only autos drive into.
    smoke: 30,
    // Gutka that an auto driver spat at a bike.
    gutka: 30,
    // How fast a trip should go, in metres a second, the time for getting going, and what each
    // second after that costs.
    tripSpeed: 8,
    spareTime: 8,
    delay: 1.5,
    // After so many seconds in which nothing went wrong it rises by `rate` a second, while the vehicle moves and is
    // not late.
    calm: { after: 4, rate: 1.5 }
  },
  // Rupees on top of the fare from somebody who gets off with a mood above this.
  tip: { above: 85, amount: 20 },
  potholes: {
    // How hard a wheel has to hit one, where 1 is a deep one at top speed.
    leastHardness: 0.6,
    // Wheels of one rickshaw hit the same hole within this time.
    sameHitTime: 2,
    // How far apart the places of the page and the server may be.
    slack: 6,
    mostInLimitTime: 8,
    limitTime: 4
  }
};

// Horns beside a taken seat. A rival's horn within `reach` metres costs the passenger mood each time, and the driver's own
// one from the one after `free` within `window` seconds on. They mind one every `pause` seconds at most, and the drivers
// hear of it every `tellPause`.
export const HONKING = {
  reach: 8,
  free: 3,
  window: 6,
  pause: 1,
  cost: { own: 5, rival: 6 },
  tellPause: 4
};

// The awards after a match in a room, and how often somebody has to have done it at least. See shared/match/awards.js.
export const AWARDS = {
  ranOver: 1,
  potholes: 4,
  crashes: 3,
  honks: 20,
  lost: 2,
  refused: 3,
  tips: 2,
  spitHits: 2,
  smokeHits: 2,
  falls: 2
};

// Whoever is the first to win so many matches in a room gets the title, and drives with this on their number plate.
export const SERIES = { wins: 2, plate: 'RAJA' };

// Where each player begins, in metres: rows of rickshaws, the first one at the start of the map.
export const START_GRID = {
  rowGap: 4.5,
  mostRows: 8,
  offsets: [0, -2.4, 2.4],
  // Room to anything parked, and to the middle of a crossing.
  parkedRoom: 0.5,
  crossingRoom: 5
};

// What players tell the server about their driving, and how it checks that. Seconds and metres.
export const MOVES = {
  perSecond: 20,
  // How much further than at top speed somebody may get, for knocks and uneven clocks.
  speedSlack: 1.3,
  // How much driving can arrive at once after a bad moment on the line.
  lagTime: 5,
  // How far past the walls of the street a position may be.
  streetMargin: 1.5,
  // The least time between two horns, and between two orders to go back to the last good place.
  hornPause: 0.5,
  putBackPause: 1
};

// The street of a room, with its traffic and the people who cross, which the server runs for
// everybody.
export const STREET_SHARING = {
  // How often the pages hear where everybody is. Each time costs a player about 480 bytes.
  perSecond: 12,
  // Seconds for which a page believes its own accident when the server says nothing about it.
  confirmTime: 1.5
};

// The people who cross the road in a room. Seconds and metres.
export const CROSSER_SHARING = {
  // They move once in this many steps of the traffic.
  stepsBetween: 2,
  knockdown: {
    // How far apart the places of the page and the server may be.
    playerSlack: 6,
    crosserSlack: 3,
    touchSlack: 0.3,
    // More than this in that time are not believed.
    mostInLimitTime: 6,
    limitTime: 3
  },
  // How a page walks them between two messages.
  follow: {
    // The share of what is missing that they make up for per second, and how fast at most.
    rate: 4,
    fastestCorrection: 0.7,
    // Somebody who stands this near to their place does not shuffle any closer.
    closeEnough: 0.12,
    // Further off than this, they are put in their place at once.
    jump: 3
  }
};

// The traffic of a room. Seconds and metres.
export const TRAFFIC_SHARING = {
  // The most that the server makes up for after it was busy.
  mostCatchUp: 0.25,
  crash: {
    // How far apart the places of the page and the server may be.
    slack: 6,
    fastestVehicle: 20,
    // More accidents than this in that time are not believed.
    mostInLimitTime: 6,
    limitTime: 3
  },
  // What the server guesses about a two-wheeler and its rider lying on the road.
  fallen: { toppleTime: 0.45, scooterHalfWidth: 0.5, spareTime: 2 },
  // How a page moves the vehicles between two messages. The rates are per second.
  follow: {
    // How long they drive on when nothing newer arrives, before they stand still.
    rollOnTime: 0.6,
    // After a longer silence the clocks are compared afresh.
    longSilence: 1,
    // How much of the difference between the clocks goes away in each step.
    clockShare: 0.03,
    rate: 5,
    turnRate: 12,
    speedRate: 20,
    // Metres a second that a correction adds at most. Slower than what counts as an accident.
    fastestCorrection: 2.5,
    acrossShare: 0.3,
    // Slower than this counts as standing.
    standing: 0.07,
    // Whoever stands this far ahead of their place stays there, or else backs up this fast.
    leftAhead: 0.4,
    backingSpeed: 1,
    // Further off than this, they are put in their place at once.
    jump: 8
  }
};

// How the other players are shown. Seconds and metres.
export const RIVALS = {
  // They are drawn this long ago, so that there is nearly always a newer position to move towards.
  showDelay: 0.13,
  // How long they roll on when nothing newer arrives, before they stand still.
  rollOnTime: 0.12,
  // After a longer silence, or a longer way between two positions, they jump instead of sliding.
  longSilence: 1,
  longestSlide: 5,
  // Closer than `from` they are moved ahead of that delay, and fully from `full` metres on. `lineDelay` is about how long
  // news of them is on the way, and they are shifted by `shiftSpeed` metres a second at most. After a crash with the player
  // it takes up to `newsTime` until the page hears what it did to them.
  // `velocityRate` is how quickly their velocity follows what their positions say.
  lead: {
    from: 30,
    full: 14,
    lineDelay: 0.06,
    shiftSpeed: 5,
    newsTime: 0.3,
    velocityRate: 20
  },
  viewDistance: 300,
  // Further away than this a bike is a simple one, as in the traffic.
  bikeDetail: 40,
  // Pixels on the screen, with the pointer, and metres.
  name: { height: 31, fadeFrom: 80, fadeTo: 110 },
  horn: { halfVolumeDistance: 14, reach: 120 },
  bang: { halfVolumeDistance: 16, reach: 150 },
  spit: { halfVolumeDistance: 6, reach: 30 },
  flash: { halfVolumeDistance: 5, reach: 25 },
  // The clatter of a scooter that one of them has knocked over.
  crash: { halfVolumeDistance: 10, reach: 45 }
};

export const WORLD = {
  groundSize: 3900
};

// The cross-section of every main road, in metres. OpenStreetMap has no widths for FC Road, so these
// are estimates. How long a road is and where one begins belong to its map, in shared/maps.
export const STREET = {
  // The outer strip of the road, past the white edge line, is taken up by parking.
  roadHalfWidth: 6.4,
  drivingHalfWidth: 4.4,
  footpathWidth: 2.8,
  footpathHeight: 0.1,
  boundaryOffset: 9.2,
  // Scenery carries on this far past each end, so the road does not stop at nothing.
  overrun: 90,
  // At a dead end there is only this much more of it, up to a hoarding.
  deadEnd: 3,
  // The tar stands above the parking strips, slopes down to them past its edge, and is highest
  // in the middle.
  tar: { edgeHeight: 0.08, middleHeight: 0.14, edgeOffset: 4.5, shoulderWidth: 0.3 },
  // Side lanes have a narrow footpath along both walls.
  laneFootpathWidth: 0.65,
  // The rounded corners where a lane leaves the road. The radius is the widest one that fits, and
  // `wallRoom` is the footpath that is left in front of the corner of a wall.
  corner: {
    mostRadius: 4.5,
    leastRadius: 0.75,
    wallRoom: 0.4,
    // How far the painted kerb carries on into the lane.
    paintedKerb: 5,
    // Over how many metres the edge of the tar flattens out, so that nobody bumps off it.
    rampLength: 3
  }
};

// The roads around the main road, by how big they are. Metres from the middle to the kerb and to the
// walls behind the footpath.
export const ROUTES = {
  // Room around a stretch of road before anybody measures exactly how far away it is.
  boxRoom: 6,
  // Over how many metres the raised tar of the main road runs down to where a route carries on.
  endRamp: 10,
  kinds: {
    highway: { kerbHalfWidth: 10, halfWidth: 12.6 },
    avenue: { kerbHalfWidth: 7.6, halfWidth: 10.4 },
    // As wide as the main road, which it carries on.
    main: { kerbHalfWidth: 6.4, halfWidth: 9.2 },
    street: { kerbHalfWidth: 4.6, halfWidth: 6.4 },
    lane: { kerbHalfWidth: 3.6, halfWidth: 4.8 }
  }
};

// What stands beside the roads around the main road, in metres. Pairs are the least and the most. `routes`
// says by its id where one of them differs from the others of its kind.
export const ROUTE_LAYOUT = {
  seed: 1857,
  // Kept free along the kerb on both sides of every junction.
  junctionRoom: 12,
  lampGap: [30, 34],
  lampFromKerb: 0.55,
  parking: {
    // How far a row reaches from the kerb, and what must be left to drive past.
    depth: 2.4,
    freeWidth: 5,
    rowGap: 3,
    scooters: { rowLength: 11, fromKerb: 0.95 },
    cars: { rowLength: 17, fromKerb: 0.95 }
  },
  // `parkedWithin` is the part of the road, as shares of its length, that has rows of vehicles.
  kinds: {
    highway: {
      treeGap: [45, 75],
      treeScale: [0.85, 1.05],
      treeFromKerb: 0.9,
      lampsOnBothSides: true,
      parkedWithin: [0, 1],
      rows: { scooters: 0, cars: 0 }
    },
    avenue: {
      treeGap: [40, 65],
      treeScale: [0.85, 1.05],
      treeFromKerb: 0.9,
      lampsOnBothSides: true,
      parkedWithin: [0, 1],
      rows: { scooters: 0, cars: 0 }
    },
    main: {
      treeGap: [11, 16],
      treeScale: [1, 1.25],
      treeFromKerb: 0.9,
      lampsOnBothSides: true,
      parkedWithin: [0, 1],
      rows: { scooters: 0, cars: 0 }
    },
    street: {
      treeGap: [12, 18],
      treeScale: [0.95, 1.2],
      treeFromKerb: 0.8,
      lampsOnBothSides: false,
      parkedWithin: [0, 1],
      rows: { scooters: 1, cars: 0 }
    },
    lane: {
      treeGap: [22, 38],
      treeScale: [0.85, 0.95],
      treeFromKerb: 0.7,
      lampsOnBothSides: false,
      parkedWithin: [0, 1],
      rows: { scooters: 0, cars: 0 }
    }
  }
};

// Holes in the road, in metres. Pairs are the least and the most.
export const POTHOLES = {
  seed: 2026,
  gap: [36, 52],
  mostTogether: 2,
  maxOffset: 3.1,
  halfWidth: [0.6, 1.3],
  halfLength: [0.45, 1],
  depth: [0.06, 0.15],
  // The tar breaks off steeply, within `lipLength` metres. Below it the sides slope down to the
  // floor, over this share of the smaller half of the hole.
  lipLength: 0.03,
  wallShare: 0.3,
  // How much higher the floor is at its shallow side, as a share of the depth.
  floorRise: 0.25,
  // Wide holes that are not deep only miss the top layer of tar, and other wide ones have grown
  // together. `patchedShare` of the rest are repairs that broke open again. `layerShare` is how
  // much of the depth is tar.
  kinds: {
    shallow: { mostDepth: 0.09, leastHalfWidth: 0.85, layerShare: 0.7 },
    joined: { leastHalfWidth: 1 },
    patchedShare: 0.35,
    layerShare: 0.35
  },
  // No part of a pothole is further than this from its middle.
  furthestReach: 1.4,
  crossingGap: 5,
  spawnGap: 9,
  // From the foot of a speed breaker to the middle of a pothole.
  breakerGap: 5
};

// What passengers shout. `pause` is how many seconds it stays quiet after one, `breakerHardness` how hard a speed
// breaker has to be hit, as in suspension.js, and `repeat` how long they put up with the next potholes and speed
// breakers, or horns, without a word.
export const VOICES = {
  pause: 0.8,
  breakerHardness: 0.3,
  repeat: { bump: 12, horn: 8 }
};

// Metres. A bump is as long as `bumpLength` and `height` high in its middle, and rumble strips are
// several of them, `spacing` apart.
export const SPEED_BREAKERS = {
  kinds: {
    wide: { height: 0.1, bumpLength: 3, bumps: 1, spacing: 0 },
    narrow: { height: 0.07, bumpLength: 0.85, bumps: 1, spacing: 0 },
    // Higher than real strips, which could be heard but not seen in the game.
    rumble: { height: 0.027, bumpLength: 0.3, bumps: 5, spacing: 0.8 }
  },
  // From the middle of the main road to the ends beside the kerb, and how much of that they slope down.
  halfWidth: 6.1,
  taper: 0.9,
  // Room between the ends and the walls of a side lane.
  laneEdgeRoom: 0.75,
  // Nobody parks closer to one than this.
  parkingRoom: 1
};

// Metres and seconds. The walking lanes lie behind the bollards, out of a rickshaw's reach.
export const PEOPLE = {
  spacing: 10.5,
  // Of those on the smaller roads. On the main road they stand in groups.
  standingShare: 0.3,
  phoneShare: 0.25,
  minWalkSpeed: 0.9,
  maxWalkSpeed: 1.5,
  turnRate: 2.5,
  // Metres kept behind the person in front, and to the side so that arms do not touch.
  personalSpace: 1.1,
  bodyWidth: 0.6,
  // Room on the other side that somebody needs before turning round: from people coming up
  // behind them there, and from those already ahead.
  turnRoom: { behind: 2.6, ahead: 1.1 },
  northLane: 9.5,
  southLane: 10.3,
  // Up to where faces and folds are drawn, and up to where people have their own clothes and bags.
  detailDistance: 10,
  simpleDistance: 24,
  viewDistance: 90,
  // Metres per second squared for someone strolling along the footpath.
  acceleration: 2,
  // Metres of one full stride (two steps), and the speeds at which people walk and run.
  stride: {
    shortest: 0.75,
    longerPerSpeed: 0.48,
    longestWalk: 1.5,
    fullFrom: 0.9,
    runFrom: 1.8,
    runUntil: 2.6
  },

  crossing: {
    minPerZebra: 2,
    extraPerZebra: 3,
    jaywalkerSpacing: 45,
    waitOffset: 7.3,
    minWait: 3,
    maxWait: 11,
    minSpeed: 1.1,
    maxSpeed: 1.7,
    hurrySpeed: 2.9,
    acceleration: 8,
    turnRate: 9,
    // Seconds for which they stick to a decision to go, stop or run.
    commitTime: 0.6,

    // How many seconds ahead they look before stepping out, and while on the road.
    carefulNotice: 4,
    boldNotice: 1.8,
    reactionTime: 1.5,
    // Some people never look up, and notice far too late.
    distractedShare: 0.45,
    distractedReactionTime: 0.08,
    // Room they keep from the middle of a rickshaw's path.
    safeGap: 1.4,
    // Extra room that has to be there before someone who stopped sets off again.
    restartGap: 0.4,
    // Seconds before a moving vehicle arrives that still feel safe enough to step out.
    carefulTrafficGap: 3.2,
    boldTrafficGap: 2,
    distractedTrafficGap: 1.1,
    // Below this speed a rickshaw is walked around, not waited for.
    slowSpeed: 1,
    // A horn makes people on the road ahead look up and hurry, and the ones at the kerb wait.
    horn: {
      reach: 32,
      // How far to either side of the rickshaw's path it feels meant for them.
      reachAcross: 5,
      ignoredShare: 0.15,
      memory: 3,
      notice: 2.5,
      wait: 2.5
    },
    // Most people show vehicles a hand while crossing.
    hand: {
      // Share of those who are not on the phone, which makes it about 70% of everybody.
      share: 0.93,
      // Metres to a vehicle that is worth it, and the speed below which it counts as stopped.
      reach: 28,
      slowSpeed: 0.5,
      // Seconds for which they stick to one arm, and in which it goes up.
      keepTime: 1,
      raiseTime: 0.45,
      // Metres that a stretched arm needs beside somebody.
      room: 1.2
    }
  },

  // Anyone hit faster than `knockdownSpeed` is thrown, lies still, then fades away. Somebody
  // else takes their place later, once the rickshaw is too far away to see it.
  accident: {
    knockdownSpeed: 3,
    throwShare: 0.45,
    liftShare: 0.12,
    maxLift: 0.8,
    friction: 16,
    lyingTime: 5,
    fadeTime: 1.5,
    returnDelay: 20
  },

  // Sellers and customers at the stalls, whose middle is `offset` metres from that of the road. Places
  // are metres `along` the road and `out` towards it from there.
  stalls: {
    offset: 8.35,
    // As in stalls.js: how many kinds there are, their order, and the ones with goods on a rail.
    kinds: 7,
    kindStep: 3,
    railKinds: [0, 4, 5],
    stool: { along: 0.64, out: -0.62 },
    behind: { along: 0.35, out: -0.68 },
    beside: { along: 1.42, out: 0.05 },
    customer: { out: 0.82, apart: 0.75 },
    sittingShare: 0.55,
    // How much lower than standing somebody on the stool is.
    stoolDrop: 0.4,
    customerEvery: 4,
    pairShare: 0.35,
    // The least metres between two of them, and to the middle of the next stall.
    spacing: 0.6,
    otherStallRoom: 1.3,
    size: { halfWidth: 0.2, halfLength: 0.2, height: 1.6 }
  },

  // Those who stand together behind the walkers on the main road.
  groups: {
    spacing: 20,
    offset: 11.1,
    // To the wall of a building, which can have a step in front.
    wallRoom: 0.7,
    perchDrop: 0.06,
    // Their hands and heads only move this near.
    movingReach: 45
  },

  // The people on the footpaths of ROUTES.
  routes: {
    // Metres of footpath for each of them.
    spacing: { busy: 8, medium: 16, few: 45 },
    busyness: {
      highway: 'few',
      avenue: 'busy',
      main: 'busy',
      street: 'medium',
      lane: 'few'
    },
    // Metres per second to the side, while changing lanes and out of the way of a rickshaw.
    laneSpeed: 0.9,
    dodgeSpeed: 2,
    // How far to either side of the rickshaw's path a horn is meant for somebody on a footpath, and
    // the room they leave beside it.
    horn: { reachAcross: 2, room: 0.15 },
    // The most of them that are drawn at the same time with one model.
    mostPerModel: 48
  }
};

// Moving vehicles. The road is one-way, so everyone heads north except the wrong-side riders.
// Speeds are in metres a second, and room is in metres.
export const TRAFFIC = {
  counts: { scooter: 12, delivery: 6, bikeTaxi: 4, car: 9, tempo: 3, bus: 2 },
  // Those who come towards everybody else.
  wrongWay: { scooter: 2, delivery: 1 },
  // They appear and leave this far beyond the ends of the playable road.
  runUp: 78,
  // Badly parked scooters stick out to here, so nobody drives closer to the kerb.
  halfWidth: 3.5,
  wrongWayOffset: 3.05,
  wrongWaySpeed: 5,

  kinds: {
    // Masses are in kilograms, with everybody on board. A two-wheeler falls over in an accident, and
    // `habits` names one of the ways of driving below.
    scooter: {
      isTwoWheeler: true,
      mass: 190,
      halfWidth: 0.36,
      halfLength: 0.9,
      // Up to the rider's head.
      height: 1.65,
      minSpeed: 7.5,
      maxSpeed: 10.5,
      acceleration: 2.6,
      braking: 3.5,
      sideRoom: 0.25,
      // Steepest angle to the road, in radians, at normal speed and when creeping round something.
      maxHeading: 0.35,
      creepHeading: 0.9,
      minGap: 0.9
    },
    // Motorbikes that bring food, and ones that carry a passenger. Both are always in a hurry.
    delivery: {
      isTwoWheeler: true,
      habits: 'rash',
      mass: 220,
      halfWidth: 0.38,
      halfLength: 1.0,
      height: 1.65,
      minSpeed: 10.5,
      maxSpeed: 13,
      acceleration: 3.6,
      braking: 5,
      sideRoom: 0.14,
      maxHeading: 0.5,
      creepHeading: 0.9,
      minGap: 0.6
    },
    bikeTaxi: {
      isTwoWheeler: true,
      habits: 'rash',
      mass: 280,
      halfWidth: 0.38,
      halfLength: 1.0,
      height: 1.65,
      minSpeed: 9.5,
      maxSpeed: 12,
      acceleration: 3.1,
      braking: 4.6,
      sideRoom: 0.16,
      maxHeading: 0.46,
      creepHeading: 0.9,
      minGap: 0.6
    },
    car: {
      mass: 1050,
      halfWidth: 0.83,
      halfLength: 1.92,
      height: 1.45,
      minSpeed: 6.5,
      maxSpeed: 9,
      acceleration: 1.9,
      braking: 3,
      sideRoom: 0.35,
      maxHeading: 0.28,
      creepHeading: 0.6,
      minGap: 1.3
    },
    tempo: {
      mass: 1000,
      halfWidth: 0.76,
      halfLength: 1.95,
      height: 1.8,
      minSpeed: 5.5,
      maxSpeed: 7.5,
      acceleration: 1.4,
      braking: 2.8,
      sideRoom: 0.35,
      maxHeading: 0.28,
      creepHeading: 0.6,
      minGap: 1.3
    },
    bus: {
      habits: 'heavy',
      mass: 9500,
      halfWidth: 1.2,
      halfLength: 4.9,
      height: 3,
      minSpeed: 5.5,
      maxSpeed: 6.5,
      acceleration: 1,
      braking: 2.4,
      sideRoom: 0.4,
      maxHeading: 0.16,
      creepHeading: 0.35,
      minGap: 1.6,
      // How far its rear axle is behind its middle. It turns around that, so the rear follows the front.
      pivot: 2.5,
      // Its own way of steering: a turning circle of its length, and never quicker than `fastestTurn` in radians a
      // second on top of the bends of the road.
      steering: {
        creepEagerness: 1,
        response: 1.4,
        creepResponse: 2,
        turnPerMetre: 0.12,
        creepTurnChange: 0.5,
        creepUpTo: 5,
        fastestTurn: 0.11
      },
      // How fast it turns at a corner at most, in radians a second, so it goes round slowly. And how firmly a page in a
      // room follows its angle, per second: a message only knows that in steps, which show on something this long.
      cornerTurn: 0.45,
      followTurnRate: 4,
      // Long, soft and well damped. `lean` is how many radians the body leans outwards in a bend for each metre per
      // second squared.
      springs: { stiffness: 48, damping: 10, lean: 0.01 }
    }
  },

  // Ways of driving. Those who are `rash` stay close behind others, change their path all the time and
  // for little gain, swing across fast and hardly slow down for a speed breaker.
  habits: {
    calm: {
      // Seconds they stay behind whoever is in front.
      headway: 0.8,
      // Seconds a driver sticks to a path before looking for a better one, and how many more clear
      // metres that one needs to have.
      commitment: 1.6,
      advantage: 5,
      costOfMoving: 2.2,
      // How they turn towards a new path, how quickly they start turning, and how hard they corner
      // in metres per second squared.
      eagerness: 0.8,
      maxSideSpeed: 1.6,
      maxTurnChange: 0.8,
      maxCornering: 1.6,
      // How much faster than others they go over a speed breaker.
      breakerHaste: 1
    },
    // Changes its path rarely and slowly, over several lengths of itself.
    heavy: {
      headway: 1.1,
      commitment: 4,
      advantage: 10,
      costOfMoving: 3,
      eagerness: 0.45,
      maxSideSpeed: 0.9,
      maxTurnChange: 0.12,
      maxCornering: 0.6,
      breakerHaste: 1
    },
    rash: {
      headway: 0.4,
      commitment: 0.7,
      advantage: 2,
      costOfMoving: 1,
      eagerness: 1.4,
      maxSideSpeed: 3.2,
      maxTurnChange: 2.2,
      maxCornering: 3.6,
      breakerHaste: 1.7
    }
  },
  hardestBraking: 9,
  // How far ahead they look for a clearer path, and how often.
  lookAhead: 45,
  decisionInterval: 0.4,
  // How everybody steers, on top of their habits, unless their kind has its own `steering`. It is about as sharp as a
  // scooter or a car can turn.
  steering: {
    creepEagerness: 2.5,
    response: 2.4,
    creepResponse: 6,
    turnPerMetre: 0.45,
    creepTurnChange: 4,
    // Metres a second above which they no longer turn as sharply as when creeping.
    creepUpTo: 5
  },
  // Speed for easing out from behind something, and the space left before a stopped rickshaw or
  // someone coming the wrong way, so there is room to do it.
  creepSpeed: 1.8,
  // Closest they creep up to whatever they are steering round.
  creepGap: 0.45,
  roomBehindStopped: 4,
  // Getting past somebody who has stopped. Drivers think about it from `notice` metres away,
  // `margin` metres is the closest they pass, and they reverse only if nothing else works.
  wayAround: {
    notice: 16,
    // They go closer to the kerb than usual, where only the worst parked scooters stick out.
    halfWidth: 4.1,
    interval: 0.3,
    // Wait before looking again when there was no way at all.
    retryInterval: 1.2,
    margin: 0.08,
    braking: 4,
    reverseSpeed: 1.1,
    reverseStep: 1,
    furthestBack: 5,
    // How many radians they straighten up for each metre they reverse.
    straightening: 0.6,
    // Space made by whoever is behind somebody who has to reverse.
    roomToGive: 4
  },
  // What a rickshaw's horn does to drivers up to `reach` metres ahead: after a moment they clear
  // its path, `room` metres wider than it is, and drive faster until they have.
  horn: {
    reach: 28,
    ignoredShare: 0.2,
    quickest: 0.15,
    slowest: 0.7,
    memory: 4,
    room: 0.3,
    // How many metres of clear road ahead they give up to get out of the way.
    cost: 60,
    hurry: 1.25,
    // They indicate from this many metres to the side of where they want to be, until this few.
    signalFrom: 0.3,
    signalUntil: 0.1
  },
  // Speeds over each kind of speed breaker, how many metres before one drivers see it, with paint
  // on it and without, and how hard they brake for it.
  speedBreakers: {
    speeds: { narrow: 3.5, wide: 5.5, rumble: 8 },
    notice: 18,
    lateNotice: 8,
    gentlest: 1.2,
    hardest: 6,
    // They reach that speed this far before it at the latest, and keep to it this firmly.
    closest: 0.5,
    firmness: 3
  },
  // Seconds a driver slows down for after being hit from the side or the front, how hard they
  // brake, and the speed difference below which they ignore it.
  shockTime: 1,
  shockBraking: 4,
  shockSpeed: 2,
  // A touch that ends by backing off this many metres was made with the front bumper.
  bumperDepth: 0.5,
  // Being pushed along lasts this long after each touch, so it is one steady shove.
  pushTime: 0.4,
  pushAcceleration: 7,
  pushFirmness: 5,

  signal: {
    green: 15,
    amber: 2,
    red: 12,
    // Vehicles stop this far before the signal post, clear of the zebra crossing.
    stopBefore: 4.5,
    // Share of each kind that jumps a red light when nobody is in the way.
    jumperShare: { scooter: 0.2, delivery: 0.85, bikeTaxi: 0.6 }
  }
};

// How the traffic uses the main road and the roads around it, for trips over several of them. Metres are
// to the right of the middle, as its own drivers see it. Everybody keeps left.
export const TRIPS = {
  // `lanes` are the middles of the painted lanes, and `room` is the part of the road that they normally use.
  // To get past something they may go as far as `passing`. `pace` is how fast they go, times their usual
  // speed.
  kinds: {
    highway: {
      lanes: [-8, -5.1, -2.1],
      room: [-9.2, -0.8],
      passing: [-9.3, -0.8],
      pace: 1.25
    },
    avenue: {
      isOneWay: true,
      lanes: [-4.4, -1.8, 1.8, 4.4],
      room: [-5.3, 5.3],
      passing: [-5.6, 5.6],
      pace: 1.15
    },
    main: {
      isOneWay: true,
      lanes: [-2.1, 2.1],
      room: [-3.5, 3.5],
      passing: [-4.1, 4.1],
      pace: 1
    },
    street: { lanes: [-1.4], room: [-2.5, -0.2], passing: [-3, 3], pace: 0.9 },
    lane: { lanes: [-1.25], room: [-2.3, -0.2], passing: [-2.6, 2.6], pace: 0.7 }
  },
  // Beside the kerb, for somebody who goes the wrong way on a one-way road.
  wrongWay: { lanes: [-3.05], room: [-3.5, -2.5], passing: [-4.1, 4.1], pace: 1 },
  turn: {
    // Two roads at a smaller angle than this carry on into each other.
    leastAngle: 0.55,
    // They are in the lane for a turn this far before it, and start going there `moveOver` metres before it.
    // After it, they spread over the lanes again within `spread` metres.
    readyFrom: 14,
    moveOver: 75,
    spread: 45,
    // How far beyond the kerb of the other road a turn begins and ends, and the room to either side in it.
    margin: 1.5,
    room: 1.3,
    // How hard they corner, in metres per second squared, how slowly they go at least, and how gently
    // they brake for a bend.
    cornering: 2.4,
    slowest: 2.8,
    braking: 1.6,
    // They indicate from this many metres before it.
    signalFrom: 32
  },
  // Giving way before a turn: to whoever gets there within `leastTime` seconds, less after waiting for
  // `patience` seconds, and to nobody after `longestWait`. They see somebody coming from `watch` metres
  // away, which has to be enough for the fastest bike.
  givingWay: {
    notice: 26,
    watch: 54,
    conflict: 6,
    leastTime: 2.4,
    pushyTime: 1,
    patience: 3,
    longestWait: 7
  },
  // How many metres of clear road each metre beside the middle of a lane costs.
  laneCost: { calm: 16, heavy: 16, rash: 4 },
  // Vehicles that wait for each other let the first one through after `after` seconds, and it has `time`
  // seconds for that. Whoever stands for `mostStuck` seconds starts somewhere else.
  jam: { after: 2, time: 4, mostStuck: 25 },
  // Those further than this from every player move in bigger steps, `skip` physics steps at once.
  awake: { reach: 170, skip: 4 },
  // Nobody comes back closer to a player than this.
  returnDistance: 130,
  // Where they start a trip again that does not go round, nobody may be closer than this.
  startDistance: 70
};

// The lamps of vehicles in the evening. Metres and seconds. `fade` is between which distances from the player
// something disappears, and strengths go up to 1.
export const VEHICLE_LIGHTS = {
  // The light is on while the speed falls faster than `on`, in metres per second squared, until it falls slower
  // than `off`, and below the speed `standing`. `memory` evens out small changes.
  brake: { on: 0.9, off: 0.3, standing: 0.3, memory: 0.25, shortest: 0.35 },
  // Most have warm bulbs, and a share of them white lamps.
  front: { bulb: 0xffd596, led: 0xf0f3ff, ledShare: 0.35, size: 3.2 },
  tail: {
    colour: 0xff1c10,
    brakeColour: 0xff2e1c,
    driving: { size: 1.1, strength: 0.8 },
    braking: { size: 2.3, strength: 1 }
  },
  // However far away, a lamp stays a few pixels wide. `nearer` keeps the bodywork from cutting it.
  points: { leastPixels: 5, nearer: 0.15, fade: [230, 320] },
  // The light on the road in front of a vehicle.
  pool: {
    reach: 14,
    halfWidth: 4.2,
    // Above the wheels, because the tar of the main road is higher than that of a side lane.
    height: 0.12,
    nearerShare: 0.06,
    strength: 1,
    fade: [90, 150]
  },
  // The light in dusty air, from the lamp to where it ends.
  beam: {
    reach: 6,
    halfWidths: [0.07, 0.75],
    drop: 0.06,
    strength: 0.16,
    fade: [30, 60]
  },
  // The glow of the tail lamps of the players, which are close to the camera.
  own: { size: 0.6, driving: 0.3, braking: 0.95, brakingByDay: 0.5 },
  // Their glass while they brake, and what the bulb adds in its middle, `bulbSize` metres wide. Glass that is much
  // brighter turns orange in the picture. Without the brake it has the share `driving` of its usual glow at night.
  brakeGlass: { colour: 0xff0400, glass: 0.8, bulb: 2.2, bulbSize: 0.034, driving: 0.4 }
};

// Units: metres, seconds, radians.
export const RICKSHAW = {
  // Kilograms, with the driver. It decides how easily things in the way are shoved aside.
  mass: 450,
  halfWidth: 0.65,
  halfHeight: 0.8,
  halfLength: 1.3,
  // How much of each corner is cut off for collisions.
  noseCut: { across: 0.55, along: 0.9 },
  tailCut: 0.3,
  wheelbase: 2,
  wheelRadius: 0.22,
  rearWheelX: 0.55,

  // As fast as it can ever go, 60 km/h, which takes a clean stretch. `usualSpeed` is reached within
  // seconds, and steering, tilt, drift and potholes are made for it.
  maxSpeed: 16.7,
  usualSpeed: 14,
  maxReverseSpeed: 4,
  acceleration: 6,
  // Between these speeds it changes into top gear. There the engine only has a little more push than the
  // air holds back, which grows with the square of the speed: `drag` for each kilogram. It is more than that of a
  // real auto, so that the speed can be felt growing on a short street: 59 km/h within about 9 seconds.
  topGear: { from: 13, to: 14.6, drag: 0.01 },
  // What the tyres scrub off in a bend, in metres per second squared: nothing up to `from` of sideways
  // acceleration, and `most` at `full`, which is the hardest turn at speed.
  cornering: { from: 3, full: 12, most: 2.5 },
  braking: 14,
  coasting: 2.5,
  // How fast the engine still pushes when a wall or a vehicle is in the way.
  pushSpeed: 2,

  steerAngleSlow: 0.55,
  steerAngleFast: 0.12,
  steerResponse: 8,
  grip: 9,

  // Sliding with the rear wheels locked by the handbrake, as worked out by client/rickshaw/drift.js.
  // Accelerations are in metres per second squared, angles in radians and rates per second.
  drift: {
    // The most that the tyres hold. It is far more than real ones, so that a drift gets round the
    // corners of the narrow lanes.
    grip: 17,
    // From this speed on a drift uses all of it.
    fullGripFrom: 9,
    // Share of the weight on the front wheel, and how far the mass is spread out around its centre.
    frontWeight: 0.37,
    turningRadius: 0.75,
    // A tyre holds best at this slip, and keeps `slidingShare` of its grip once it slides.
    peakSlip: 0.35,
    slidingShare: 0.75,
    // Stopping straight ahead: what the foot brake adds in front, and all of it below `sliding`.
    frontBraking: 1.3,
    handbraking: 10,
    // How far the nose points into the bend at full steer, and how far the front wheel turns.
    angle: 0.58,
    mostSteerAngle: 0.8,
    // Breaking the rear loose: how far that locks it, the share of its grip that is left, and the
    // shares of the angle still missing between which it ends.
    kick: { lock: 0.3, grip: 0.3, from: 0.8, to: 0.5 },
    // How strongly the driver steers for that angle, and calms the swing of the tail. `most` is the
    // furthest that he lets the front tyre slip.
    hands: { reach: 1.5, calming: 0.35, most: 0.4 },
    // How much the engine spins the rear wheels, as a share of how fast they slide sideways: with the
    // throttle and without. It fades out this far below top speed.
    spin: { throttle: 0.9, idle: 0.55, fade: 1 },
    // Held on, a drift becomes a handbrake turn, for a U-turn on the road: from and to so many seconds
    // the rear locks this far and the nose comes round to this angle. It scrubs off speed only down to
    // about `pace`, so that it still rolls when it lets go.
    deep: {
      hold: { from: 0.4, to: 0.8 },
      angle: 0.85,
      lock: 0.3,
      pace: { from: 3, to: 11 },
      fullGripFrom: 5,
      spin: 1,
      pull: { most: 3, from: 5.5, to: 4 }
    },
    // How quickly the wheels lock, let go of the slide, and pull it to where the nose points.
    lockRate: 14,
    releaseRate: 7,
    catchRate: 9,
    // It starts to slide between these speeds, and `skid` goes from 0 to 1 between those of the tyre
    // over the road.
    sliding: { from: 1, to: 3.5 },
    skid: { from: 0.4, to: 3 }
  },

  // What the weight is made of, to work out where its centre is: metres above the road and behind
  // the front axle. Most of an auto is its engine and body above the rear axle. Passengers on the
  // back seat would each add about { mass: 65, height: 0.85, back: 1.6 }.
  loads: [
    { name: 'auto', mass: 380, height: 0.5, back: 1.35 },
    { name: 'driver', mass: 70, height: 0.85, back: 0.85 }
  ],
  // Going up on two wheels in a turn, as worked out by client/rickshaw/tilt.js.
  tilt: {
    // How far the mass is spread out around its centre, in metres.
    turningRadius: 0.55,
    // Turns in the game are about twice as sharp as real tyres can hold. Only this share of the
    // sideways acceleration throws the rickshaw over, and the rest slides away under the tyres.
    // At low speed the handlebar turns further, so the front tyre scrubs more. Without that, a
    // full turn at 9 metres a second would throw it over as hard as one at top speed.
    heldShare: { slow: 0.5, fast: 0.62 },
    heldSpeed: { from: 9.5, to: 13 },
    // The driver gives way the further it leans, by this share for each radian, looking this many
    // seconds ahead. It therefore stays up at a small angle instead of going over.
    driver: { caution: 3.4, foresight: 0.25 }
  },

  // Most speed, in metres a second, that being hit by a vehicle can give it, and how fast it
  // slides out of a vehicle it overlaps.
  maxKnock: 0.9,
  slideOutSpeed: 2,

  // Share of its speed left after hitting a person.
  speedAfterHit: 0.45,

  // Springs between the wheels and the body, for each kilogram that they carry. Metres and
  // seconds.
  suspension: {
    stiffness: 190,
    damping: 5,
    // How far a wheel can move up into the body before it hits the stop, and hang down below it.
    travel: 0.09,
    droop: 0.07,
    stopStiffness: 700,
    hardestPush: 28,
    // How fast the springs shove a wheel down into a hole.
    wheelDrop: 60,
    // How the weight is spread along and across. A smaller number tips more easily.
    pitchRadius: 0.8,
    rollRadius: 0.5,
    diveHeight: 0.45,
    leanHeight: 0.05,
    hardestBend: 10,
    // How much of the speed of a wheel that comes down after a tilt goes into the springs.
    landingShare: 0.2,
    // Hitting the far edge of a hole this deep at top speed: how hard the body is thrown up,
    // the share of the speed that is lost, and how fast it turns the rickshaw.
    leastDrop: 0.02,
    deepHole: 0.12,
    edgeKick: 2.8,
    edgeSpeedLoss: 0.14,
    edgeTurn: 0.9,
    // How much less a back wheel turns it than the front one.
    rearPull: 0.7,
    // Speed breakers throw a wheel up by how fast it has to climb, in metres a second: from
    // `leastClimb` on, and at `hardestClimb` as hard as can be. Lower ones than `fullHeight` do
    // less. `breakerSpeedLoss` is a share of the speed.
    leastClimb: 0.4,
    hardestClimb: 4.2,
    fullHeight: 0.07,
    breakerKick: 1.5,
    breakerSpeedLoss: 0.25
  },
  // How quickly it straightens up again after such a turn.
  turnRecovery: 5,

  // How the handlebar moves in the driver's hands, only to be seen. It is a spring each way: `swings`
  // a second, `calming` from 0 for never to 1 for without swinging back, and the `most` it can move
  // in metres or radians. A `kick` is its change of speed from the hardest hit of the front wheel.
  handlebarShake: {
    // `wheelShare` is how much of the front wheel's way up and down the bar goes along with.
    lift: { swings: 5.5, calming: 0.22, most: 0.045, kick: 2, wheelShare: 0.22 },
    // The kick is for the very edge of a hole, and `wobble` comes with every hit.
    turn: { swings: 5, calming: 0.28, most: 0.21, kick: 13, wobble: 1.2 },
    // Share of a hit of a back wheel that the bar feels through the frame.
    rearShare: 0.25
  },

  // The driver's thumb on the horn button, in seconds: going there, holding it in and going back.
  hornPress: { reach: 0.08, hold: 0.2, back: 0.16 },

  // Wheels climbing over someone lying on the road, in metres.
  bump: {
    bodyHalfLength: 0.75,
    bodyReach: 0.34,
    // How far a wheel is lifted, less than a body is thick because it gives way. A few centimetres
    // more and one wheel would throw the rickshaw on its side.
    bodyHeight: 0.11,
    // Share of its speed lost with each wheel that goes over.
    speedLost: 0.07,
    // How hard that feels and sounds, where 1 is a deep pothole at top speed.
    hardness: 0.3,
    // The same for a bike that lies there. It is at its full height from `edge` metres inside its rim, and has a `dip`
    // between its higher parts, as a share of that. While a wheel is on it, the body moves no faster than `fastest`: up,
    // in metres a second, and pitching and rolling, in radians a second. Faster ones throw an auto on its side.
    lyingBike: {
      height: 0.24,
      edge: 0.4,
      dip: 0.25,
      speedLost: 0.12,
      hardness: 0.55,
      fastest: { height: 1, pitch: 1.7, roll: 0.7 }
    },
    // Only part of the bump reaches the camera, because a jumping view makes people feel sick.
    cameraShare: 0.3
  }
};

// The bike taxi of a player. Metres, seconds, radians and kilograms, with the same names as RICKSHAW
// where both have them, so that the same driving code runs either one.
export const BIKE = {
  // With the rider. A bike of the traffic is heavier, because it also carries a passenger.
  mass: 215,
  halfWidth: 0.38,
  halfHeight: 0.8,
  halfLength: 1,
  noseCut: { across: 0.28, along: 0.5 },
  tailCut: 0.15,
  wheelbase: 1.35,
  wheelRadius: 0.3,
  // Its wheels are in one line. That is also how the driving code knows a bike.
  rearWheelX: 0,

  // 72 and 63 km/h.
  maxSpeed: 20,
  usualSpeed: 17.5,
  // As fast as the rider can push it back with his feet.
  maxReverseSpeed: 1.2,
  acceleration: 8,
  // Share of its acceleration that is left at its usual speed.
  topPull: 0.4,
  topGear: { from: 16.5, to: 18.2, drag: 0.006 },
  cornering: { from: 3, full: 11.5, most: 2.5 },
  braking: 10,
  coasting: 2.5,
  pushSpeed: 2,

  steerAngleSlow: 0.435,
  // The hardest turn, in metres per second squared. The faster it goes, the wider it turns.
  hardestTurn: 11.5,
  steerResponse: 11,
  // A bike turns by leaning, so the turn itself follows this much later than the lean begins.
  turnResponse: 10,
  grip: 10,
  turnRecovery: 5,
  // A tail slide: the rear tyre steps out behind a front wheel that rolls on along its path. It grips
  // less than the rickshaw and scrubs off speed, which is what makes the bend tight.
  drift: {
    grip: 14.2,
    fullGripFrom: 8.5,
    frontWeight: 0.48,
    turningRadius: 0.5,
    // Small, or the front wheel would slide sideways instead of rolling.
    peakSlip: 0.24,
    slidingShare: 0.92,
    frontBraking: 3,
    handbraking: 9,
    angle: 0.42,
    // About as far as the bar can turn.
    mostSteerAngle: 0.5,
    kick: { lock: 0.3, grip: 0.3, from: 0.8, to: 0.5 },
    hands: { reach: 0.8, calming: 0.15, most: 0.3 },
    spin: { throttle: 0.42, idle: 0.2, fade: 1 },
    // Its nose comes round less far than that of the rickshaw, because the bar turns less.
    deep: {
      hold: { from: 0.25, to: 0.5 },
      angle: 0.7,
      lock: 0.45,
      pace: { from: 3.5, to: 8 },
      fullGripFrom: 5,
      spin: 0.7,
      pull: { most: 3, from: 5.5, to: 4 }
    },
    // Only a bike has this: how far it leans at most in a slide, and how quickly it goes over.
    lean: { most: 0.72, rate: 9 },
    lockRate: 14,
    // Slow, so that the tail swings back in line. With the brake still held it lets go sooner, to stop.
    releaseRate: 3.5,
    stopRate: 18,
    catchRate: 5.5,
    sliding: { from: 1, to: 3.5 },
    skid: { from: 0.3, to: 2.5 }
  },

  maxKnock: 1.4,
  // Meeting another two-wheeler, which weighs about the same, so both feel it alike. From
  // `leastClosing` on they shove each other, by up to `maxKnock`, and bikeFall.js decides which of
  // them goes over. The other one slides sideways until `sideFriction` stops it, is turned by `swerve`
  // for each metre a second of that, and holds its new speed for `holdTime`.
  meeting: {
    leastClosing: 2,
    maxKnock: 9,
    // What fells the other one, as for `fall` below.
    leastFall: { along: 7, across: 5.4 },
    sideFriction: 5,
    swerve: 0.07,
    hardestSwerve: 0.25,
    holdTime: 0.6
  },
  slideOutSpeed: 2,
  speedAfterHit: 0.4,

  // Leaning into a turn, as worked out by client/bike/lean.js.
  lean: {
    most: 0.58,
    // Turns in the game are sharper than real tyres can hold, so only this share of one counts.
    heldShare: 0.7,
    // How quickly the lean follows, as a spring that never swings past.
    follow: { swings: 1.5, calming: 1 },
    // Standing still, it rests on the rider's left foot. The foot is down below the first speed and
    // on its peg above the second.
    standing: -0.06,
    footSpeed: { down: 0.4, up: 1.8 },
    // At walking pace the rider keeps correcting his balance: how far, how many times a second, and
    // between which speeds that fades out.
    balancing: { most: 0.035, swings: 0.55, fade: { from: 2.5, to: 7 } },
    // How the rider moves on his seat: his share of the lean of the bike on top of it, and how far he
    // goes forward for each metre per second squared, up to `mostAhead`. `rate` is how quickly.
    rider: { leanShare: 0.35, aheadShare: 0.02, mostAhead: 0.16, rate: 6 }
  },

  // The rider's feet at a stop and while he pushes the bike backwards, as in client/bike/feet.js. They
  // are only for the picture.
  feet: {
    // They are down below this speed, and in reverse. Above it they come down when the bike is about to
    // stop: slower than `fastest`, with less than `lower` seconds to go and leaning less than `mostLean`.
    // They go back up when more than `keep` seconds are left. `hold` is the least time between changes.
    downBelow: 0.6,
    stopping: { fastest: 4.5, lower: 0.5, keep: 0.9, mostLean: 0.25, noticeRate: 14 },
    hold: 0.2,
    // Seconds for one foot, and how far it is on its way when the other one follows.
    lowerTime: 0.28,
    raiseTime: 0.32,
    followAt: 0.4,
    // A foot is only set down on the road below `below`, and floats over it until then.
    planting: { below: 0.5, release: 0.9, floating: 0.05, floatFrom: 1.6, rate: 20 },
    // Where they stand: metres behind the middle of the bike, further back while he pushes, and in `steps`
    // beside it. Steps are as for BIKE.fall.remount. A bike that jumps further than `lost` takes them along.
    back: { standing: 0.07, pushing: 0.1 },
    returnRate: 9,
    lost: 0.8,
    steps: { apart: 0.31, threshold: 0.03, time: 0.3 }
  },

  suspension: {
    ...RICKSHAW.suspension,
    travel: 0.11,
    pitchRadius: 0.6,
    // How far braking dips the nose. Braking times this has to stay well below gravity times half the
    // wheelbase, or the rear wheel leaves the road and the bike goes over its front wheel.
    diveHeight: 0.35,
    // It leans into a bend instead of rolling out of it.
    leanHeight: 0,
    edgeKick: 3.2,
    edgeTurn: 1.15,
    edgeSpeedLoss: 0.12,
    // How the rider keeps it upright, for each radian that it is off, and how fast the edge of a
    // deep hole throws it to the side at top speed.
    balance: { stiffness: 260, damping: 7, wobble: 2 }
  },
  handlebarShake: {
    lift: { swings: 6, calming: 0.2, most: 0.05, kick: 2.2, wheelShare: 0.25 },
    turn: { swings: 5.5, calming: 0.22, most: 0.26, kick: 15, wobble: 3 },
    rearShare: 0.35
  },
  bump: {
    ...RICKSHAW.bump,
    cameraShare: 0.25,
    // It has a wheel less to lose speed with.
    lyingBike: {
      ...RICKSHAW.bump.lyingBike,
      height: 0.26,
      speedLost: 0.17,
      fastest: { height: 1, pitch: 1.3, roll: 0.7 }
    }
  },

  // Being hit, as judged by shared/bikeFall.js.
  fall: {
    // How much its speed has to change at once, in metres a second, for a wobble and for a fall.
    leastWobble: 0.8,
    leastFall: {
      // From the front or back: straight into a wall at 45 km/h, or into a standing car at about 50.
      along: 12.5,
      // Hit from behind: by a rickshaw that comes in 35 km/h faster, or another bike at 47, also one of its own team.
      behind: 6.6,
      // Struck in the side: by a bus at 22 km/h, a car at 26 or a rickshaw at 32.
      across: 6,
      // Running into a wall at an angle, which a rider can save up to 30 degrees at 70 km/h.
      acrossSolid: 10,
      // Coming together at 72 km/h always fells it. Hardly anything but somebody who comes towards it is that fast.
      headOn: 20
    },
    // Touches of a wall within this many seconds are one crash. It takes about 4 physics steps.
    sameCrash: 0.06,
    // Seconds that it is down, with going over and getting up inside them. It stands again `upBefore`
    // the end, for the rider to climb on. `protectedTime` is how long nothing can
    // knock it down after that.
    downTime: 3,
    overTime: 0.4,
    // It bounces once by this share as it hits the road, for this many seconds.
    bounce: { share: 0.07, time: 0.24 },
    upTime: 0.5,
    upBefore: 0.35,
    protectedTime: 3,
    // How far over it lies.
    lieAngle: 1.35,
    // How far the handlebar flops over when it lies, as a share of a full turn.
    barFlop: 0.8,
    // Metal on tar: how quickly it slides to a stop, in metres per second squared. It also spins, by
    // so much for each metre a second, and `spinSlowing` is how quickly that stops.
    sliding: { slowing: 12, spin: 0.1, mostSpin: 1.5, spinSlowing: 1.4 },
    // The people on it, as for ACCIDENT.rider. They keep part of the speed from before the hit, and
    // of the hit itself. `room` is how far from a wall they stop.
    thrown: {
      speedShare: 0.7,
      hitShare: 0.6,
      slowest: 3.6,
      // The same for somebody who has to land near the bike.
      gentlest: 1,
      fastest: 12.5,
      sideways: 2.8,
      tumble: 3.2,
      liftShare: 0.09,
      limpRate: 5,
      room: 0.35
    },
    // The passenger takes longer than the rider: seconds on the road, and to get up.
    passenger: { lie: { least: 1.4, most: 1.8 }, riseTime: 1.1 },
    // How the rider comes back, as in client/bike/remount.js. Times are seconds since the fall. He
    // lies until he is still, but at `least` and at `most` so long, and needs `riseTime` to get up. He
    // sets off after `departShare` of that, is at the bike at `arriveAt` whatever the distance, and
    // climbs on in the last `mountTime`.
    remount: {
      lie: { least: 0.75, most: 1.05 },
      riseTime: 0.6,
      departShare: 0.75,
      arriveAt: 2.2,
      reachTime: 0.12,
      mountTime: 0.5,
      // Where his feet are once he is up, ahead of where he lay.
      feetAhead: 0.42,
      // Where he stands to pick it up, in metres beside its wheels and behind its middle: next to a bike
      // that stands, and to one that lies on his side.
      aside: { upright: 0.42, lying: 1.3 },
      behind: 0.22,
      // Where he goes round an end of the bike.
      corner: { right: 1.05, back: 1.45 },
      // How high above the road he looks for room to stand.
      roomHeight: 0.7,
      // He turns to the bike for the last part of the way, by this many radians while it lies.
      turnShare: 0.85,
      facing: 1.1,
      turnRate: 13,
      leastSpeed: 0.4,
      // Feet are this far from the middle, and step when they are `threshold` metres off.
      steps: { apart: 0.1, threshold: 0.12, time: 0.15 }
    },
    // A light touch only shakes it, as a spring that is kicked. `kick` is for a hit that almost
    // knocks it down, and `pause` is the least time between two kicks.
    wobble: { swings: 2.2, calming: 0.2, kick: 4, pause: 0.5 }
  },

  // An engine that turns faster than a rickshaw's, with a fifth gear.
  engine: {
    idleRevs: 1500,
    clutchRevs: 3000,
    topRevs: 7500,
    // It changes into fifth where `topGear` starts, and has a little left at its very fastest.
    gearTopSpeeds: [5, 9, 13.6, 18.3, 21],
    changeUpAt: 0.9,
    changeDownAt: 0.65,
    shiftTime: 0.12,
    cruiseLoad: 0.55,
    loadResponse: 16,
    revUpResponse: 16,
    revDownResponse: 10
  },
  // Started with a button.
  ignition: { length: 1.4, coughGap: 0.7, firstCough: 0.3, lastCough: 0.5 },

  // What differs from CAMERA and DRIVER_CAMERA. The rider's view takes hardly any of the lean, because
  // a horizon that swings about causes nausea.
  // The camera stands a little higher and `beside` the bike, and follows it sideways with a delay, so
  // a bike that turns moves off the middle and shows its side. The horizon stays level.
  camera: {
    distance: 7.2,
    minDistance: 4,
    lookHeight: 1.4,
    pitch: 0.25,
    followRate: 2.3,
    beside: 0.75,
    sideways: { rate: 3, most: 0.9 }
  },
  driverCamera: { pitch: -0.23, tiltShare: 0.12, bumpShare: 0.25 }
};

// Parked scooters that a rickshaw can knock over. Kilograms, seconds and metres.
export const PARKED_SCOOTER = {
  mass: 105,
  friction: 0.7,
  angularDamping: 0.6,
  // Sudden changes of speed that can be heard, in metres a second: the lightest, and the one
  // from which it cannot get any louder.
  knock: { least: 0.8, loudest: 6 },
  // Someone stands a scooter up again after this long, if the rickshaw is this far away.
  returnDelay: 20,
  returnDistance: 90
};

// Parked cars that a rickshaw runs into. Kilograms, seconds, metres and radians. ACCIDENT.leastClosing
// decides from which speed on it is an accident, which shoves the car.
export const PARKED_CAR = {
  // As heavy as a car feels while its handbrake holds the tyres, and the share of the speed at
  // which the rickshaw bounces off.
  mass: 2600,
  rebound: 0.3,
  // How quickly the locked tyres stop it from sliding, in metres a second squared, and turning.
  friction: 7,
  turnFriction: 10,
  // Speed at which they have to come together before the car rocks at all, and how much of it
  // rocks the body. After `rockTime` it stands still again.
  leastClosing: 0.6,
  rockShare: 0.25,
  rockTime: 2,
  // Lighter touches that can be heard, and the loudest one of them.
  knock: { least: 1.5, loudest: 14 },
  // The alarm goes off from this `hardness` on, which is 6 metres a second.
  alarm: { leastHardness: 0.43, time: 4.5 }
};

// Accidents between a rickshaw and the moving traffic. Metres, seconds and radians.
export const ACCIDENT = {
  // The speed at which they have to come together, in metres a second. Below it, a touch is only
  // a nudge. At `hardestClosing` it cannot get any worse.
  leastClosing: { scooter: 3, delivery: 3, bikeTaxi: 3, car: 3.5, tempo: 3.5, bus: 3.5 },
  hardestClosing: 14,
  // Share of that speed at which they bounce apart again.
  rebound: 0.1,
  // Seconds after an accident in which the same vehicle cannot have another one.
  pause: 0.5,

  rickshaw: {
    // How much of the turn is left after the tyres have held on, and the fastest one.
    turnShare: 0.35,
    hardestTurn: 0.9
  },
  // How fast a body rocks on its springs for each metre a second that it is shoved, and at most.
  jolt: { pitch: 0.24, roll: 0.45, hardest: 1.3 },

  // What a car, tempo or bus does.
  vehicle: {
    turnShare: 0.6,
    hardestTurn: 1.7,
    furthestTurn: 0.45,
    turnFriction: 5,
    fastestSkid: 2.4,
    skidFriction: 6,
    braking: 5,
    // How long it stands still, after a light hit and after the hardest one.
    standTime: { least: 2.5, most: 5 }
  },

  // A scooter goes over at `tipRate` and slides on its side, away from the rickshaw's path.
  scooter: {
    fastest: 9,
    tipRate: 3,
    sideways: 1.1,
    spin: 1.6,
    friction: 0.6,
    slowing: 0.35,
    turnSlowing: 4,
    // Kilograms times square metres, and how high up its weight is.
    inertia: { pitch: 22, yaw: 20, roll: 12 },
    massHeight: 0.35,
    // It lies still for this long before it fades away, sooner if nobody is near.
    lyingTime: 18,
    fadeTime: 1.5,
    // Leaning over further than this, in radians, it lies and wheels can climb it. They may do so from this many seconds
    // before they touch it.
    lying: { lean: 0.9, noticeTime: 0.05 }
  },
  // Its riders keep most of its speed, and land to both sides of it.
  rider: {
    speedShare: 0.8,
    slowest: 1.5,
    fastest: 8,
    sideways: 2.3,
    // They go over head first, in radians a second, more quickly than somebody on foot, and are
    // hardly thrown up. How fast they go limp decides how long they still look seated.
    tumble: 3.2,
    liftShare: 0.05,
    limpRate: 5,
    lyingTime: 12,
    halfWidth: 0.35,
    halfLength: 0.85
  },
  // What is left of an accident may vanish at once when the rickshaw is this far away.
  goneDistance: 90
};

// Two players who run into each other. Metres and seconds.
export const PLAYER_CRASH = {
  // How fast they have to come together. Below it they only stop each other.
  leastClosing: 3,
  // After a crash they need this speed for another one until they have been apart for so long, or two who keep pushing
  // would bang all the time.
  again: { time: 2, leastClosing: 7.5 },
  // Two who touch have met no longer ago than this. It covers a page that draws only 10 pictures a second.
  noticeTime: 0.1,
  // A bike only goes over for somebody else's hit if both pages see it, because each of them guesses where the other one is.
  // Its page waits so long for the word of the other one, holds that word so long until the two touch there as well, and
  // takes this many metres between them for a touch.
  // Whoever is `leastDepth` metres inside it by then has hit it in any case, so nobody is safe because a page says
  // nothing. Less than that can be a wrong guess about somebody who has just missed it.
  // Whoever brings less than `ownShare` of the speed between the two did not drive into the other one.
  agree: { waitTime: 0.15, holdTime: 0.35, reach: 0.15, ownShare: 0.35, leastDepth: 0.4 },
  // How fast each of them slides out of the other one. It has to beat an engine that keeps pushing.
  slideOutSpeed: 4,
  // The same for two who were inside each other when a fallen bike could be hit again.
  partSpeed: 1.2,
  // How far somebody who scrapes along another one is turned away, in radians a second for each metre a second.
  glanceTurn: 0.12,
  // An auto keeps this share of its speed when it knocks a bike down, and cannot knock down the same one again for
  // `sameBikePause` seconds.
  ramSpeedLeft: 0.4,
  sameBikePause: 20,
  // What the server allows for the line: how far apart they may be, and how much faster than it knows.
  slack: 5,
  speedSlack: 4,
  // The same two cost each other's passengers their mood only once in so many seconds, however often a page says so.
  moodPause: 3,
  // More crashes than this in that time are not believed. In a pile-up everybody can hit all five others, and more
  // than once.
  claims: { mostInLimitTime: 15, limitTime: 3 }
};

// A player's bike that lies on the road, and whoever drives into it. Metres, seconds and metres a second.
export const LYING_BIKE = {
  // Its middle is this far beside its wheels, and it is about as wide as it was high.
  across: 0.5,
  halfWidth: 0.5,
  // Slower than this it stops everybody. Faster, the wheels climb over it, and from `fallClosing` on that throws a bike.
  leastClosing: 4,
  fallClosing: 9,
  // Whoever drives over it shoves it on by `share` of their speed, less for their weight, and turns it if they hit it
  // beside its middle. The same one can do that once in `pause`.
  shove: { share: 0.35, most: 3, turn: 0.9, mostTurn: 1.5, pause: 0.5 },
  // How loud its player hears that, from 0 to 1.
  shoveLoudness: 0.6,
  // More shoves than this in that time are not believed, and no driver was further away than they get in `lateTime`.
  claims: { mostInLimitTime: 6, limitTime: 3 },
  lateTime: 0.4,
  // In the last part of the time that it is down it slides out of whatever stands on it, at `clearSpeed`.
  clearTime: 1.2,
  clearSpeed: 2.5
};

// The bang from the modified silencer of a bike, in seconds and metres.
export const BACKFIRE = {
  // After so many in a row it is too hot, and has to cool down from there within `coolingTime`.
  bangs: 3,
  coolingTime: 6,
  pause: 0.28,
  // Share of the heat from which the metal glows.
  glowsFrom: 0.45,
  // How far away people still jump. It takes them up to `slowest` to notice, and between `shortest` and
  // `longest` until their hands are down again.
  startle: {
    reach: 16,
    slowest: 0.22,
    up: 0.14,
    down: 0.45,
    shortest: 1.3,
    longest: 2.4,
    mostTurn: 0.35
  },
  // Up to `most` parked cars this near start their alarm, and tremble as if pushed at `push` metres a second.
  alarm: { reach: 7, most: 2, push: 0.35 },
  // How much the bike itself jumps forward.
  jolt: 0.5
};

// The black cloud that a bang leaves on the road. Metres, seconds and metres a second.
export const SMOKE = {
  // Its middle, behind the middle of the bike, and how far it reaches from there.
  back: 2.7,
  radius: 1.3,
  thickensIn: 0.25,
  lasts: 3,
  // How it is drawn. The first size is that at the pipe, and the others the least and the most in the cloud. Of the
  // `radius` only so much is `filled` with the middles of puffs.
  puffs: {
    most: 144,
    perCloud: 18,
    filled: 0.72,
    height: [0.55, 1.45],
    size: [0.3, 1.1, 2],
    growth: 0.25,
    life: [2.8, 3.5],
    opacity: [0.75, 1],
    shade: [0.05, 0.36],
    arrival: 0.12,
    thinsFrom: 0.62,
    blowRate: 7,
    rise: 0.13,
    spin: 0.5,
    pipeHeight: 0.3,
    aboveRoad: 0.38
  },
  // What still comes out of an auto afterwards.
  wisps: {
    perSecond: 26,
    spread: 0.9,
    height: 1.2,
    back: 0.6,
    rise: 0.7,
    size: [0.4, 0.9, 1.3],
    life: [0.7, 1.1],
    opacity: [0.8, 1]
  },
  // What it does to an auto that drives into it, in a room with teams.
  victim: {
    leastSpeed: 1,
    // It keeps this share of its speed for `time`, but at least `leastTopSpeed`, and is safe for `safeTime` after that.
    speedShare: 2 / 3,
    leastTopSpeed: 5,
    time: 3,
    safeTime: 8,
    // How long it takes to get that slow, and how the soot on the windscreen comes and goes: it starts to clear so long
    // `before` the end and is gone so long `after` it.
    slowingTime: 1,
    soot: { arrival: 0.35, before: 1.1, after: 0.5 }
  }
};

// Smoke when a rickshaw accelerates. Sizes are in metres and speeds in metres a second.
export const EXHAUST = {
  // End of the pipe, from the middle of the rickshaw on the ground.
  pipe: { across: -0.3, height: 0.25, back: 1.42 },
  maxPuffs: 80,
  puffsPerSecond: 40,
  life: 1.5,
  startSize: 0.28,
  endSize: 1.7,
  opacity: 0.6,
  // Share of the full acceleration below which there is no smoke.
  leastEffort: 0.12,
  response: 10,
  blowSpeed: 1.1,
  dragAlong: 0.8,
  riseSpeed: 1.15,
  spread: 1.3,
  airDrag: 1.6
};

// The engine as it sounds. Revs are turns a minute, and speeds are metres a second.
export const ENGINE = {
  idleRevs: 1450,
  // Pulling away from standing still.
  clutchRevs: 2300,
  topRevs: 5000,
  // Speed at which each gear reaches its top revs. It changes into the last one where `topGear` starts,
  // and has a little left at its very fastest.
  gearTopSpeeds: [4.4, 9, 14.4, 17.5],
  // Shares of a gear's top speed: when to change up, and when to go back down to it.
  changeUpAt: 0.9,
  changeDownAt: 0.65,
  shiftTime: 0.14,
  // How hard it pulls to hold top speed, where 1 is accelerating.
  cruiseLoad: 0.55,
  loadResponse: 14,
  revUpResponse: 14,
  revDownResponse: 9
};

// Starting the engine before driving off, in seconds.
export const IGNITION = {
  // Matches the recording, which only fades out after this.
  length: 5.2,
  // Time from one cough of smoke to the next.
  coughGap: 0.65,
  // Thickness of the first and last cough, where 1 is the smoke of accelerating flat out.
  firstCough: 0.9,
  lastCough: 1.7
};

// Spitting gutka. Sizes are in metres, speeds in metres a second and times in seconds.
export const SPIT = {
  // Leaning out, keeping his head there while he spits, and sitting back up.
  leanOutTime: 0.32,
  holdTime: 0.28,
  sitUpTime: 0.4,
  // The stream leaves his mouth hard and then dribbles out.
  streamTime: 0.17,
  drops: 70,
  startSpeed: 3.5,
  endSpeed: 1.3,
  upSpeed: 0.7,
  forwardSpeed: 0.7,
  spread: 0.16,
  thinnest: 0.012,
  thickest: 0.034,
  // How much longer than wide a drop is, for each metre a second it flies.
  stretch: 1.1,
  // How much wider a stain is than its drop.
  splash: 6.5,
  stainLife: 45,
  dryingTime: 6,
  // Enough for three drivers who spit at once.
  maxDrops: 210,
  maxStains: 600
};

// Gutka as a weapon against bikes, in a room with teams. Times are in seconds and distances in metres.
export const GUTKA = {
  // How often a driver can spit before he needs a paan stall, and how near its middle he has to stop there.
  spits: 3,
  refillReach: 5.5,
  // The least time between two spits, a little less than one takes.
  pause: 0.8,
  // After a hit nobody can hit the same biker for so long.
  safeTime: 8,
  // What the server allows between a spit and its hit: the time, and how far apart the two middles are.
  claim: { time: 2, reach: 6.5 },
  // The stain on the view of the biker: how long it stays, with fading out at the end, and how many wipes clear it.
  stain: { time: 7, fadeTime: 2, wipes: 4, wipeTime: 0.16 },
  // Where the mouth of a driver who leans out is, to the right, up and to the front of the middle of his auto.
  mouth: { right: 0.9, up: 1.2, front: 0.4 }
};

// The upper beam, which blinds rivals in a room. Times are in seconds, distances in metres and angles in radians.
export const UPPER_BEAM = {
  // How long one flash lasts, and the least time from its start to the start of the next one.
  time: 0.8,
  pause: 10,
  // So many flashes within `window` blow the bulb, and then it takes `wait` until the next one.
  bulb: { flashes: 3, window: 45, wait: 30 },
  // Whom the light reaches: how far away, and how far to either side of straight ahead.
  reach: 25,
  halfAngle: Math.PI / 12,
  // How far the front, or for the mirrors the back, of a rival may be turned away from the light to still dazzle them.
  facing: Math.PI / 3,
  // How long a rival is blinded and how strongly, from 0 to 1, by where they see the light.
  front: { time: 2, strength: 1 },
  mirrors: { time: 1, strength: 0.8 },
  // After a flash in the eyes nobody can blind the same rival for so long.
  safeTime: 8,
  // The server allows this much less than the waits and the window, because messages do not take equally long.
  slack: 0.5,
  // The glare on the view: how long it takes to fade, and how much weaker it is by day.
  glare: { fadeTime: 0.5, dayShare: 0.65 }
};

// Pixels for each point of the screen. How many there are at first is in QUALITY. When the usual
// frame takes longer than `slowFrame` seconds, twice in a row for so many `frames`, there are `step` fewer,
// down to `least`. The first `settling` frames do not count, because the start always stutters.
export const SHARPNESS = {
  least: 2,
  step: 0.5,
  inRow: 2,
  settling: 240,
  frames: 60,
  slowFrame: 0.024
};

// How much of the street a page draws. The player can choose a value for every option, or one of the presets, and
// client/quality.js chooses a preset for those who do not. `high` is for computers and fast phones, `low` for
// those that would be too slow. Nothing that somebody can hit, or that matters for the rules, depends on this.
export const QUALITY = {
  // Each part of the game only gets the numbers inside, and never the name of a value or a preset.
  options: {
    // Shadows of the sun and the street lamps. Without them there is a soft dark patch below everything.
    shadows: { off: { hasShadows: false }, on: { hasShadows: true } },
    // How everything looks from close by. `full` works out exactly how the sky and the street around light things and
    // show in paint and glass, and has the smallest bumps. The other way is much cheaper and looks nearly the same.
    // The sharpness is how many looks into the picture of a surface a pixel may take where it is seen from low down.
    surfaces: {
      simple: { hasFullSurfaces: false, surfaceSharpness: 2 },
      full: { hasFullSurfaces: true, surfaceSharpness: 8 }
    },
    // Metres to where the haze has hidden everything, and a little more, to where the traffic is drawn.
    view: {
      near: { viewDistance: 140, trafficDistance: 150 },
      medium: { viewDistance: 220, trafficDistance: 230 },
      far: { viewDistance: 320, trafficDistance: 330 }
    },
    // The most pixels for each point of the screen. Phones have small, sharp screens. Some phones count as `usual`.
    sharpness: {
      low: { mostSharpness: { usual: 1.25, phone: 1.25 } },
      medium: { mostSharpness: { usual: 1.5, phone: 2 } },
      high: { mostSharpness: { usual: 2, phone: 3 } }
    },
    // Small things that nobody can hit: litter and dried gutka.
    detail: { less: { hasDecoration: false }, all: { hasDecoration: true } }
  },
  // From the best to the fastest.
  presets: {
    high: {
      shadows: 'on',
      surfaces: 'full',
      view: 'far',
      sharpness: 'high',
      detail: 'all'
    },
    medium: {
      shadows: 'on',
      surfaces: 'full',
      view: 'medium',
      sharpness: 'medium',
      detail: 'less'
    },
    low: {
      shadows: 'off',
      surfaces: 'simple',
      view: 'near',
      sharpness: 'low',
      detail: 'less'
    }
  },
  // The most milliseconds that the graphics chip of a phone may need for the picture of client/speedTest.js to get a
  // preset, and with more than all of them it gets `low`. A Galaxy S8 needs 11 to 17 and shows 7 pictures a second on
  // medium, so medium needs a chip about three times as fast. A GeForce GTX 1650 Ti needs 2. No other phone was measured.
  speedTest: { tries: 4, slowest: { high: 3.5, medium: 5 } },
  // A phone that drove slowly gets the next lower preset the next time: the usual one of so many `frames` took longer than `slowFrame` seconds,
  // `inRow` times. Phones that save their battery show 30 pictures a second, and are not meant.
  slowDrive: { settling: 240, frames: 60, slowFrame: 0.045, inRow: 8 }
};

export const CAMERA = {
  verticalFov: 48,
  near: 0.3,
  distance: 9,
  minDistance: 5,
  maxDistance: 18,
  // What is in the picture. A wide view stretches the screen edges and causes motion sickness, so it is
  // capped. Phones and tablets are small, so there it is narrower, which makes the whole street bigger, and
  // the camera stands closer and lower. It looks `lookDown` metres lower, or the wheels would be cut off.
  usualFrame: { maxHorizontalFov: 72, distanceShare: 1, pitchShare: 1, lookDown: 0 },
  phoneFrame: {
    maxHorizontalFov: 53,
    distanceShare: 0.97,
    pitchShare: 0.74,
    lookDown: 1.45
  },
  pitch: 0.21,
  minPitch: 0.05,
  maxPitch: 1.4,
  lookAhead: 9,
  lookHeight: 1.5,
  followRate: 2.6,
  // How much of the angle between the nose and the way it slides the view leaves out.
  slideShare: 0.5,
  // How far it stands to the right, and how quickly and by how much at most it lags behind sideways.
  beside: 0,
  sideways: { rate: 3, most: 0 },

  // Radians per pixel dragged, and zoom per pixel scrolled.
  dragSensitivity: 0.006,
  zoomSensitivity: 0.001,

  returnDelay: 1.5,
  returnRate: 3,
  returnMinSpeed: 1,

  // The camera moves in when a building is behind it, quickly in and gently back out.
  wallGap: 0.7,
  closestToWall: 3,
  moveInRate: 14,
  moveOutRate: 1.8
};

// The view through the driver's eyes. The lens is wider than the one behind the rickshaw, or the
// cabin would hide the road. Angles of the head are in radians.
export const DRIVER_CAMERA = {
  maxHorizontalFov: 94,
  verticalFov: 62,
  near: 0.12,
  pitch: -0.17,
  dragSensitivity: 0.004,
  mostYaw: 2.3,
  mostPitch: 0.7,
  // How much of the leaning and the bumps of the rickshaw the head goes along with.
  tiltShare: 0.45,
  bumpShare: 0.4,
  returnDelay: 1,
  returnRate: 4,
  returnMinSpeed: 1
};

// The view behind the menus. Angles are in radians and distances in metres.
export const MENU_CAMERA = {
  angle: -0.55,
  sway: 0.16,
  swaySpeed: 0.16,
  distance: 5.6,
  tallDistance: 11,
  height: 1.75,
  lookHeight: 1.15,
  tallLookHeight: -3,
  turnAside: 0.24
};

// Litter and garbage. Lengths are in metres, and pairs are the least and the most.
export const LITTER = {
  seed: 1857,
  // Kept clean before and after the middle of every shop with a real name and every college gate.
  cleanFront: { shop: 6, ownBuilding: 10, gate: 7 },
  // How far beside the main road those clean fronts reach.
  cleanDepth: 25,
  holeRoom: 0.25,
  // Litter gathers in heaps of a few pieces with free kerb between them.
  gutter: { gap: [0.7, 3.8], pieces: [1, 5], offset: [5.55, 6.3], spread: 0.45 },
  // Along the white line, where wheels push it aside.
  roadEdge: { gap: [0.8, 4.5], pieces: [1, 4], offset: [3.6, 5.5], spread: 0.7 },
  footpathWall: { gap: [2, 8], pieces: [1, 3], offset: [8.7, 9.1], spread: 0.4 },
  laneGutter: { gap: [1, 5.5], pieces: [1, 4], fromKerb: [0.1, 0.55], spread: 0.45 },
  laneWall: { gap: [4, 14], pieces: [1, 2], fromKerb: [-0.5, -0.36], spread: 0.3 },
  // Metres to the kerb of a rounded corner.
  cornerRoom: 0.4,
  // The few pieces that wheels have not swept aside yet.
  roadMiddle: { gap: [16, 45], offset: [0.3, 4] },
  treePieces: [4, 8],
  treeReach: [0.55, 2],
  stallPieces: [1, 4],
  snackShopPieces: [7, 12],
  parkedShare: 0.22,
  heapPieces: 16,
  heapReach: [0.6, 1.9],
  stains: {
    kerbGap: [7, 26],
    wallGap: [5, 17],
    lampShare: 0.5,
    // Metres from the camera at which they are left out.
    range: 60,
    // `share` of the corners within `reach` of a street are spat on, up to `height` and as far as
    // the first of `widths` for which there is room. `start` is where the wall begins behind the
    // pillar at its end.
    corners: {
      share: 0.8,
      reach: 5,
      leastWall: 1.5,
      building: { start: 0, widths: [1.5, 1, 0.6], height: 1.5 },
      // Below the top of nearly all of them.
      laneWall: { start: 0.21, widths: [1.4], height: 1.1 }
    }
  },
  // Pieces fade out between these distances from the camera.
  fade: [31, 40],
  // A vehicle drags light pieces along within `reach`, and by at most `push`, once it goes at
  // `fullSpeed` metres per second.
  gust: { reach: 2.6, push: 0.4, lift: 0.09, fullSpeed: 9, mostVehicles: 4 }
};

// Garbage heaps and municipal bins beside the main road.
export const GARBAGE = {
  // How far from the middle of the road they stand, behind the trees and the stalls.
  offset: 8.55,
  heapHalfWidth: 0.6,
  heapHalfLength: 0.85,
  heapHeight: 0.6,
  binHalfWidth: 0.17,
  binHalfLength: 0.42,
  binHeight: 1.1,
  binSpacing: 62,
  // Metres free of litter around a bin that nobody misses.
  cleanAroundBin: 2.5,
  // How far a heap or bin may be moved along the road to find a free place.
  search: 14,
  // The compound wall with a Puneri pati behind one of the heaps. It is turned towards the drivers
  // who come up the road, by `turn` radians, and `offset` is the middle of its painted side.
  wall: {
    offset: 10.4,
    turn: 0.44,
    width: 4.2,
    height: 2.15,
    thickness: 0.22,
    // Length of the plain piece that carries on beside the footpath.
    returnLength: 0.8,
    heapGap: 0.85,
    // No tree hides it from drivers this many metres before it, and an extra lamp lights it.
    view: { before: 16, after: 3 },
    heapView: { before: 6, after: 3 },
    lampBefore: 4
  }
};

// The rubber that sliding rear wheels leave on the road. Lengths are in metres.
export const SKID_MARKS = {
  // How much of a mark each wheel keeps, and for how many seconds. The oldest part fades away.
  length: 60,
  lifetime: 40,
  // Between two points of a mark.
  spacing: 0.12,
  // A wheel that moves further than this in one frame was put somewhere else.
  jump: 2,
  // Over this length a mark starts and ends.
  fade: 0.5,
  // Where a tyre touches the road: its width, and its length, which counts when it slides sideways. Wider than
  // the real ones, or nobody would see the marks while driving.
  autoTyre: { width: 0.17, length: 0.26 },
  bikeTyre: { width: 0.17, length: 0.26 },
  // How much of the road the hardest slide covers, from 0 to 1.
  darkness: 1
};

// How a city bus halts at a stop. Metres and seconds.
export const BUS_STOP = {
  // The kerb before and after the middle of the shelter where nobody parks and no passenger of the players waits: the
  // way of the bus in and out, and its own length.
  kerb: { before: 31, after: 14 },
  // There is no hedge where the bus stands.
  hedge: { before: 10, after: 3 },
  // How long it stands there.
  halt: 5,
  // How far the front door is ahead of the middle of the bus, and what the bus leaves free to the kerb.
  door: 3.95,
  kerbGap: 0.35,
  // How long before its place the driver goes to the lane beside the kerb, and out of that lane to the kerb.
  notice: 70,
  pullIn: 32,
  // How gently it brakes, in metres per second squared, and how firmly it keeps to that.
  braking: 0.9,
  firmness: 3,
  // Its speed while somebody beside it has to get past before it can move over.
  lettingPass: 2.5,
  // It leaves slowly until it is this many metres away from its line beside the kerb.
  leaving: 2.4,
  wayOut: 2.3,
  // It stands once it is this close to its place, and drives past if it would be further than `mostBeside` from the
  // line beside the kerb.
  reach: 0.05,
  mostBeside: 0.7,
  // It gives up if it takes longer than this to get there once it pulls in. Before it leaves, it lets others pass for
  // `patience` seconds, and then pushes its way out.
  longestApproach: 16,
  patience: 8
};

// The paan stalls, small raised kiosks on the footpath. Their middle is `offset` metres from that of the
// road, and `halfWidth` goes from the road to the shops. People are placed as at PEOPLE.stalls.
export const PAAN_STALL = {
  offset: 8,
  halfWidth: 0.6,
  halfLength: 0.78,
  height: 2.5,
  // How high the seller sits above the footpath.
  floor: 0.42,
  seller: { out: -0.22 },
  customers: [{ along: 0.5, out: 0.98, turn: 0.25 }],
  // Metres along the road that these keep free, so that an auto can stop at the kerb.
  rooms: {
    trees: 1.9,
    lamps: 1.5,
    stalls: 2.6,
    hedges: 2.2,
    parkedScooters: 2.4,
    parkedCars: 4
  }
};

// The shelters where buses halt. `offset` is from the middle of the road to the middle of a shelter, and the rest are
// metres from there: `x` to the right for whoever looks at it from the road, and `out` towards the road.
export const BUS_SHELTER = {
  offset: 8,
  halfLength: 2.3,
  // The back with its bench, and the posts in front, which are all that a vehicle can hit.
  back: { out: -0.55, halfWidth: 0.16, height: 2.4 },
  post: { x: 2.12, out: 0.5, halfWidth: 0.06 },
  // Metres along the road that these keep free, from the middle of the shelter.
  rooms: { trees: 3.1, lamps: 2.9, stalls: 4, hedges: 3.6 },
  // How much lower than standing somebody on the bench is.
  benchDrop: 0.4,
  // Everybody who may wait there. `turn` is from facing the road towards where the bus comes from, in radians, and each
  // stop leaves out some of them.
  people: [
    { x: -1.62, out: -0.3, turn: 0.1, does: 'sit' },
    { x: -0.98, out: -0.3, turn: -0.25, does: 'sit' },
    { x: 0.42, out: -0.3, turn: 0.45, does: 'sit' },
    { x: -2.75, out: 0.95, turn: 1.15, does: 'listen' },
    { x: -1.35, out: 1.1, turn: 0.85, does: 'listen' },
    { x: 0.15, out: 0.88, turn: 0.2, does: 'phone' },
    { x: 1.1, out: 1.12, turn: 1.2, does: 'talk' },
    { x: 1.72, out: 0.72, turn: -0.75, does: 'listen' }
  ],
  leftOut: [6, 2]
};

// The light that open shops and the bulbs of stalls throw on the ground in the evening. Metres from
// them to where it ends, and how high it comes from on average. `strength` is how bright it is beside
// the street lamps, and `shopPower` how much of it a metre of shopfront gives.
export const SHOP_LIGHT = {
  reach: 9,
  height: 1.4,
  strength: 5,
  // Between these heights it ends, because the board and the awning are in the way.
  top: [1.9, 3.3],
  // Metres between the spots of light that a shopfront is made of.
  sampleSpacing: 0.8,
  shopPower: 0.8,
  // A famous place with its own building has more wall and less opening.
  famousPower: 0.45,
  bulbPower: 0.7
};
