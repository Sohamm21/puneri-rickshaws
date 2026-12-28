import * as THREE from 'three';
import { HEDGE_LENGTH } from '../../../shared/street/streetLayout.js';
import { box, mergeColoured, sphere } from '../../geometry.js';
import {
  bar,
  createSignFace,
  createTiledRoof
} from '../../world/street/landmarkParts.js';
import { pole } from '../../world/street/pole.js';

// Everything here is in metres, seen from the road: x runs to the right along the front wall, z
// comes towards the road and the middle of the wall is at 0.
const SIDES = [-1, 1];
const WALL = { halfWidth: 6.95, depth: 8.6, top: 4.75 };
// The entrance porch on the left, under its clipped gable.
const PORCH = {
  x: -3.4,
  front: 1.3,
  bottom: 2.85,
  top: 5.2,
  halfWidth: 3,
  halfTop: 1.05
};
// The tiled roof over the windows, from the wall down to its eave.
const EAVE = { from: -0.5, to: 7.1, high: 3.95, low: 3.05, front: 1.35 };
const AWNING = { back: 1.32, front: 2.45, high: 2.84, low: 2.3, scallops: 13 };
const FENCE = { z: 2.25, wall: 0.55, top: 1.2 };
const GATE_POSTS = [-1.45, 1.45].map((x) => PORCH.x + x);
const WINDOWS = { from: 0.35, to: 6.65, bottom: 1.15, middle: 1.85, top: 2.6, bays: 4 };
const HEDGE_Z = 2.65;

const COLOURS = {
  cream: 0xe6dcae,
  white: 0xe9e8e1,
  trim: 0xbfc7cf,
  marble: 0xe4ddcf,
  granite: 0x35342f,
  dark: 0x14120f,
  hole: 0x4a442f,
  wood: 0x8a4218,
  glass: 0x222b2d,
  iron: 0x17181a,
  carpet: 0xa81526,
  stone: 0x6b6a58
};
const SIGN_GREEN = '#0f5a3c';
const SIGN_WHITE = '#e9e8e1';

// Corners of the gable, going round from the bottom left.
function getGableOutline({ x, bottom, top, halfWidth, halfTop }) {
  return [
    [x - halfWidth, bottom],
    [x + halfWidth, bottom],
    [x + halfTop, top],
    [x - halfTop, top]
  ];
}

// The plain building behind it all, with a row of square holes in its parapet.
function createWalls() {
  const { halfWidth, depth, top } = WALL;
  const holes = Array.from({ length: 9 }, (_, i) => 0.2 + i * 0.8);
  return {
    cream: [box(halfWidth * 2, top, depth, 0, top / 2, -depth / 2)],
    hole: holes.map((x) => box(0.3, 0.3, 0.02, x, 4.36, 0.005)),
    trim: [box(halfWidth * 2 + 0.1, 0.08, 0.2, 0, top, -0.05)]
  };
}

// Dark doorway between granite pillars, a louvred screen on its left and a red carpet.
function createEntrance() {
  const { x, front, bottom, halfWidth } = PORCH;
  const louvres = Array.from({ length: 15 }, (_, i) => 1.05 + i * 0.12);
  return {
    dark: [box(3.3, 2.6, 0.04, x, 1.35, 0.02)],
    granite: [
      ...[-2.05, -0.75, 0.75, 2.05].map((across) =>
        box(0.3, bottom, 0.3, x + across, bottom / 2, front - 0.2)
      ),
      box(halfWidth * 2, 0.08, front + 1, x, 0.08, (front + 1) / 2)
    ],
    wood: [-1.35, 1.35].map((across) => box(0.6, 2.1, 0.06, x + across, 1.2, 0.3)),
    glass: [-1.35, 1.35].map((across) => box(0.4, 1.5, 0.08, x + across, 1.35, 0.3)),
    white: [
      box(halfWidth * 2, 0.06, front, x, bottom, front / 2),
      ...louvres.map((y) => box(0.05, 0.07, 1.4, x - halfWidth - 0.1, y, 1.2))
    ],
    trim: [0.55, 1.9].map((z) => box(0.07, 1.9, 0.07, x - halfWidth - 0.1, 1.9, z)),
    carpet: [box(1.9, 0.02, 2.7, x, 0.13, 1.5)]
  };
}

// The pale frame around the gable. The painted face and the tiles are separate meshes.
function createGableFrame() {
  const [left, right, topRight, topLeft] = getGableOutline(PORCH);
  const z = PORCH.front - 0.05;
  return {
    trim: [
      bar(left, topLeft, 0.24, 0.3, z),
      bar(right, topRight, 0.24, 0.3, z),
      bar(
        [topLeft[0] - 0.08, topLeft[1]],
        [topRight[0] + 0.08, topRight[1]],
        0.24,
        0.3,
        z
      ),
      box(EAVE.to - EAVE.from, 0.2, 0.06, (EAVE.from + EAVE.to) / 2, EAVE.low, EAVE.front)
    ]
  };
}

// White cloth awning, ending in a row of round scallops.
function createAwning() {
  const { back, front, high, low, scallops } = AWNING;
  const width = PORCH.halfWidth * 2 + 0.2;
  const slope = Math.atan2(high - low, front - back);
  const step = width / scallops;
  const edge = Array.from({ length: scallops }, (_, i) =>
    new THREE.CylinderGeometry(
      step / 2,
      step / 2,
      0.03,
      10,
      1,
      false,
      -Math.PI / 2,
      Math.PI
    )
      .rotateX(Math.PI / 2)
      .translate(PORCH.x - width / 2 + (i + 0.5) * step, low - 0.12, front)
  );
  return {
    white: [
      new THREE.BoxGeometry(width, 0.03, Math.hypot(front - back, high - low))
        .rotateX(slope)
        .translate(PORCH.x, (high + low) / 2, (front + back) / 2),
      box(width, 0.14, 0.03, PORCH.x, low - 0.06, front),
      ...edge
    ],
    iron: SIDES.map((side) => {
      const x = PORCH.x + side * (width / 2 - 0.05);
      return pole([x, 1.7, 0.1], [x, low, front - 0.05], 0.018);
    })
  };
}

// A wooden frame with glass in it, hinged along its top and opened by `angle`.
function createWindowPane(x, top, width, height, angle) {
  const place = (geometry) => geometry.rotateX(-angle).translate(x, top, 0.1);
  return {
    wood: [
      box(width, 0.07, 0.06, 0, -0.035, 0),
      box(width, 0.07, 0.06, 0, 0.035 - height, 0),
      ...SIDES.map((side) =>
        box(0.07, height, 0.06, side * (width / 2 - 0.035), -height / 2, 0)
      )
    ].map(place),
    glass: [place(box(width - 0.1, height - 0.1, 0.02, 0, -height / 2, 0))]
  };
}

// Row of wooden windows. The lower ones are pushed open.
function createWindows() {
  const { from, to, bottom, middle, top, bays } = WINDOWS;
  const width = (to - from) / bays;
  const panes = Array.from({ length: bays }, (_, i) => from + (i + 0.5) * width).flatMap(
    (x) => [
      createWindowPane(x, top, width - 0.04, top - middle, 0.12),
      createWindowPane(x, middle, width - 0.04, middle - bottom, 0.65)
    ]
  );
  const behind = {
    dark: [box(to - from, top - bottom, 0.02, (from + to) / 2, (top + bottom) / 2, 0.015)]
  };
  return [behind, ...panes];
}

// Marble gatepost with a cap and a dome.
function createGatePost(x) {
  const { z } = FENCE;
  return {
    marble: [
      box(0.56, 0.12, 0.56, x, 0.12, z),
      box(0.46, 1.35, 0.46, x, 0.75, z),
      box(0.56, 0.07, 0.56, x, 1.44, z),
      box(0.66, 0.08, 0.66, x, 1.51, z),
      sphere(0.19, x, 1.6, z)
    ]
  };
}

// Low stone wall with black ironwork on top: uprights, rails and a row of rings.
function createFence(from, to) {
  const { z, wall, top } = FENCE;
  const length = to - from;
  const middle = (from + to) / 2;
  const spread = (spacing) => {
    const count = Math.floor(length / spacing);
    return Array.from({ length: count }, (_, i) => from + ((i + 0.5) * length) / count);
  };
  return {
    stone: [box(length, wall, 0.25, middle, wall / 2, z)],
    iron: [
      ...[wall + 0.06, wall + 0.2, top - 0.08].map((y) =>
        box(length, 0.03, 0.03, middle, y, z)
      ),
      ...spread(0.42).map((x) => box(0.025, top - wall + 0.06, 0.025, x + 0.21, 0.9, z)),
      ...spread(0.42).map((x) =>
        new THREE.TorusGeometry(0.13, 0.014, 4, 10).translate(x, wall + 0.38, z)
      ),
      ...spread(0.105).map((x) => box(0.014, 0.14, 0.014, x, wall + 0.13, z))
    ]
  };
}

// Tiles over the windows and on the slopes behind the gable.
function createRoof() {
  const { from, to, high, low, front } = EAVE;
  const [left, right, topRight, topLeft] = getGableOutline(PORCH);
  const near = PORCH.front - 0.1;
  const far = -3.5;
  const at = ([x, y], z) => [x, y + 0.08, z];
  return createTiledRoof([
    [
      [from, low, front],
      [to, low, front],
      [to, high, 0],
      [from, high, 0]
    ],
    [at(right, near), at(right, far), at(topRight, far), at(topRight, near)],
    [at(left, far), at(left, near), at(topLeft, near), at(topLeft, far)],
    [at(topLeft, near), at(topRight, near), at(topRight, far), at(topLeft, far)]
  ]);
}

// The white face of the gable, with the name on it.
function createGableFace() {
  return createSignFace({
    outline: getGableOutline(PORCH),
    z: PORCH.front + 0.02,
    background: SIGN_WHITE,
    words: [
      { text: 'वैशाली', x: PORCH.x, y: 4.48, size: 0.42, colour: SIGN_GREEN },
      { text: 'Vaishali', x: PORCH.x, y: 3.62, size: 0.86, colour: SIGN_GREEN }
    ]
  });
}

// Hotel Vaishali: a clipped white gable over the entrance, tiles, wooden windows and marble
// gateposts. `place` is the middle of its front wall.
export function createVaishali({ x, z, yaw }) {
  const [leftPost, rightPost] = GATE_POSTS;
  const building = mergeColoured(COLOURS, [
    createWalls(),
    createEntrance(),
    createGableFrame(),
    createAwning(),
    ...createWindows(),
    ...GATE_POSTS.map(createGatePost),
    createFence(-6.9, leftPost - 0.25),
    createFence(rightPost + 0.25, 6.9)
  ]);
  building.add(createRoof(), createGableFace());
  building.position.set(x, 0, z);
  building.rotation.y = yaw;
  return building;
}

// Where the clipped hedge in front of the ironwork stands, in pieces of HEDGE_LENGTH.
export function placeVaishaliHedges({ x, z, yaw }) {
  const from = GATE_POSTS[1] + 0.4;
  // They overlap by half, which makes the hedge look dense.
  const step = HEDGE_LENGTH / 2;
  const count = Math.floor((WALL.halfWidth - from) / step) - 1;
  return Array.from({ length: count }, (_, i) => {
    const across = from + (i + 1) * step;
    return {
      x: x + Math.cos(yaw) * across + Math.sin(yaw) * HEDGE_Z,
      z: z - Math.sin(yaw) * across + Math.cos(yaw) * HEDGE_Z,
      // Hedges are modelled along z.
      yaw: yaw + Math.PI / 2
    };
  });
}
