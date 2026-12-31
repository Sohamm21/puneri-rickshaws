import { box } from '../../../geometry.js';
import { BAND, createStrip, FLOOR, FRONT_LENGTH, placeOnFront } from './frontLine.js';

// Metres along the front to the middle of each pillar.
const PILLARS = [0.24, 3.4, 6.6, 9.6, 12.2, 14.8, 17.8];
const PILLAR = { width: 0.4, depth: 0.42, outset: -0.12 };
// The folded doors: two leaves on each side of an opening, which stand out from the wall in the shape of a V.
const LEAF = { width: 0.43, bottom: 0.31, top: 2.4, thickness: 0.045, lean: 1.12 };
const RAILS = [0.36, 0.98, 1.68, 2.34];
const TRANSOM = 2.46;

// Wooden post with a foot, a head and a sunk panel.
function createPillar(along) {
  const { width, depth, outset } = PILLAR;
  const place = (geometry) => placeOnFront(geometry, along, outset);
  const height = BAND.bottom;
  const front = depth / 2;
  return {
    red: [
      box(width - 0.06, height, depth - 0.06, 0, height / 2, 0),
      box(width, 0.42, depth, 0, 0.21, 0),
      box(width, 0.1, depth, 0, TRANSOM, 0),
      box(width, 0.08, depth, 0, height - 0.04, 0),
      ...[-1, 1].map((side) =>
        box(0.06, 2, 0.04, side * (width / 2 - 0.03), 1.42, front - 0.02)
      )
    ].map(place),
    redField: [place(box(width - 0.18, 1.7, 0.02, 0, 1.42, front - 0.025))]
  };
}

// One leaf of a panelled door, hinged at x = 0 and reaching to the right.
function createLeaf() {
  const { width, bottom, top, thickness } = LEAF;
  const middle = width / 2;
  const stile = 0.07;
  const height = top - bottom;
  const panels = RAILS.slice(1).map((y, i) => ({
    y: (y + RAILS[i]) / 2,
    height: y - RAILS[i] - 0.1
  }));
  return {
    red: [
      ...[stile / 2, width - stile / 2].map((x) =>
        box(stile, height, thickness, x, (top + bottom) / 2, 0)
      ),
      ...RAILS.map((y) => box(width - stile * 2, 0.1, thickness, middle, y, 0))
    ],
    redPanel: panels.map((panel) =>
      box(width - stile * 2, panel.height, 0.012, middle, panel.y, 0)
    ),
    redField: panels.map((panel) =>
      box(width - stile * 2 - 0.09, panel.height - 0.1, 0.03, middle, panel.y, 0)
    ),
    steel: [box(0.02, 0.2, thickness + 0.03, width - 0.035, 1.32, 0)]
  };
}

// The two leaves beside a pillar, on its right side for 1 or its left side for -1.
function createFoldedDoor(along, side) {
  const { width, lean } = LEAF;
  const across = PILLAR.width / 2 + 0.03;
  const tip = { x: across + Math.cos(lean) * width, z: 0.08 + Math.sin(lean) * width };
  const parts = {};
  const add = (turn, x, z) => {
    for (const [name, geometries] of Object.entries(createLeaf())) {
      parts[name] ??= [];
      for (const geometry of geometries) {
        // The leaves on the left side are turned, not mirrored, or their faces would look inwards.
        geometry.rotateY(side > 0 ? -turn : Math.PI + turn).translate(side * x, 0, z);
        parts[name].push(placeOnFront(geometry, along, 0));
      }
    }
  };
  add(lean, across, 0.08);
  add(-lean, tip.x + 0.03, tip.z);
  return parts;
}

// Iron bars over the doors, where the light and the steam get out.
function createGrille(from, to) {
  const middle = (from + to) / 2;
  const width = to - from - PILLAR.width;
  const place = (geometry) => placeOnFront(geometry, middle, -0.12);
  const bars = Math.round(width / 0.17);
  const height = BAND.bottom - TRANSOM;
  return {
    red: [place(box(width, 0.09, 0.14, 0, TRANSOM, 0))],
    grille: [
      place(box(width, 0.02, 0.02, 0, TRANSOM + height * 0.55, 0)),
      ...Array.from({ length: bars }, (_, i) =>
        place(
          box(
            0.018,
            height,
            0.018,
            ((i + 0.5) / bars - 0.5) * width,
            TRANSOM + height / 2,
            0
          )
        )
      )
    ]
  };
}

// The worn stone step along the whole front, with a red edge.
function createStep() {
  return {
    step: [
      createStrip(
        [
          { y: FLOOR, outset: -1 },
          { y: FLOOR, outset: -0.45 },
          { y: FLOOR, outset: 0.06 }
        ],
        { step: 0.6 }
      ),
      createStrip(
        [
          { y: 0.13, outset: 0.06 },
          { y: 0.13, outset: 0.2 }
        ],
        { step: 0.6 }
      )
    ],
    stepEdge: [
      createStrip(
        [
          { y: FLOOR, outset: 0.06 },
          { y: 0.13, outset: 0.06 }
        ],
        { step: 0.6 }
      ),
      createStrip(
        [
          { y: 0.13, outset: 0.2 },
          { y: 0, outset: 0.2 }
        ],
        { step: 0.6 }
      )
    ]
  };
}

// The step, the pillars and the open red doors between them.
export function createGroundFloor() {
  const doors = PILLARS.flatMap((along) => [
    ...(along + 1 < FRONT_LENGTH ? [createFoldedDoor(along, 1)] : []),
    ...(along > 1 ? [createFoldedDoor(along, -1)] : [])
  ]);
  const grilles = PILLARS.slice(1).map((to, i) => createGrille(PILLARS[i], to));
  return [createStep(), ...PILLARS.map(createPillar), ...doors, ...grilles];
}
