import * as THREE from 'three';
import { box, loft } from '../../../geometry.js';
import { pole } from '../../../world/street/pole.js';
import { BACK, CORNER } from './frontLine.js';
import { createWindow, getStain, placePart, shade } from './oldWall.js';

const DEGREE = Math.PI / 180;
// The round part upstairs stands a little behind the sign. Turns are 0 towards FC Road and 90 degrees towards the side
// street. It carries on behind the tiled roof on the left.
const RADIUS = 4;
const FROM = -46 * DEGREE;
const TO = 112 * DEGREE;
const FOOT = 4;
const WALL_TOP = 7.3;
const STAINS = { top: WALL_TOP, foot: 4.4 };
const CORNICE = [
  [0.05, 7.76],
  [0.4, 7.72],
  [0.4, 7.62],
  [0.3, 7.56],
  [0.24, 7.47],
  [0.12, 7.42],
  [0.1, 7.32],
  [0, 7.28]
];
const LEDGE = [
  [0, 6.72],
  [0.13, 6.7],
  [0.13, 6.63],
  [0.05, 6.58],
  [0, 6.56]
];
const PARAPET = { panels: 11, foot: 7.95, top: 8.58, radius: 4.06, thickness: 0.15 };
const ARCHES = { count: 4, width: 0.115, spacing: 0.185, bottom: 0.09, height: 0.36 };
const BALCONY = {
  turn: 45 * DEGREE,
  half: 21 * DEGREE,
  floor: 4.52,
  rail: 5.42,
  out: 0.62
};
const WINDOW_TURNS = [-17, 7, 83].map((turn) => turn * DEGREE);

// A point on the tower, `out` metres in front of its wall.
function getPoint(turn, out, y) {
  const radius = RADIUS + out;
  return [CORNER.x + Math.sin(turn) * radius, y, CORNER.z + Math.cos(turn) * radius];
}

// Puts something modelled at the origin, facing +z, on the wall.
function placeOnTower(geometry, turn, out = 0) {
  const [x, , z] = getPoint(turn, out, 0);
  return geometry.rotateY(turn).translate(x, 0, z);
}

// So many turns, evenly from one to the other.
const spread = (from, to, count) =>
  Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));

// A strip round the tower through [out, y] points, with a sharp edge at each of them.
function createRing(profile, { from = FROM, to = TO, steps = 34 } = {}) {
  const turns = spread(from, to, steps + 1);
  const createRow = ([out, y]) => turns.map((turn) => getPoint(turn, out, y));
  return profile
    .slice(1)
    .map((lower, i) => loft([createRow(profile[i]), createRow(lower)]));
}

const getTurn = ({ x, z }) => Math.atan2(x - CORNER.x, z - CORNER.z);

// Soot and rain on whatever is part of the tower's plaster.
const stain = (geometry) =>
  shade(geometry, (point) => getStain(getTurn(point) * RADIUS + 5, point.y, STAINS));
// The top of the parapet is black with old moss.
const blacken = (geometry) =>
  shade(
    geometry,
    (point) =>
      getStain(getTurn(point) * RADIUS + 5, point.y - 1.4, STAINS) *
      (point.y > 8.5 ? 0.5 : 0.8)
  );

// The curved wall in small pieces, for the stains.
function createWall() {
  const turns = spread(FROM, TO, 65);
  const heights = spread(WALL_TOP, FOOT, 16);
  return stain(loft(heights.map((y) => turns.map((turn) => getPoint(turn, 0, y)))));
}

// A piece of the stone balustrade with a row of round-headed openings.
function createParapetPanel(width) {
  const { foot, top, thickness } = PARAPET;
  const height = top - foot;
  const half = width / 2;
  const outline = [
    [-half, 0],
    [half, 0],
    [half, height],
    [-half, height]
  ];
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const { count, width: opening, spacing, bottom, height: rise } = ARCHES;
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * spacing;
    const arch = new THREE.Path();
    arch.moveTo(x - opening / 2, bottom);
    arch.lineTo(x - opening / 2, bottom + rise);
    arch.absarc(x, bottom + rise, opening / 2, Math.PI, 0, true);
    arch.lineTo(x + opening / 2, bottom);
    shape.holes.push(arch);
  }
  return new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 4
  }).translate(0, foot, -thickness / 2);
}

// The balustrade on top: openings between square posts with a sunk diamond, and a heavy rail.
function createParapet() {
  const { panels, foot, top, radius, thickness } = PARAPET;
  const out = radius - RADIUS;
  const posts = spread(FROM, TO, panels + 1);
  const step = (TO - FROM) / panels;
  const width = 2 * radius * Math.sin(step / 2);
  const height = top - foot;
  return {
    trim: [
      ...posts
        .slice(1)
        .map((turn) =>
          placeOnTower(createParapetPanel(width), turn - step / 2, out - 0.02)
        ),
      ...posts.map((turn) =>
        placeOnTower(
          box(0.2, height + 0.02, thickness + 0.1, 0, foot + height / 2, 0),
          turn,
          out
        )
      ),
      ...createRing([
        [out - 0.14, foot],
        [out + 0.12, foot],
        [out + 0.12, foot - 0.2]
      ]),
      ...createRing([
        [out - 0.17, top + 0.15],
        [out + 0.17, top + 0.15],
        [out + 0.17, top + 0.03],
        [out + 0.09, top],
        [out - 0.14, top]
      ])
    ].map(blacken),
    hole: posts.map((turn) =>
      placeOnTower(
        new THREE.PlaneGeometry(0.1, 0.1)
          .rotateZ(Math.PI / 4)
          .scale(0.8, 1.6, 1)
          .translate(0, foot + height / 2, thickness / 2 + 0.053),
        turn,
        out
      )
    )
  };
}

// Plaster frames with a flower between the ledge and the cornice, and little blocks under the cornice.
function createOrnaments() {
  const panels = 9;
  const step = (TO - FROM) / panels;
  const blocks = 38;
  const createFrame = () => [
    ...[-1, 1].map((side) => box(0.05, 0.34, 0.05, side * 0.42, 7, 0.02)),
    ...[-1, 1].map((side) => box(0.89, 0.05, 0.05, 0, 7 + side * 0.17, 0.02)),
    new THREE.OctahedronGeometry(0.1).scale(1.5, 0.9, 0.45).translate(0, 7, 0.02),
    ...[-1, 1].map((side) =>
      new THREE.OctahedronGeometry(0.06)
        .scale(1.6, 0.8, 0.5)
        .translate(side * 0.22, 7, 0.015)
    )
  ];
  return [
    ...spread(FROM + step / 2, TO - step / 2, panels).flatMap((turn) =>
      createFrame().map((shape) => placeOnTower(shape, turn))
    ),
    ...spread(FROM + 0.03, TO - 0.03, blocks).map((turn) =>
      placeOnTower(box(0.12, 0.09, 0.16, 0, 7.37, 0.14), turn)
    )
  ].map(stain);
}

// The ironwork of the balcony: rails, bars, a row of rings and scrolls between the bars.
function createIronwork({ from, to }) {
  const { floor, rail, out } = BALCONY;
  const corners = spread(from, to, 11);
  // A thin rod along the front, and back to the wall on both sides.
  const createRail = (y, radius) => {
    const points = [
      getPoint(from, 0, y),
      ...corners.map((turn) => getPoint(turn, out, y)),
      getPoint(to, 0, y)
    ];
    return points.slice(1).map((point, i) => pole(points[i], point, radius));
  };
  const bars = spread(from, to, 27);
  const half = (bars[1] - bars[0]) / 2;
  const between = bars.slice(1).map((turn) => turn - half);
  const ring = (radius, y, stretch, sides) =>
    new THREE.TorusGeometry(radius, 0.0085, 3, sides)
      .scale(stretch, 1 / stretch, 1)
      .translate(0, y, 0);
  return [
    ...createRail(rail, 0.022),
    ...createRail(rail - 0.2, 0.011),
    ...createRail(floor + 0.1, 0.014),
    ...bars.map((turn) =>
      pole(getPoint(turn, out, floor), getPoint(turn, out, rail), 0.009)
    ),
    ...[from, to].flatMap((turn) =>
      [0.15, 0.3, 0.45].map((beside) =>
        pole(getPoint(turn, beside, floor), getPoint(turn, beside, rail), 0.009)
      )
    ),
    ...between.map((turn) => placeOnTower(ring(0.047, rail - 0.1, 1, 6), turn, out)),
    ...bars
      .filter((_, i) => i % 2 === 1)
      .map((turn) => placeOnTower(ring(0.09, floor + 0.36, 0.75, 10), turn, out))
  ];
}

// Old corrugated sheets over the balcony, seen from above and from below.
function createCanopy(turn, half) {
  const waves = 34;
  const createRow = (out, y) =>
    spread(turn - half, turn + half, waves * 2 + 1).map((at, i) =>
      getPoint(at, out, y + (i % 2 === 0 ? 0.018 : -0.018))
    );
  return {
    tin: [
      loft([createRow(0, 6.55), createRow(0.98, 6.3)]),
      loft([createRow(0.98, 6.288), createRow(0, 6.538)])
    ]
  };
}

// The small balcony at the corner: a slab, curved ironwork, two posts and a tin roof over the double door.
function createBalcony() {
  const { turn, half, floor, out } = BALCONY;
  const arc = { from: turn - half, to: turn + half, steps: 10 };
  const height = 1.86;
  const door = createWindow({ width: 1.15, height, slats: 13, open: 0.12 });
  return [
    {
      trim: createRing(
        [
          [0, floor],
          [out + 0.08, floor],
          [out + 0.08, floor - 0.14],
          [0, floor - 0.2]
        ],
        arc
      ),
      iron: createIronwork(arc),
      post: [arc.from, arc.to].map((at) =>
        pole(getPoint(at, out - 0.02, floor), getPoint(at, out - 0.02, 6.38), 0.035)
      )
    },
    placePart(door, (shape) =>
      placeOnTower(shape.translate(0, floor + height / 2 + 0.06, 0), turn)
    ),
    createCanopy(turn, half + 3 * DEGREE)
  ];
}

// The flat roof behind the balustrade.
function createRoof() {
  const outline = spread(FROM, TO, 21).map((turn) => {
    const [x, , z] = getPoint(turn, 0.05, 0);
    return new THREE.Vector2(x, -z);
  });
  const roof = new THREE.ShapeGeometry(
    new THREE.Shape([...outline, new THREE.Vector2(-0.4, -BACK)])
  );
  // The outline runs clockwise from above, so the roof has to be turned to face up.
  roof.rotateX(-Math.PI / 2).translate(0, 7.75, 0);
  return roof;
}

// Rain pipe, and the cables that everybody has nailed to the wall.
function createPipes() {
  const at = 101 * DEGREE;
  // They lie on the ledge and hang down a little between their nails.
  const createCable = (out, sag) => {
    const points = spread(FROM, at, 29).map((turn, i) =>
      getPoint(turn, out, 6.78 - (i % 4 === 0 ? 0 : sag))
    );
    points.push(getPoint(at, out, 4.4));
    return points.slice(1).map((point, i) => pole(points[i], point, 0.011));
  };
  return {
    pipe: [
      pole(getPoint(at, 0.07, FOOT), getPoint(at, 0.07, WALL_TOP), 0.05),
      ...[4.9, 6.2].map((y) => placeOnTower(box(0.16, 0.05, 0.1, 0, y, 0.05), at))
    ],
    iron: [...createCable(0.15, 0.03), ...createCable(0.17, 0.055)]
  };
}

// The round corner house upstairs, whose dirty plaster is `stucco` and everything else on it `fittings`.
export function createTower() {
  const windows = WINDOW_TURNS.map((turn, i) =>
    placePart(
      createWindow({ width: 0.92, height: 1.62, open: i === 1 ? 0.22 : 0.04 }),
      (shape) => placeOnTower(shape.translate(0, 5.5, 0), turn)
    )
  );
  const parts = [...createBalcony(), ...windows, createPipes()];
  const { trim: balustrade, hole } = createParapet();
  return {
    stucco: [
      {
        plaster: [createWall(), stain(createRoof())],
        trim: [
          ...createRing(CORNICE).map(stain),
          ...createRing(LEDGE).map(stain),
          ...createOrnaments(),
          ...balustrade,
          ...parts.flatMap(({ trim = [] }) => trim)
        ]
      }
    ],
    fittings: [{ hole }, ...parts.map((part) => ({ ...part, trim: [] }))]
  };
}
