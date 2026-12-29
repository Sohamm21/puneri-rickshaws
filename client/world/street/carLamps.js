import {
  connectRows,
  createMesh,
  createPair,
  createPlacer,
  spreadPoints
} from './carBuild.js';
import { roundCorners } from './paintBoard.js';

// Height at which the metres round the corners of a car are measured.
const RULER_HEIGHT = 0.6;
// The glass from its edge to its middle, as [size of the outline, metres off the bodywork].
const DOME = {
  near: [
    [1, 0.009],
    [0.93, 0.0165],
    [0.6, 0.0225],
    [0, 0.0245]
  ],
  middle: [
    [1, 0.012],
    [0.55, 0.022],
    [0, 0.023]
  ],
  far: [
    [1, 0.02],
    [0, 0.024]
  ]
};
const EDGE_POINTS = { near: 24, middle: 10, far: 7 };
// How far the edge of the glass goes into the bodywork.
const ROOT = -0.02;
// Glows sit this far off the bodywork: where the bulb is, just behind the glass.
const GLOW_LIFT = 0;

const add = (total, value) => total + value;

// The middle of an outline.
function findMiddle(points) {
  return [0, 1].map(
    (axis) => points.map((point) => point[axis]).reduce(add) / points.length
  );
}

// Finds places on the nose or tail by [metres round the corner, height].
export function createLampPlacer({ surface, relief }, isRear) {
  const place = createPlacer(surface, relief);
  const findColumn = surface.createCornerRuler(RULER_HEIGHT, isRear);
  return ([round, y], lift) => place(findColumn(round), y, lift);
}

// The domed glass of one lamp on the right side, which stands out of the bodywork.
export function createLamp(body, name, { outline, radius }, detail) {
  const isRear = name === 'tailLamp';
  const place = createLampPlacer(body, isRear);
  const edge = spreadPoints(roundCorners(outline, radius), EDGE_POINTS[detail]);
  const middle = findMiddle(edge);
  // The nose and the tail are seen from opposite sides.
  const flip = (index) => (isRear ? index.reverse() : index);
  const toUvs = (points) => points.map(([round, y]) => body.atlas.getUv(name, round, y));
  const closed = [...edge, edge[0]];
  const dome = DOME[detail];
  const rings = dome.map(([size]) =>
    closed.map((point) =>
      point.map((v, axis) => middle[axis] + (v - middle[axis]) * size)
    )
  );
  const glass = createMesh(
    rings.flatMap((ring, i) => ring.map((point) => place(point, dome[i][1]))),
    flip(connectRows(rings.length, closed.length)),
    toUvs(rings.flat())
  );
  if (detail === 'far') return [glass];
  const wall = createMesh(
    [ROOT, dome[0][1]].flatMap((lift) => closed.map((point) => place(point, lift))),
    flip(connectRows(2, closed.length)),
    toUvs([...closed, ...closed])
  );
  return [glass, wall];
}

// All lamps of a car, as parts by the name of their finish.
export function createLamps(body, detail) {
  const { front, rear } = body;
  const createBoth = (name, design) =>
    createLamp(body, name, design, detail).flatMap(createPair);
  return {
    lamp: Object.entries(front.lamps).flatMap(([name, design]) =>
      createBoth(name, design)
    ),
    tailLamp: createBoth('tailLamp', rear.lamp)
  };
}

// The middle of the part of an outline that lies within the lamp, near enough for a glow.
function findPartMiddle(part, { outline }) {
  const limits = [0, 1].map((axis) => {
    const values = outline.map((point) => point[axis]);
    return [Math.min(...values), Math.max(...values)];
  });
  const [across, up] = limits.map(([least, most], axis) => {
    const values = part.map((point) => Math.min(most, Math.max(least, point[axis])));
    return (Math.min(...values) + Math.max(...values)) / 2;
  });
  return [across, up];
}

// Where the lamps of a car shine, for vehicleLamps.js.
export function findCarLamps(body) {
  const { front, rear } = body;
  const [placeFront, placeRear] = [false, true].map((isRear) =>
    createLampPlacer(body, isRear)
  );
  const onBothSides = ([x, y, z]) => [
    [-x, y, z],
    [x, y, z]
  ];
  const lampWithAmber = Object.values(front.lamps).find(({ amber }) => amber);
  const amber = [
    placeFront(findPartMiddle(lampWithAmber.amber, lampWithAmber), GLOW_LIFT),
    placeRear(findPartMiddle(rear.lamp.amber, rear.lamp), GLOW_LIFT)
  ];
  return {
    indicators: amber.flatMap(onBothSides),
    front: onBothSides(placeFront(front.lamps.headLamp.bowls[0].at, GLOW_LIFT)),
    rear: onBothSides(placeRear(findPartMiddle(rear.lamp.brake, rear.lamp), GLOW_LIFT))
  };
}
