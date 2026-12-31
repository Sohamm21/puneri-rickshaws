import * as THREE from 'three';
import { HEDGE_LENGTH } from '../../../shared/street/streetLayout.js';
import { box, mergeColoured, sphere } from '../../geometry.js';
import { bar, createTiledRoof } from '../../world/street/landmarkParts.js';
import { getRoomMaterials, mergeLit } from '../../world/street/litRooms/litSurface.js';
import {
  createDownlight,
  createGrid,
  createOpenWall,
  tallBox
} from '../../world/street/litRooms/roomShapes.js';
import { addHalo, createSignLetters } from '../../world/street/litRooms/signLetters.js';
import { createNearbyOnly } from '../../world/street/nearbyOnly.js';
import { pole } from '../../world/street/pole.js';
import {
  createVaishaliInside,
  createVaishaliShell,
  EAVE_LAMPS,
  FLOOR,
  PORCH_LAMPS,
  ROOM,
  VAISHALI_LIGHT,
  WALL_LAMPS
} from './vaishali/room.js';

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
const DOOR = { from: PORCH.x - 1.65, to: PORCH.x + 1.65, bottom: 0, top: 2.65 };
// Below this height the front wall is lit by the lamps, and above it lies behind the roofs.
const LIT_WALL_TOP = 3;
const WALL_THICKNESS = 0.12;
// Metres from which tables and people can be seen through the windows.
const LOOK_IN = 15;
const LETTER_DEPTH = 0.07;
// The names, in our own sign font, by the middle of their baselines.
const TEXTS = [
  { text: 'वैशाली', x: PORCH.x, y: 4.34, size: 0.42 },
  { text: 'Vaishali', x: PORCH.x, y: 3.3, size: 0.86 }
];
const HALO = { colour: [0.03, 0.26, 0.13], reach: 0.6 };
// Metres between the little lamps along the gable.
const STRING_SPACING = 0.2;
const AWNING_GLOW = [0.2, 0.155, 0.1];

const COLOURS = {
  cream: 0xe6dcae,
  white: 0xe9e8e1,
  trim: 0xbfc7cf,
  hole: 0x4a442f,
  iron: 0x17181a,
  stone: 0x6b6a58
};

// Corners of the gable, going round from the bottom left.
function getGableOutline({ x, bottom, top, halfWidth, halfTop }) {
  return [
    [x - halfWidth, bottom],
    [x + halfWidth, bottom],
    [x + halfTop, top],
    [x - halfTop, top]
  ];
}

// The building round the room, with a row of square holes in its parapet. The front wall is only here above the lamps.
function createWalls() {
  const { halfWidth, depth, top } = WALL;
  const holes = Array.from({ length: 9 }, (_, i) => 0.2 + i * 0.8);
  const width = halfWidth * 2;
  const above = top - LIT_WALL_TOP;
  const behind = depth + ROOM.back;
  return {
    cream: [
      box(width, above, 0.2, 0, LIT_WALL_TOP + above / 2, -0.1),
      box(width, 0.15, depth, 0, top - 0.075, -depth / 2),
      box(width, top, behind, 0, top / 2, ROOM.back - behind / 2 - 0.02),
      ...SIDES.map((side) =>
        box(
          WALL_THICKNESS,
          top,
          depth,
          side * (halfWidth - 0.06),
          top / 2,
          -depth / 2 - 0.02
        )
      )
    ],
    hole: holes.map((x) => box(0.3, 0.3, 0.02, x, 4.36, 0.005)),
    trim: [
      box(width + 0.1, 0.08, 0.2, 0, top, -0.05),
      box(0.62, 0.09, 0.08, -6.66, LIT_WALL_TOP, 0.03)
    ]
  };
}

// The front wall up to the roofs, with the edges of its openings.
function createFrontWall() {
  const { halfWidth } = WALL;
  const windows = {
    from: WINDOWS.from,
    to: WINDOWS.to,
    bottom: WINDOWS.bottom,
    top: WINDOWS.top
  };
  const underEave = {
    from: EAVE.from + 0.1,
    to: halfWidth,
    bottom: LIT_WALL_TOP,
    top: 3.88
  };
  const area = { from: -halfWidth, to: halfWidth, bottom: 0, top: LIT_WALL_TOP };
  const edge = (width, height, x, y) =>
    box(width, height, WALL_THICKNESS + 0.02, x, y, -WALL_THICKNESS / 2 - 0.012);
  return {
    outerWall: createOpenWall({ ...area, z: 0, size: 0.55 }, [DOOR, windows]).concat(
      createOpenWall({ ...underEave, z: 0.012, size: 0.55 })
    ),
    frame: [DOOR, windows].flatMap(({ from, to, bottom, top }) => [
      edge(to - from, 0.05, (from + to) / 2, top + 0.02),
      ...[from - 0.02, to + 0.02].map((x) =>
        edge(0.05, top - bottom, x, (top + bottom) / 2)
      )
    ]),
    marble: [
      box(windows.to - windows.from + 0.1, 0.04, 0.24, 3.5, windows.bottom - 0.02, 0)
    ]
  };
}

// The open doorway between granite pillars, wooden screens on both sides of it and a red carpet.
function createEntrance() {
  const { x, front, bottom, halfWidth } = PORCH;
  const depth = front + 1;
  const flat = (width, along, y, from, size) =>
    createGrid({ width, height: along, size }, (across, up) => [
      x - width / 2 + across,
      y,
      from + along - up
    ]);
  return {
    darkGranite: [
      ...[-2.05, -0.75, 0.75, 2.05].map((across) =>
        tallBox(0.3, bottom, 0.3, x + across, bottom / 2, front - 0.2)
      ),
      flat(halfWidth * 2, depth + 0.12, FLOOR - 0.002, -0.12, 0.5),
      box(halfWidth * 2, FLOOR, 0.03, x, FLOOR / 2, depth)
    ],
    frame: [-1.35, 1.35].flatMap((across) => [
      ...SIDES.map((side) =>
        tallBox(0.09, 2.5, 0.07, x + across + side * 0.26, 1.38, 0.02)
      ),
      ...[0.2, 1.05, 2.05, 2.58].map((y) => box(0.5, 0.09, 0.06, x + across, y, 0.02)),
      box(0.44, 0.78, 0.03, x + across, 0.63, 0.02)
    ]),
    white: [
      createGrid({ width: halfWidth * 2, height: front, size: 0.4 }, (across, up) => [
        x - halfWidth + across,
        bottom - 0.02,
        up
      ])
    ],
    redCarpet: [flat(1.5, 2.6, FLOOR + 0.01, 0.12, 0.45)]
  };
}

// The louvred screen on the left of the porch.
function createLouvres() {
  const { x, halfWidth, bottom, front } = PORCH;
  const louvres = Array.from({ length: 15 }, (_, i) => 1.05 + i * 0.12);
  return {
    white: [
      box(halfWidth * 2, 0.03, front, x, bottom + 0.01, front / 2),
      ...louvres.map((y) => box(0.05, 0.07, 1.4, x - halfWidth - 0.1, y, 1.2))
    ],
    trim: [0.55, 1.9].map((z) => box(0.07, 1.9, 0.07, x - halfWidth - 0.1, 1.9, z))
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

// White cloth awning, ending in a row of round scallops. The lamps below shine through it a little.
function createAwning() {
  const { back, front, high, low, scallops } = AWNING;
  const width = PORCH.halfWidth * 2 + 0.2;
  const step = width / scallops;
  const left = PORCH.x - width / 2;
  const slope = { width, height: front - back, size: 0.4 };
  const getY = (along) => low + ((high - low) * along) / (front - back);
  const cloth = [
    createGrid(slope, (across, up) => [left + across, getY(up), front - up]),
    createGrid(slope, (across, up) => [
      left + across,
      getY(front - back - up) - 0.02,
      back + up
    ]),
    box(width, 0.14, 0.03, PORCH.x, low - 0.06, front),
    ...Array.from({ length: scallops }, (_, i) =>
      new THREE.CylinderGeometry(
        step / 2,
        step / 2,
        0.03,
        6,
        1,
        false,
        -Math.PI / 2,
        Math.PI
      )
        .rotateX(Math.PI / 2)
        .translate(left + (i + 0.5) * step, low - 0.12, front)
    )
  ];
  for (const shape of cloth) {
    const { count } = shape.attributes.position;
    const halo = Array.from({ length: count }, () => AWNING_GLOW).flat();
    shape.setAttribute('halo', new THREE.Float32BufferAttribute(halo, 3));
  }
  return {
    awning: cloth,
    grille: SIDES.map((side) => {
      const x = PORCH.x + side * (width / 2 - 0.05);
      return pole([x, 1.7, 0.1], [x, low, front - 0.05], 0.018);
    })
  };
}

// A wooden window frame, hinged along its top and opened by `angle`.
function createWindowPane(x, top, width, height, angle) {
  return [
    box(width, 0.07, 0.06, 0, -0.035, 0),
    box(width, 0.07, 0.06, 0, 0.035 - height, 0),
    ...SIDES.map((side) =>
      box(0.07, height, 0.06, side * (width / 2 - 0.035), -height / 2, 0)
    )
  ].map((shape) => shape.rotateX(-angle).translate(x, top, 0.1));
}

// Row of wooden windows, whose lower halves are pushed open.
function createWindows() {
  const { from, to, bottom, middle, top, bays } = WINDOWS;
  const width = (to - from) / bays;
  const frames = Array.from({ length: bays }, (_, i) => from + (i + 0.5) * width).flatMap(
    (x) => [
      ...createWindowPane(x, top, width - 0.04, top - middle, 0.12),
      ...createWindowPane(x, middle, width - 0.04, middle - bottom, 0.65)
    ]
  );
  return { frame: frames };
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
        new THREE.TorusGeometry(0.13, 0.014, 3, 10).translate(x, wall + 0.38, z)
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

// The white face of the gable with the names in raised green letters, which light up the board round them.
function createGable() {
  const { x, front, bottom, top, halfWidth, halfTop } = PORCH;
  const { parts, rooms } = createSignLetters(TEXTS, {
    face: 'greenLetter',
    side: 'greenLetterSide',
    depth: LETTER_DEPTH,
    place: (shape, across) => shape.translate(across, 0, front + 0.04)
  });
  const height = top - bottom;
  const face = createGrid({ width: 2, height, size: 0.2 }, (across, up) => {
    const half = halfWidth + ((halfTop - halfWidth) * up) / height;
    return [x + (across - 1) * half, bottom + up, front + 0.02];
  });
  return { ...parts, gable: [addHalo(face, rooms, HALO)] };
}

// Little warm lamps on a wire along the edges of the gable.
function createString() {
  const [left, right, topRight, topLeft] = getGableOutline(PORCH);
  const z = PORCH.front + 0.13;
  const corners = [left, topLeft, topRight, right];
  return {
    fairyLight: corners.slice(1).flatMap(([toX, toY], i) => {
      const [fromX, fromY] = corners[i];
      const count = Math.round(Math.hypot(toX - fromX, toY - fromY) / STRING_SPACING);
      return Array.from({ length: count }, (_, step) => {
        const share = (step + 0.5) / count;
        return new THREE.OctahedronGeometry(0.02).translate(
          fromX + (toX - fromX) * share,
          fromY + (toY - fromY) * share - 0.02 * (step % 3),
          z
        );
      });
    })
  };
}

// The lamps in front of the wall: two under the porch, round ones on the wall and under the eave.
function createOutsideLamps() {
  return [
    ...PORCH_LAMPS.map((lamp) => createDownlight(lamp, 0.12)),
    {
      bulb: [
        ...WALL_LAMPS.map(({ x, y, z }) =>
          new THREE.CylinderGeometry(0.055, 0.045, 0.2, 10).translate(x, y, z)
        ),
        ...EAVE_LAMPS.map(({ x, y, z }) =>
          new THREE.SphereGeometry(0.07, 8, 5).translate(x, y - 0.05, z)
        )
      ],
      grille: [
        ...WALL_LAMPS.flatMap(({ x, y, z }) => [
          box(0.13, 0.025, 0.13, x, y + 0.11, z),
          box(0.09, 0.025, 0.09, x, y - 0.11, z),
          box(0.04, 0.04, z, x, y + 0.11, z / 2)
        ]),
        ...EAVE_LAMPS.map(({ x, y, z }) => box(0.09, 0.08, 0.09, x, y + 0.05, z))
      ]
    }
  ];
}

// Hotel Vaishali: a clipped white gable over the entrance, tiles, wooden windows with the lit room behind them and marble
// gateposts. `place` is the middle of its front wall.
export function createVaishali({ x, z, yaw }) {
  const [leftPost, rightPost] = GATE_POSTS;
  const outside = mergeColoured(COLOURS, [
    createWalls(),
    createLouvres(),
    createGableFrame(),
    createFence(-6.9, leftPost - 0.25),
    createFence(rightPost + 0.25, 6.9)
  ]);
  const materials = getRoomMaterials();
  const front = mergeLit(
    materials.shell,
    [
      createFrontWall(),
      createEntrance(),
      createAwning(),
      createWindows(),
      createGable(),
      createString(),
      ...createOutsideLamps(),
      ...GATE_POSTS.map(createGatePost),
      ...createVaishaliShell()
    ],
    VAISHALI_LIGHT
  );
  const inside = mergeLit(materials.inside, createVaishaliInside(), VAISHALI_LIGHT);
  const building = new THREE.Group();
  building.add(outside, createRoof(), front, createNearbyOnly([inside], LOOK_IN));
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
