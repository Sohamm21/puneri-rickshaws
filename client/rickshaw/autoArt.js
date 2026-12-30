import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from '../../shared/math.js';
import { paintVine } from '../paintings/jasmine.js';
import { weaveBorder, weaveButtis, weaveUprightBorder } from '../paintings/paithani.js';
import { createSkin, getSheet, paintRegion, spread } from '../paintings/sheet.js';
import { bendPoints, getBend } from './autoShapes.js';
import { getFrontPointAt } from './frontShape.js';
import { getBackPoint, getCornerRadius, getRoofSkirtPoint } from './hood.js';

// What is painted on or woven into some autos, on one sheet for each look. The middle of the canvas at the back stays
// free for the text of the player. All sizes are in metres. x is right, y is up and -z is the front.

const SHEET = { size: 1.28, pixels: 1024 };
const SIDES = [-1, 1];
// Off the surface below.
const LIFT = 0.004;
// Around the window in the side of the hood nothing is painted.
const WINDOW = { left: 0.252, bottom: 0.152, width: 0.262, height: 0.412 };
// Where each piece is on the sheet. The left and the right side of an auto mirror each other.
const REGIONS = {
  // Round the steep edge of the roof. It repeats, back and forth.
  roof: { x: 0, y: 0, width: 1.25, height: 0.15 },
  // The canvas from beside the back window round the corner to the doorway.
  hood: { x: 0, y: 0.17, width: 0.68, height: 0.66 },
  // The lower side beside the back seat, and the door on the right.
  panel: { x: 0.7, y: 0.17, width: 0.5, height: 0.25 },
  door: { x: 0.7, y: 0.44, width: 0.42, height: 0.36 },
  // From the number plate to the edge of the front.
  front: { x: 0.7, y: 0.82, width: 0.42, height: 0.14 },
  // Below the text.
  back: { x: 0, y: 0.85, width: 0.5, height: 0.062 }
};
// `corner` is how much of the picture lies round the corner.
const HOOD = { bottomY: 0.832, corner: 0.204, halfWidth: 0.62 };
const PANEL = { x: 0.6395, front: 0.655, bottomY: 0.577 };
const DOOR = { x: 0.6395, front: 0.135, bottomY: 0.36 };
// How far round to the front the picture on the roof goes, in radians.
const ROOF_REACH = 2.8;

// A place on the hood, `across` metres round the corner from where the flat back ends.
function getHoodPoint(side, across, up) {
  const { bottomY, corner, halfWidth } = HOOD;
  const y = bottomY + up;
  const [, , backZ] = getBackPoint(0, y);
  const radius = getCornerRadius(y);
  if (across > corner) {
    const z = backZ - 0.13 - (across - corner);
    return [side * (halfWidth + LIFT), y, Math.min(z, backZ - radius)];
  }
  const angle = (across / corner) * (Math.PI / 2);
  const out = radius + LIFT;
  return [
    side * (halfWidth - radius + Math.sin(angle) * out),
    y,
    backZ - radius + Math.cos(angle) * out
  ];
}

// The directions round the roof, each with the metres `along` its edge from the middle of the back.
function measureRoof() {
  const directions = spread(-ROOF_REACH, ROOF_REACH, 84);
  const places = directions.map((direction) => getRoofSkirtPoint(direction, 0.05));
  const lengths = [0];
  for (let i = 1; i < places.length; i++) {
    const [from, to] = [places[i - 1], places[i]];
    lengths.push(lengths[i - 1] + Math.hypot(to[0] - from[0], to[2] - from[2]));
  }
  const middle = lengths[(lengths.length - 1) / 2];
  return directions.map((direction, i) => ({ direction, along: lengths[i] - middle }));
}

// Goes back and forth between 0 and `length`.
function turnBack(along, length) {
  const left = Math.abs(along) % (length * 2);
  return left > length ? length * 2 - left : left;
}

// Round the back of the roof and along both sides.
function createRoofSkin() {
  const { width, height } = REGIONS.roof;
  const measured = measureRoof();
  // Where the picture turns back there has to be an edge.
  const turns = [-2 * width, -width, width, 2 * width].map((along) => {
    const after = measured.findIndex((point) => point.along > along);
    const [from, to] = [measured[after - 1], measured[after]];
    const share = (along - from.along) / (to.along - from.along);
    return { along, direction: lerp(from.direction, to.direction, share) };
  });
  const places = [...measured, ...turns].sort((a, b) => a.along - b.along);
  const directions = new Map(places.map(({ along, direction }) => [along, direction]));
  return createSkin(SHEET.size, REGIONS.roof, {
    acrossAt: places.map(({ along }) => along),
    upAt: spread(0, height, 6),
    getPlace: (along) => turnBack(along, width),
    pointAt: (along, up) => getRoofSkirtPoint(directions.get(along), up + 0.006, 0.007)
  });
}

// Everything on one side of the auto.
function createSideSkins(side, hasDoor) {
  const { hood, panel, door, front, back } = REGIONS;
  const createFlat = (region, { x, front: frontZ, bottomY }) =>
    createSkin(SHEET.size, region, {
      acrossAt: [0, region.width],
      upAt: [0, region.height],
      pointAt: (across, up) => [side * x, bottomY + up, frontZ + across]
    });
  return [
    createSkin(SHEET.size, hood, {
      acrossAt: [...spread(0, HOOD.corner, 8), WINDOW.left, hood.width],
      upAt: spread(0, hood.height, 8),
      pointAt: (across, up) => getHoodPoint(side, across, up)
    }),
    createSkin(SHEET.size, front, {
      acrossAt: spread(0, front.width, 12),
      upAt: spread(0, front.height, 3),
      pointAt: (across, up) => getFrontPointAt(side * (0.125 + across), 0.91 + up, LIFT)
    }),
    createSkin(SHEET.size, back, {
      acrossAt: [0, back.width],
      upAt: [0, back.height],
      pointAt: (across, up) => getBackPoint(side * across, HOOD.bottomY + up, LIFT)
    }),
    createFlat(panel, PANEL),
    ...(hasDoor ? [createFlat(door, DOOR)] : [])
  ];
}

// The twigs of jasmine in each region, as the points they pass and how they are painted.
const TWIGS = {
  roof: [
    [
      spread(0, 1.25, 10).map((x, i) => [x, 0.068 + (i % 2 ? 0.016 : -0.014)]),
      { size: 0.036, flowerEvery: 0.085, seed: 3 }
    ]
  ],
  hood: [
    [
      [
        [0.66, -0.01],
        [0.5, 0.06],
        [0.3, 0.075],
        [0.14, 0.13],
        [0.085, 0.28],
        [0.125, 0.43],
        [0.09, 0.56],
        [0.14, 0.67]
      ],
      { size: 0.043, flowerEvery: 0.095, seed: 7 }
    ],
    [
      [
        [0.61, 0],
        [0.625, 0.2],
        [0.6, 0.34],
        [0.62, 0.47]
      ],
      { size: 0.033, seed: 5, width: 0.005 }
    ]
  ],
  panel: [
    [
      [
        [-0.01, 0.06],
        [0.12, 0.13],
        [0.26, 0.1],
        [0.4, 0.17],
        [0.51, 0.24]
      ],
      { size: 0.045, flowerEvery: 0.1, seed: 13 }
    ]
  ],
  door: [
    [
      [
        [0.03, 0.03],
        [0.1, 0.14],
        [0.23, 0.17],
        [0.34, 0.3]
      ],
      { size: 0.045, flowerEvery: 0.1, seed: 17 }
    ]
  ],
  front: [
    [
      [
        [0.02, 0.09],
        [0.1, 0.11],
        [0.18, 0.06],
        [0.3, 0.115],
        [0.41, 0.09]
      ],
      { size: 0.033, flowerEvery: 0.075, seed: 19 }
    ]
  ]
};

// Cuts the window out of what is painted on the hood.
function clearWindow(context) {
  const { left, bottom, width, height } = WINDOW;
  paintRegion(context, SHEET.size, REGIONS.hood, () =>
    context.clearRect(left, bottom, width, height)
  );
}

// Jasmine that climbs from the lower side over the hood and round the roof.
function paintNight(context) {
  for (const [name, twigs] of Object.entries(TWIGS))
    paintRegion(context, SHEET.size, REGIONS[name], () => {
      for (const [points, options] of twigs) paintVine(context, points, options);
    });
  clearWindow(context);
}

// The wide gold border of a Paithani along every edge, and small gold figures over the cloth of the hood.
function paintRoyal(context) {
  const paint = (name, draw) => paintRegion(context, SHEET.size, REGIONS[name], draw);
  const weave = (name, border) =>
    paint(name, () => weaveBorder(context, { left: 0, ...border }));
  weave('roof', { right: 1.25, bottom: 0, height: 0.135, seed: 3 });
  paint('hood', () => {
    weaveButtis(context, {
      left: 0.03,
      right: 0.56,
      bottom: 0.14,
      top: 0.66,
      gap: 0.085,
      size: 0.036
    });
    // Runs on up along the doorway, with its teeth to the back.
    context.save();
    context.translate(0.575, 0);
    context.scale(-1, 1);
    weaveUprightBorder(context, {
      left: 0,
      bottom: 0.1,
      top: 0.66,
      width: 0.085,
      seed: 5
    });
    context.restore();
    weaveBorder(context, { left: 0, right: 0.68, bottom: 0, height: 0.13, seed: 7 });
  });
  clearWindow(context);
  weave('panel', { right: 0.5, bottom: 0.1, height: 0.135, seed: 11, isClosed: true });
  weave('door', {
    right: 0.42,
    bottom: 0.2,
    height: 0.12,
    seed: 13,
    isClosed: true
  });
  weave('front', { right: 0.42, bottom: 0.005, height: 0.125, seed: 17 });
  weave('back', { right: 0.5, bottom: 0, height: 0.06, seed: 19 });
}

const PAINTERS = { night: paintNight, royal: paintRoyal };
const shapes = new Map();

// The skin of a look, bent like the body below it.
function createShape(id) {
  const skin = mergeGeometries([
    createRoofSkin(),
    ...SIDES.flatMap((side) => createSideSkins(side, side === 1))
  ]);
  const { position, normal } = skin.attributes;
  const arrays = { position: position.array, normal: normal.array };
  bendPoints(getBend('body', id), 'hood', arrays, arrays);
  return skin;
}

// The { shape, picture } of what is painted on an auto by its id, or null if it is plain. All autos with this look share
// them, so nobody may change them.
export function getAutoArt(id) {
  if (!PAINTERS[id]) return null;
  if (!shapes.has(id)) shapes.set(id, createShape(id));
  return {
    shape: shapes.get(id),
    picture: getSheet(`auto ${id}`, SHEET.pixels, PAINTERS[id])
  };
}
