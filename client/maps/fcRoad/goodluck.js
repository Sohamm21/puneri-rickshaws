import * as THREE from 'three';
import { createCanvasTexture } from '../../canvasTexture.js';
import { box, loft, mergeColoured } from '../../geometry.js';
import { createLitSign } from '../../world/nightfall.js';
import { pole } from '../../world/street/pole.js';
import { drawText } from '../../world/street/signAtlas.js';

// Everything here is in metres, seen from FC Road: x runs to the right along the front, z comes
// towards the road, and the building curves round the corner on the right into the side street.
const LEFT = -7;
const BACK = -6;
const CORNER = { x: 2.5, z: -4.5, radius: 4.5, steps: 12 };
const BAND = { bottom: 2.95, top: 4.1, outset: 0.55 };
const UPSTAIRS = { top: 7, outset: -0.5 };
const PARAPET_TOP = 7.7;
const PIXELS_PER_METRE = 128;
const SIGN_RED = '#c3142a';

const COLOURS = {
  white: 0xd9d6c8,
  grey: 0x77756c,
  red: 0xa81220,
  darkRed: 0x6e0f18,
  dark: 0x17120f,
  tin: 0x2b2a29,
  wood: 0x5a3a26,
  net: 0x13806a,
  yellow: 0xc79a1c,
  steel: 0xa9adae,
  bulb: 0xf2e2b8,
  blue: 0x3a55b0,
  roof: 0x7a766c
};

// The front from the left end round to the side street, moved outwards by `outset` metres. Each
// point is { x, z, along, turn }: metres from the left end, and the direction it faces.
function getFront(outset) {
  const { x, z, radius, steps } = CORNER;
  const straight = x - LEFT;
  const curve = Array.from({ length: steps + 1 }, (_, i) => {
    const turn = ((i / steps) * Math.PI) / 2;
    return {
      x: x + Math.sin(turn) * (radius + outset),
      z: z + Math.cos(turn) * (radius + outset),
      along: straight + turn * radius,
      turn
    };
  });
  const last = curve.at(-1);
  return [
    { x: LEFT, z: outset, along: 0, turn: 0 },
    ...curve,
    { ...last, z: BACK, along: last.along + z - BACK }
  ];
}

const FRONT_LENGTH = getFront(0).at(-1).along;

// Place on the front `along` metres from its left end, moved outwards by `outset`.
function getPlace(along, outset = 0) {
  const { x, z, radius } = CORNER;
  const straight = x - LEFT;
  if (along <= straight) return { x: LEFT + along, z: outset, turn: 0 };
  const turn = Math.min((along - straight) / radius, Math.PI / 2);
  const beyond = Math.max(0, along - straight - (radius * Math.PI) / 2);
  return {
    x: x + Math.sin(turn) * (radius + outset),
    z: z + Math.cos(turn) * (radius + outset) - beyond,
    turn
  };
}

// Puts something modelled at the origin, facing +z, on the front.
function placeOnFront(geometry, along, outset = 0) {
  const { x, z, turn } = getPlace(along, outset);
  return geometry.rotateY(turn).translate(x, 0, z);
}

// Strip that follows the front between two edges of { y, outset }, from the upper one down.
function createStrip(upper, lower, from = 0, to = FRONT_LENGTH) {
  return loft(
    [upper, lower].map(({ y, outset }) =>
      getFront(outset)
        .filter(({ along }) => along >= from && along <= to)
        .map(({ x, z }) => [x, y, z])
    )
  );
}

// Old plastered walls upstairs with a heavy cornice, and plain walls at the back.
function createWalls() {
  const { top, outset } = UPSTAIRS;
  const upright = (high, low, out) =>
    createStrip({ y: high, outset: out }, { y: low, outset: out });
  const right = getFront(outset).at(-1).x;
  const flatRoof = new THREE.ShapeGeometry(
    new THREE.Shape([
      ...getFront(outset).map(({ x, z }) => new THREE.Vector2(x, -z)),
      new THREE.Vector2(LEFT, -BACK)
    ])
  );
  // The outline runs clockwise from above, so the roof has to be turned to face up.
  flatRoof.index.array.reverse();
  return {
    white: [
      upright(top, BAND.top - 0.1, outset),
      upright(PARAPET_TOP, top + 0.15, outset + 0.1),
      box(0.2, PARAPET_TOP, -BACK, LEFT + 0.1, PARAPET_TOP / 2, BACK / 2 - 0.3),
      box(right - LEFT, PARAPET_TOP, 0.2, (right + LEFT) / 2, PARAPET_TOP / 2, BACK)
    ],
    grey: [
      upright(top + 0.17, top - 0.08, outset + 0.3),
      createStrip(
        { y: top + 0.17, outset: outset },
        { y: top + 0.17, outset: outset + 0.3 }
      ),
      upright(PARAPET_TOP + 0.1, PARAPET_TOP - 0.05, outset + 0.2),
      createStrip(
        { y: PARAPET_TOP + 0.1, outset: outset - 0.2 },
        { y: PARAPET_TOP + 0.1, outset: outset + 0.2 }
      )
    ],
    roof: [flatRoof.rotateX(-Math.PI / 2).translate(0, top + 0.1, 0)]
  };
}

// Wooden windows, tin roofs on posts, green netting and a yellow sheet over one end.
function createUpstairs() {
  const windows = [1.6, 4.4, 7.2, 10.4, 12.9, 15.4];
  const posts = [0.3, 3, 5.8, 8.6, 11.6, 14.2, 16.8];
  const { outset } = UPSTAIRS;
  return {
    wood: windows.flatMap((along) => [
      placeOnFront(box(0.95, 1.5, 0.06, 0, 5.2, 0), along, outset + 0.02)
    ]),
    grey: windows.map((along) =>
      placeOnFront(box(1.2, 0.12, 0.16, 0, 6.02, 0), along, outset + 0.05)
    ),
    dark: windows.map((along) =>
      placeOnFront(box(0.75, 0.3, 0.07, 0, 5.7, 0), along, outset + 0.02)
    ),
    tin: [
      createStrip({ y: 6.42, outset }, { y: 6.2, outset: 0.5 }),
      // Seen from below as well.
      createStrip({ y: 6.18, outset: 0.5 }, { y: 6.4, outset }),
      ...posts.map((along) => {
        const { x, z } = getPlace(along, 0.4);
        return pole([x, BAND.top, z], [x, 6.25, z], 0.05);
      })
    ],
    net: [
      createStrip({ y: 4.85, outset: 0.42 }, { y: BAND.top, outset: 0.42 }, 9, 14),
      placeOnFront(box(4.2, 0.6, 0.03, 0, 4.4, 0), 2.6, 0.42)
    ],
    yellow: [
      new THREE.BoxGeometry(1.7, 0.04, 1.9).rotateX(0.5).translate(LEFT + 0.6, 3.95, 0.5)
    ]
  };
}

// Red pillars and folded red shutters, with the dark cafe between them.
function createGroundFloor() {
  const pillars = [0.2, 3.4, 6.6, 9.6, 12.2, 14.8, 17.6];
  const shutter = (along, lean) =>
    placeOnFront(box(0.55, 2.35, 0.05, 0, 1.45, 0.2).rotateY(lean), along, 0.05);
  const panels = (along, lean) =>
    [0.85, 1.45, 2.05].map((y) =>
      placeOnFront(box(0.36, 0.42, 0.02, 0, y, 0.235).rotateY(lean), along, 0.05)
    );
  const shutters = pillars.flatMap((along) => [
    [along - 0.5, -0.9],
    [along + 0.5, 0.9]
  ]);
  return {
    dark: [
      createStrip({ y: BAND.bottom, outset: -0.5 }, { y: 0, outset: -0.5 }),
      // Underside of the sign.
      createStrip(
        { y: BAND.bottom, outset: BAND.outset },
        { y: BAND.bottom, outset: -0.5 }
      )
    ],
    red: [
      ...pillars.map((along) =>
        placeOnFront(box(0.42, BAND.bottom, 0.5, 0, BAND.bottom / 2, 0), along, -0.15)
      ),
      ...shutters
        .filter(([along]) => along > 0.4 && along < FRONT_LENGTH - 0.4)
        .map(([along, lean]) => shutter(along, lean))
    ],
    darkRed: [
      createStrip({ y: 0.28, outset: 0.02 }, { y: 0, outset: 0.02 }),
      createStrip({ y: 0.28, outset: -0.5 }, { y: 0.28, outset: 0.02 }),
      ...shutters
        .filter(([along]) => along > 0.4 && along < FRONT_LENGTH - 0.4)
        .flatMap(([along, lean]) => panels(along, lean))
    ],
    // Tea counters inside.
    steel: [5, 10.9, 13.5].map((along) =>
      placeOnFront(box(1.3, 0.9, 0.3, 0, 0.75, 0), along, -0.35)
    )
  };
}

// Little lamps and streamers hanging below the sign, and the tin edge on top of it.
function createTrimmings() {
  const count = 16;
  const hangers = { bulb: [], blue: [] };
  for (let i = 0; i < count; i++) {
    const { x, z } = getPlace(((i + 0.5) * FRONT_LENGTH) / count, 0.45);
    hangers[i % 3 === 0 ? 'blue' : 'bulb'].push(
      new THREE.IcosahedronGeometry(0.06, 0).scale(1, 1.8, 1).translate(x, 2.83, z)
    );
  }
  return {
    ...hangers,
    tin: [
      createStrip({ y: 4.16, outset: -0.5 }, { y: 4.12, outset: 0.66 }),
      createStrip({ y: 4.12, outset: 0.66 }, { y: 4.05, outset: 0.66 })
    ]
  };
}

// The red band round the corner with the name in white, as plain text and without the real logo.
function createSignBand() {
  const height = BAND.top - BAND.bottom;
  const scale = PIXELS_PER_METRE;
  const map = createCanvasTexture(FRONT_LENGTH * scale, height * scale, (context) => {
    context.fillStyle = SIGN_RED;
    context.fillRect(0, 0, FRONT_LENGTH * scale, height * scale);
    const write = (text, along, down, size) => {
      const place = { size: size * scale, maxWidth: 6 * scale };
      const [x, y] = [along * scale, down * scale];
      drawText(context, text, { ...place, x: x + 3, y: y + 4, colour: '#6d0a15' });
      drawText(context, text, { ...place, x, y, colour: '#f1efe9' });
    };
    write('Cafe Goodluck', 5.2, 0.48, 0.72);
    write('Since 1935', 7.2, 0.97, 0.22);
    write('कॅफे गुडलक', 12.8, 0.54, 0.6);
    write('Since 1935', 14.2, 0.99, 0.22);
  });
  map.anisotropy = 8;
  const { bottom, top, outset } = BAND;
  const band = createStrip({ y: top, outset }, { y: bottom, outset });
  const across = getFront(outset).map(({ along }) => along / FRONT_LENGTH);
  const uvs = [1, 0].flatMap((v) => across.flatMap((u) => [u, v]));
  band.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return new THREE.Mesh(band, createLitSign(map, 0.6));
}

// Cafe Goodluck: an old house on the corner with red shutters below and a red sign that runs
// round the bend. `place` is the middle of its front along FC Road.
export function createGoodluck({ x, z, yaw }) {
  const building = mergeColoured(COLOURS, [
    createWalls(),
    createUpstairs(),
    createGroundFloor(),
    createTrimmings()
  ]);
  building.add(createSignBand());
  building.position.set(x, 0, z);
  building.rotation.y = yaw;
  return building;
}
