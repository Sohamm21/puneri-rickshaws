import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paintFlower, paintVine } from '../paintings/jasmine.js';
import { weaveBorder, weaveButtis } from '../paintings/paithani.js';
import { createSkin, getSheet, paintRegion, spread } from '../paintings/sheet.js';
import { createRandom } from '../../shared/random.js';
import { PLATE, TANK as NIGHT_TANK } from './bodies/night.js';
import { TANK as ROYAL_TANK } from './bodies/royal.js';
import { liftOff, SIDES } from './shapes.js';

// What is painted on or woven into some bikes, on one sheet for each look. All sizes are in metres.

const SHEET = { size: 0.5, pixels: 512 };
const LIFT = 0.0022;
// The flank of the tank from its lower edge up, and the oval plate below the seat.
const REGIONS = {
  tank: { x: 0, y: 0, width: 0.48, height: 0.27 },
  plate: { x: 0, y: 0.29, width: 0.22, height: 0.16 }
};

// The picture on both flanks of a `tank`, from its front to its back.
function createTankSkins(tank) {
  const { width, height } = REGIONS.tank;
  return SIDES.map((side) =>
    createSkin(SHEET.size, REGIONS.tank, {
      acrossAt: spread(0, width, 18),
      upAt: spread(0, height, 14),
      pointAt: (across, up) =>
        liftOff(
          tank,
          side * (0.985 - 0.93 * (up / height)),
          0.04 + (across / width) * 0.9,
          LIFT
        )
    })
  );
}

// The picture on the oval plates of the café racer.
function createPlateSkins() {
  const { width, height } = REGIONS.plate;
  const { y, z, out } = PLATE;
  return SIDES.map((side) =>
    createSkin(SHEET.size, REGIONS.plate, {
      acrossAt: [0, width],
      upAt: [0, height],
      pointAt: (across, up) => [
        side * (out + 0.0015),
        y - height / 2 + up,
        z - width / 2 + across
      ]
    })
  );
}

// A twig of jasmine along the flank of the tank, and a few flowers on the oval plate.
function paintNight(context) {
  paintRegion(context, SHEET.size, REGIONS.tank, () => {
    paintVine(
      context,
      [
        [0.47, 0.035],
        [0.36, 0.05],
        [0.25, 0.04],
        [0.15, 0.085],
        [0.07, 0.15],
        [0.03, 0.21]
      ],
      { size: 0.027, leafEvery: 0.026, flowerEvery: 0.058, width: 0.005, seed: 23 }
    );
    paintVine(
      context,
      [
        [0.16, 0.09],
        [0.2, 0.15],
        [0.17, 0.215]
      ],
      { size: 0.021, leafEvery: 0.024, flowerEvery: 0.06, width: 0.004, seed: 29 }
    );
  });
  paintRegion(context, SHEET.size, REGIONS.plate, () => {
    paintVine(
      context,
      [
        [0.03, 0.05],
        [0.09, 0.07],
        [0.14, 0.095],
        [0.195, 0.1]
      ],
      { size: 0.02, leafEvery: 0.024, flowerEvery: 0.2, width: 0.004, seed: 31 }
    );
    const random = createRandom(37);
    for (const [place, size] of [
      [[0.085, 0.085], 0.034],
      [[0.135, 0.065], 0.028]
    ])
      paintFlower(context, place, size, random);
  });
}

// The gold border of a Paithani along the lower edge of the tank, and small gold figures above it.
function paintRoyal(context) {
  paintRegion(context, SHEET.size, REGIONS.tank, () => {
    weaveButtis(context, {
      left: 0.03,
      right: 0.45,
      bottom: 0.115,
      top: 0.255,
      gap: 0.05,
      size: 0.019
    });
    weaveBorder(context, { left: 0, right: 0.48, bottom: 0.012, height: 0.085, seed: 5 });
  });
}

const ART = {
  night: {
    paint: paintNight,
    createSkins: () => [...createTankSkins(NIGHT_TANK), ...createPlateSkins()]
  },
  royal: { paint: paintRoyal, createSkins: () => createTankSkins(ROYAL_TANK) }
};

// The { shape, picture } of what is painted on a bike by the id of its look, or null if it is plain.
export function createBikeArt(id) {
  if (!ART[id]) return null;
  return {
    shape: mergeGeometries(ART[id].createSkins()),
    picture: getSheet(`bike ${id}`, SHEET.pixels, ART[id].paint)
  };
}
