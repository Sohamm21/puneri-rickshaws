import { Color } from 'three';
import { SIGN_ASPECT } from './signs.js';
import { createRoomFront } from './roomShader.js';
import { wallBox } from './wallBox.js';

// All of it stands within this distance of the wall, apart from awnings.
export const FRONT_DEPTH = 0.56;
export const STEP_HEIGHT = 0.18;
export const PILLAR = { width: 0.24, depth: 0.34 };
const SIGN_BOTTOM = 2.78;
const OPENING = { bottom: STEP_HEIGHT, top: 2.72, z: 0.05 };
const SHUTTER_BOX = { height: 0.26, depth: 0.27 };
const SHUTTER_DEPTH = 0.1;
const TRANSOM_Y = 2.12;
const DOOR_WIDTH = 0.95;
const FASCIA_SHADE = 0.45;
// Lamps on top of the boards that do not shine by themselves.
const SPOT = { boards: ['banner', 'fascia'], width: 0.13, height: 0.09, reach: 0.34 };

// How each kind of board is built: how much of the shop's width its picture takes, how thick it
// is, and how far the panel around the picture reaches.
const BOARDS = {
  lightBox: { share: 1, thickness: 0.42, border: 0.06 },
  fascia: { share: 0.95, thickness: 0.38, border: 0.05 },
  banner: { share: 0.96, thickness: 0.46, border: 0.03 },
  cladding: { share: 0.94, thickness: 0.4, border: 0.08 }
};

// Colours by name, for everything that a shop is built of. Boards add their own.
export const SHOP_COLOURS = {
  frame: 0x34322f,
  tile: 0x7a5a4a,
  granite: 0x3b3a3c,
  plaster: 0xb7ab96,
  cream: 0xc8bda2,
  steelGrey: 0x6c7276,
  marble: 0xbdb8ac,
  concrete: 0x918a7e,
  shutter: 0x7d878c,
  // Aluminium. The name gives it its shine, from finishes.js.
  rail: 0xa9acac,
  cladding: 0x55585b,
  lamp: 0xe8e2d0
};

// Where the painted picture of a shop's board goes, for signs.js.
export function getBoardPlace({ board, width }) {
  const { share, thickness, border } = BOARDS[board];
  const signWidth = width * share;
  const height = signWidth / SIGN_ASPECT;
  return { signWidth, height, thickness, border, y: SIGN_BOTTOM + border + height / 2 };
}

// The panel around the words of a fascia is a darker shade of them, as a colour for mergeColoured.
export function getFasciaColour(colour) {
  return `#${new Color(colour).multiplyScalar(FASCIA_SHADE).getHexString()}`;
}

// The board itself without its picture.
function createBoardPanel(shop) {
  const { board, width, colour } = shop;
  const { signWidth, height, thickness, border, y } = getBoardPlace(shop);
  const panel = (material, depth, wide = width, tall = height + border * 2) => ({
    [material]: [wallBox(wide, tall, depth, 0, y, depth / 2)]
  });
  if (board === 'fascia') {
    // A darker panel runs on to both sides of the words, between two metal strips.
    const strips = [-1, 1].map((side) =>
      wallBox(width, 0.05, 0.04, 0, y + side * (height / 2 + 0.02), thickness + 0.02)
    );
    return { ...panel(getFasciaColour(colour), thickness), rail: strips };
  }
  if (board === 'cladding') return panel('cladding', thickness);
  if (board === 'banner') {
    const face = wallBox(signWidth + 0.06, height + 0.06, 0.05, 0, y, thickness - 0.025);
    return { frame: [face, wallBox(width - 0.6, height * 0.8, 0.2, 0, y, 0.1)] };
  }
  return panel('frame', thickness, width + 0.12);
}

// Two lamps that lean out over the board and shine down on it, if it is of that kind.
function createSpotLamps(shop) {
  if (!SPOT.boards.includes(shop.board)) return [];
  const { height, thickness, border, y } = getBoardPlace(shop);
  const top = y + height / 2 + border + SPOT.height;
  return [-1, 1].map((side) =>
    wallBox(
      SPOT.width,
      SPOT.height,
      SPOT.reach,
      side * shop.width * 0.25,
      top,
      thickness + SPOT.reach / 2 - 0.08
    )
  );
}

// Aluminium bars around the panes of a glass front, with a door on one side.
function createGlazing({ width, doorSide }) {
  const inner = width / 2 - PILLAR.width;
  const doorEdge = doorSide * (inner - DOOR_WIDTH);
  const height = OPENING.top - OPENING.bottom;
  const middle = OPENING.bottom + height / 2;
  const post = (x) => wallBox(0.07, height, 0.08, x, middle, OPENING.z + 0.04);
  return [
    post(doorEdge),
    post((doorEdge - doorSide * inner) / 2),
    wallBox(inner * 2, 0.07, 0.08, 0, TRANSOM_Y, OPENING.z + 0.04),
    wallBox(inner * 2, 0.12, 0.09, 0, OPENING.bottom + 0.06, OPENING.z + 0.045)
  ];
}

// Everything solid about a shop that shows from far away, facing +z around the origin.
export function createShopfront(shop) {
  const { width, front, pillars, step, awning } = shop;
  const parts = createBoardPanel(shop);
  const add = (name, ...geometries) => (parts[name] ??= []).push(...geometries);
  add('frame', ...createSpotLamps(shop));
  const edge = width / 2 - PILLAR.width / 2;
  for (const side of [-1, 1]) {
    add(
      pillars,
      wallBox(
        PILLAR.width,
        SIGN_BOTTOM,
        PILLAR.depth,
        side * edge,
        SIGN_BOTTOM / 2,
        PILLAR.depth / 2
      )
    );
  }
  add(
    step,
    wallBox(width, STEP_HEIGHT, FRONT_DEPTH, 0, STEP_HEIGHT / 2, FRONT_DEPTH / 2)
  );
  const inner = width - PILLAR.width * 2;
  if (front === 'glass') add('rail', ...createGlazing(shop));
  else {
    const { height, depth } = SHUTTER_BOX;
    add('shutter', wallBox(inner, height, depth, 0, SIGN_BOTTOM - height / 2, depth / 2));
  }
  if (front !== 'closed') {
    // A tube light under the board, or a strip along its foot if no awning would hide it.
    const length = awning === 'none' ? inner * 0.8 : inner * 0.35;
    add(
      'lamp',
      wallBox(length, 0.045, 0.05, 0, SIGN_BOTTOM - 0.05, SHUTTER_BOX.depth + 0.06)
    );
  }
  return parts;
}

// The view into a shop, or its shutter.
export function createShopInside({ width, front, stock, depth, luck }) {
  const isClosed = front === 'closed';
  return createRoomFront({
    width: width - PILLAR.width * 2,
    height: OPENING.top - OPENING.bottom,
    y: OPENING.bottom,
    z: OPENING.z,
    depth: isClosed ? SHUTTER_DEPTH : depth,
    stock: isClosed ? 'closed' : stock,
    glass: front === 'glass' ? 1 : 0,
    luck
  });
}
