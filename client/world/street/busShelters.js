import * as THREE from 'three';
import { BUS_SHELTER, STREET } from '../../../shared/config.js';
import { box } from '../../geometry.js';
import { createLampLight } from './litRooms/lampLight.js';
import { getRoomMaterials, mergeLit } from './litRooms/litSurface.js';
import { createGrid, tallBox } from './litRooms/roomShapes.js';
import { faceRoad } from './stalls.js';

const SIDES = [-1, 1];
// Everything here is in metres on the footpath, seen from the road: x runs to the right and z comes towards the road.
const ROOF = { halfLength: 2.42, back: -0.85, front: 0.95, high: 2.58, low: 2.42 };
const FOLDS = 34;
const FOLD_DEPTH = 0.035;
const BACK_Z = BUS_SHELTER.back.out;
const POST_X = BUS_SHELTER.post.x;
const BENCH = { from: -1.95, to: 0.85, y: 0.47, z: -0.27 };
const BOARD = { width: 2.72, height: 0.68, y: 2.86 };
const END_BOARD = { width: 1.2, height: 0.3, x: 2.2, y: 2.12 };
const SIGN_COLOUR = '#27465c';
// Tube lamps under the roof, of which one has seen better days.
const TUBES = [
  { x: -1.1, y: 2.36, z: 0.1, power: 0.46 },
  { x: 1.1, y: 2.36, z: 0.1, power: 0.24 }
];
const TUBE_COLOUR = [0.95, 0.92, 0.8];
const GROUND_LIGHT = 0.7;

const SHELTER_LIGHT = {
  getLampLight: createLampLight(TUBES.map((tube) => ({ ...tube, colour: TUBE_COLOUR }))),
  getDayShare: () => 1
};

// Height of the underside of the roof, which leads the rain to the back.
const getRoofY = (z) =>
  ROOF.low + ((ROOF.high - ROOF.low) * (z - ROOF.back)) / (ROOF.front - ROOF.back);

// Folded sheet metal, seen from above and from below.
function createRoof() {
  const width = ROOF.halfLength * 2;
  const depth = ROOF.front - ROOF.back;
  const fold = width / FOLDS;
  // One piece from the back to the front, because a fold is straight.
  const createSheet = (isTop) => {
    return Array.from({ length: FOLDS }, (_, i) => {
      const heights = [i % 2, (i + 1) % 2].map((up) => up * FOLD_DEPTH);
      return createGrid({ width: fold, height: depth, size: depth }, (across, up) => {
        const share = across / fold;
        const lift = heights[0] + (heights[1] - heights[0]) * share + (isTop ? 0.006 : 0);
        const z = isTop ? ROOF.front - up : ROOF.back + up;
        return [-width / 2 + i * fold + across, getRoofY(z) + lift, z];
      });
    });
  };
  return {
    stopSheet: [...createSheet(true), ...createSheet(false)],
    stopPaint: [
      box(width, 0.09, 0.035, 0, ROOF.high + 0.01, ROOF.front),
      box(width, 0.07, 0.035, 0, ROOF.low + 0.01, ROOF.back),
      ...SIDES.map((side) =>
        box(0.05, 0.06, depth, 0, 0, 0)
          .rotateX(-Math.atan2(ROOF.high - ROOF.low, depth))
          .translate(side * POST_X, (ROOF.high + ROOF.low) / 2 - 0.05, 0.05)
      )
    ]
  };
}

// Three posts at the back, two in front, and the feet that hold them in the paving.
function createPosts() {
  const back = [-POST_X, 0, POST_X].map((x) => ({ x, z: BACK_Z - 0.03 }));
  const front = SIDES.map((side) => ({ x: side * POST_X, z: BUS_SHELTER.post.out }));
  const posts = [...back, ...front];
  return {
    stopPaint: posts.map(({ x, z }) => {
      const height = getRoofY(z) - 0.04;
      return tallBox(0.075, height, 0.075, x, height / 2, z);
    }),
    concrete: posts.map(({ x, z }) => box(0.24, 0.05, 0.24, x, 0.025, z)),
    stopSteel: posts.map(({ x, z }) => box(0.15, 0.02, 0.15, x, 0.06, z))
  };
}

// The back up to the shoulders with old bills on it, and the board with the routes at one end.
function createBack() {
  const z = BACK_Z;
  const left = POST_X / 2;
  const sheet = (x) =>
    createGrid({ width: POST_X - 0.12, height: 1.02, size: 0.5 }, (across, up) => [
      x - POST_X / 2 + 0.06 + across,
      0.88 + up,
      z
    ]);
  return {
    stopSheet: [
      sheet(-left),
      sheet(left),
      box(POST_X * 2 - 0.1, 1.02, 0.012, 0, 1.39, z - 0.012)
    ],
    stopPaint: [0.86, 1.92].map((y) => box(POST_X * 2, 0.045, 0.05, 0, y, z)),
    bills: [
      new THREE.PlaneGeometry(0.86, 0.78).translate(-1.35, 1.36, z + 0.012),
      // Upside down, so that nobody sees the same bills twice.
      new THREE.PlaneGeometry(0.62, 0.66)
        .rotateZ(Math.PI + 0.03)
        .translate(0.42, 1.4, z + 0.012)
    ],
    routes: [new THREE.PlaneGeometry(0.86, 0.86).translate(1.5, 1.42, z + 0.055)],
    stopSteel: [box(0.92, 0.92, 0.03, 1.5, 1.42, z + 0.035)]
  };
}

// A bench of steel slats on three legs, polished by everybody who ever waited.
function createBench() {
  const { from, to, y, z } = BENCH;
  const length = to - from;
  const middle = (from + to) / 2;
  const legs = [from + 0.25, middle, to - 0.25];
  return {
    steel: [-0.15, -0.05, 0.05, 0.15].map((along) =>
      box(length, 0.025, 0.075, middle, y, z + along)
    ),
    stopPaint: legs.flatMap((x) => [
      box(0.05, y - 0.02, 0.05, x, (y - 0.02) / 2, z),
      box(0.05, 0.04, 0.36, x, y - 0.03, z),
      box(0.16, 0.02, 0.26, x, 0.01, z)
    ])
  };
}

// The frames behind the boards with the name. createBusStopSigns has their fronts.
function createBoardFrames() {
  return {
    stopPaint: [
      box(BOARD.width + 0.06, BOARD.height + 0.06, 0.04, 0, BOARD.y + 0.06, 0.88),
      ...[-0.9, 0.9].map((x) => box(0.04, 0.16, 0.04, x, 2.56, 0.88)),
      ...SIDES.map((side) =>
        box(
          0.05,
          END_BOARD.height + 0.05,
          END_BOARD.width + 0.05,
          side * END_BOARD.x,
          END_BOARD.y,
          0.02
        )
      )
    ]
  };
}

// The tubes in their fittings.
function createTubes() {
  return {
    strip: [box(1.1, 0.035, 0.035, TUBES[0].x, TUBES[0].y, TUBES[0].z)],
    dimStrip: [box(1.1, 0.035, 0.035, TUBES[1].x, TUBES[1].y, TUBES[1].z)],
    stopSteel: TUBES.map(({ x, y, z }) => box(1.2, 0.05, 0.08, x, y + 0.045, z))
  };
}

// The shelters of all bus stops, as placed by placeBusStops: folded roofs on steel posts, a bench, the routes and lamps.
export function createBusShelters(stops) {
  const group = new THREE.Group();
  if (stops.length === 0) return group;
  const parts = [
    createRoof(),
    createPosts(),
    createBack(),
    createBench(),
    createBoardFrames(),
    createTubes()
  ];
  const { geometry, material } = mergeLit(getRoomMaterials().shell, parts, SHELTER_LIGHT);
  for (const stop of stops) {
    const { x, z, yaw } = toShelter(stop);
    const shelter = new THREE.Mesh(geometry, material);
    shelter.position.set(x, STREET.footpathHeight, z);
    shelter.rotation.y = yaw;
    group.add(shelter);
  }
  group.userData.groundLights = stops.map(({ x, z }) => ({
    x,
    z,
    power: GROUND_LIGHT,
    warmth: 0.4
  }));
  return group;
}

// The place of a shelter turned so that its +z faces the road.
function toShelter(stop) {
  const [{ x, z, yaw }] = faceRoad([stop]);
  return { x, z, yaw: yaw + Math.PI / 2 };
}

// The boards with the name for signs.js: a large one over the roof, and one at each end for drivers and those who
// come along the footpath.
export function createBusStopSigns(stops) {
  return stops.flatMap((stop) => {
    const { x, z, yaw } = toShelter(stop);
    const place = (across, height, along) => ({
      x: x + Math.cos(yaw) * across + Math.sin(yaw) * along,
      y: STREET.footpathHeight + height,
      z: z - Math.sin(yaw) * across + Math.cos(yaw) * along
    });
    const sign = { name: stop.name, marathi: stop.marathi, colour: SIGN_COLOUR };
    return [
      { ...sign, ...place(0, BOARD.y + 0.06, 0.905), yaw, width: BOARD.width },
      ...SIDES.map((side) => ({
        ...sign,
        ...place(side * (END_BOARD.x + 0.03), END_BOARD.y, 0.02),
        yaw: yaw + (side * Math.PI) / 2,
        width: END_BOARD.width
      }))
    ];
  });
}
