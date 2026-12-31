import { BUS_SHELTER, TRAFFIC } from '../../shared/config.js';
import { getPlayerSize } from '../../shared/playerSize.js';
import { CAR_FOOTPRINT } from '../../shared/street/carParking.js';
import { SCOOTER_FOOTPRINT } from '../../shared/street/scooterParking.js';
import { HEDGE_LENGTH, TREE_TRUNK_RADIUS } from '../../shared/street/streetLayout.js';
import { lerp } from '../../shared/math.js';
import { getAirHeight, getRestingHeight } from '../../shared/people/fallenPerson.js';
import { getScooterFootprint } from './scooterBody.js';

// What blocks the light of the street lamps, as boxes for lampShadowShape.js. `across` and `along`
// move a box to the right of the middle of a thing and in front of it.
const CAR = [
  { ...CAR_FOOTPRINT, top: 0.95 },
  { halfWidth: 0.7, halfLength: 1.1, along: -0.15, top: 1.45 }
];
const SCOOTER = { halfWidth: 0.24, halfLength: SCOOTER_FOOTPRINT.halfLength, top: 0.95 };
const LYING_SCOOTER_TOP = 0.45;
const RIDER = { halfWidth: 0.26, halfLength: 0.34, along: -0.3, top: 1.65 };
// Somebody or something sits behind the rider of a motorbike.
const MOTORBIKE = [SCOOTER, { ...RIDER, halfLength: 0.55, along: -0.45 }];
const VEHICLES = {
  scooter: [SCOOTER, RIDER],
  delivery: MOTORBIKE,
  bikeTaxi: MOTORBIKE,
  car: CAR,
  tempo: [TRAFFIC.kinds.tempo],
  bus: [TRAFFIC.kinds.bus]
};
const PLAYER_TOP = 1.7;
// The table with folded clothes, the clothes on the rail behind it, and the cloth roof.
const STALL = [
  { halfWidth: 0.5, halfLength: 1, across: 0.05, top: 0.85 },
  { halfWidth: 0.14, halfLength: 1.1, across: -0.6, bottom: 1.2, top: 2.1 },
  { halfWidth: 0.9, halfLength: 1.3, bottom: 2.2, top: 2.4 }
];
// The body of a paan stall, and its roof with the board on top.
const PAAN = [
  { halfWidth: 0.55, halfLength: 0.74, bottom: 0.3, top: 0.95 },
  { halfWidth: 0.05, halfLength: 0.74, across: -0.55, top: 2.2 },
  { halfWidth: 0.72, halfLength: 0.88, bottom: 2.2, top: 2.6 }
];
// The back and the roof of the shelter at a bus stop.
const SHELTER = [
  {
    halfWidth: 0.05,
    halfLength: BUS_SHELTER.halfLength,
    across: BUS_SHELTER.back.out,
    bottom: 0.9,
    top: 1.9
  },
  {
    halfWidth: 0.9,
    halfLength: BUS_SHELTER.halfLength,
    across: 0.05,
    bottom: 2.4,
    top: 2.5
  }
];
const HEDGE = [{ halfWidth: 0.3, halfLength: HEDGE_LENGTH / 2, top: 0.75 }];
const POST = [{ halfWidth: 0.09, halfLength: 0.09, top: 5 }];
const TRUNK_TOP = 3.6;
// Half the width of somebody, from front to back, and from the middle to the head.
const PERSON = { halfWidth: 0.23, halfLength: 0.17, halfHeight: 0.84 };

// Puts the boxes of something in the world, at { x, z, yaw } on ground that is `y` high.
function placeBoxes(boxes, { x, z, yaw }, y) {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return boxes.map(({ across = 0, along = 0, height, ...box }) => ({
    top: height,
    ...box,
    x: x + cos * across - sin * along,
    y,
    z: z - sin * across - cos * along,
    yaw
  }));
}

// Turns something beside the main road to face it.
function faceRoad({ side, yaw, ...place }) {
  return { ...place, yaw: yaw + (side === 'east' ? Math.PI : 0) };
}

// The box around somebody at a `place` from people.js, who stands, falls or lies on the road.
export function describePerson({ height, build }, place, y) {
  const { x, z, fall, visibility = 1 } = place;
  const lean = fall?.lean ?? 0;
  const halfWidth = PERSON.halfWidth * build;
  const thickness = PERSON.halfLength * build;
  const body = PERSON.halfHeight * height;
  const middle = fall
    ? getAirHeight(fall) + getRestingHeight(lean, { height, build })
    : body;
  const halfHeight = lerp(thickness, body, Math.cos(lean));
  const { direction } = fall ?? {};
  return {
    x,
    y,
    z,
    // Somebody who fell lies along the way they were thrown.
    yaw: fall ? Math.atan2(-direction.x, -direction.z) : place.yaw,
    halfWidth,
    halfLength: lerp(thickness, body, Math.sin(lean)),
    bottom: Math.max(0, middle - halfHeight),
    top: middle + halfHeight,
    strength: visibility
  };
}

// Puts the boxes of something at its `spot` on the ground of a map.
const placeOnGround = ({ surfaceHeightAt }, boxes, spot) =>
  placeBoxes(boxes, spot, surfaceHeightAt(spot.x, spot.z));

// The boxes of everything on the main road that nobody can move: trees, posts, hedges and stalls.
export function listFixedThings(map) {
  const { layout } = map;
  const place = (boxes, spot) => placeOnGround(map, boxes, spot);
  return [
    ...layout.trees.flatMap((tree) => {
      const radius = TREE_TRUNK_RADIUS * tree.scale;
      return place([{ halfWidth: radius, halfLength: radius, top: TRUNK_TOP }], tree);
    }),
    ...[...layout.lamps, ...layout.signals].flatMap((post) => place(POST, post)),
    ...layout.hedges.flatMap((hedge) => place(HEDGE, hedge)),
    // They all face the road.
    ...layout.stalls.flatMap((stall) => place(STALL, faceRoad(stall))),
    ...layout.paanStalls.flatMap((stall) => place(PAAN, faceRoad(stall))),
    ...layout.busStops.flatMap((stop) => place(SHELTER, faceRoad(stop)))
  ];
}

// Everything that casts a shadow in the light of the street lamps.
// `getPlacesNear` is the one from people.js.
export function createLampCasters(map, traffic, accidents, getPlacesNear) {
  const { layout, surfaceHeightAt } = map;
  const place = (boxes, spot) => placeOnGround(map, boxes, spot);
  const isNear = ({ x, z }, middle, reach) =>
    Math.hypot(x - middle.x, z - middle.z) < reach;

  const alwaysFixed = listFixedThings(map);
  const parkedCars = layout.parkedCars.map((car) => place(CAR, car));
  // The parked cars that were hit in this session, by their number.
  const movedCars = new Map();
  const parked = layout.parkedScooters.map((scooter) => place([SCOOTER], scooter)[0]);

  // A scooter without riders, as it is drawn: standing, tipping over or lying.
  function describeScooter({ position, rotation, visibility = 1 }) {
    const footprint = getScooterFootprint({ position, rotation });
    // How far its own upward direction still points up.
    const uprightness = Math.abs(1 - 2 * (rotation.x ** 2 + rotation.z ** 2));
    // It is as wide as the body when it stands, and as it is high when it lies.
    const halfWidth = lerp(footprint.halfWidth, SCOOTER.halfWidth, uprightness);
    const top = lerp(LYING_SCOOTER_TOP, SCOOTER.top, uprightness);
    return {
      ...footprint,
      y: surfaceHeightAt(footprint.x, footprint.z),
      halfWidth,
      top,
      strength: visibility
    };
  }

  // Keeps the shadow of a parked scooter below it after it was hit. It takes the same as
  // `moveScooter` in street/parkedScooterView.js.
  function moveScooter({ index, position, rotation }) {
    parked[index] = describeScooter({ position, rotation });
  }

  // Everything that has never moved.
  function getFixed() {
    return [...alwaysFixed, ...parkedCars.flat()];
  }

  // Keeps the shadows below parked cars that were hit, as listed by `getMoved` in parkedCars.js.
  // Returns whether one of them has been taken out of `getFixed` for that.
  function moveCars(moved) {
    const before = movedCars.size;
    for (const car of moved) {
      movedCars.set(car.index, place(CAR, car));
      parkedCars[car.index] = [];
    }
    return movedCars.size > before;
  }

  // Everything that can move within `reach` metres of `middle`. `rickshaw` is the driving state
  // that is drawn, `progress` of the way between two physics steps.
  function getMovingNear(middle, reach, rickshaw, progress) {
    const vehicles = traffic.vehicles
      .filter(({ isAway }) => !isAway)
      .map((vehicle) => ({
        boxes: VEHICLES[vehicle.kind],
        spot: traffic.getPlacement(vehicle, progress)
      }))
      .filter(({ spot }) => isNear(spot, middle, reach));
    const riders = accidents.riders.riders
      .map((person) => ({ person, place: accidents.riders.getPlacement(person) }))
      .filter((rider) => rider.place.visibility > 0);
    return [
      ...place([{ ...getPlayerSize(rickshaw), top: PLAYER_TOP }], rickshaw),
      ...vehicles.flatMap(({ boxes, spot }) => place(boxes, spot)),
      ...[...parked, ...[...movedCars.values()].flat()].filter((thing) =>
        isNear(thing, middle, reach)
      ),
      ...accidents.scooters.getPlaces(progress).map(describeScooter),
      ...[...getPlacesNear(middle, reach), ...riders].map(({ person, place: spot }) =>
        describePerson(person, spot, surfaceHeightAt(spot.x, spot.z))
      )
    ];
  }

  return { getFixed, getMovingNear, moveScooter, moveCars };
}
