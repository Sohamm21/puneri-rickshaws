// Where each part of a car lies in its picture, in pixels at full size. Places on the car are in metres:
// - side: [along z, up], the same for the left and the right
// - top: [along z, away from the middle], for the bonnet, the windscreen and the roof
// - front, rear: [away from the middle, up]
// - tailLamp, headLamp, brow: [round the corner, up], spread out by the design of each lamp
// - wheel: [round the wheel, out from its middle], see carWheelPaint.js
// - plate0 to plate3: a number plate each, from its middle
export const ATLAS = { width: 1024, height: 1180 };
export const PLATE_SIZE = { width: 0.5, height: 0.105 };

const REGIONS = {
  side: {
    left: 0,
    bottom: 0,
    columns: 1024,
    rows: 394,
    from: [-1.95, 0.15],
    scale: 262.5
  },
  top: {
    left: 0,
    bottom: 394,
    columns: 1024,
    rows: 184,
    from: [-1.95, -0.05],
    scale: [262.5, 200],
    isSymmetricUp: true
  },
  rear: {
    left: 0,
    bottom: 578,
    columns: 364,
    rows: 600,
    from: [-0.04, 0.15],
    scale: 400,
    isSymmetric: true
  },
  front: {
    left: 364,
    bottom: 578,
    columns: 364,
    rows: 360,
    from: [-0.04, 0.15],
    scale: 400,
    isSymmetric: true
  },
  // A little is left free around it, or the plates beside it would shine through from far away.
  wheel: {
    left: 664,
    bottom: 938,
    columns: 64,
    rows: 240,
    from: [-0.0035, -0.005],
    scale: [1000, 1090]
  }
};
const LAMP_SLOTS = {
  tailLamp: { left: 728, bottom: 578, columns: 296, rows: 330 },
  headLamp: { left: 728, bottom: 908, columns: 296, rows: 190 },
  brow: { left: 728, bottom: 1098, columns: 296, rows: 80 }
};
const PLATE_SLOT = { left: 364, bottom: 938, columns: 300, rows: 60 };
export const MOST_PLATES = 4;
// Metres of picture around the outline of a lamp.
const LAMP_MARGIN = 0.012;

// The part of the picture for a lamp, as large as fits.
export function fitLamp(slot, outline) {
  const [across, up] = [0, 1].map((axis) => outline.map((point) => point[axis]));
  const from = [across, up].map((values) => Math.min(...values) - LAMP_MARGIN);
  const width = Math.max(...across) + LAMP_MARGIN - from[0];
  const height = Math.max(...up) + LAMP_MARGIN - from[1];
  return { ...slot, from, scale: Math.min(slot.columns / width, slot.rows / height) };
}

// All parts of the picture of one body type, whose lamps have the outlines given by name.
export function createAtlas(lampOutlines) {
  const regions = { ...REGIONS };
  for (const [name, outline] of Object.entries(lampOutlines)) {
    regions[name] = fitLamp(LAMP_SLOTS[name], outline);
  }
  for (let i = 0; i < MOST_PLATES; i++) {
    regions[`plate${i}`] = {
      ...PLATE_SLOT,
      bottom: PLATE_SLOT.bottom + i * PLATE_SLOT.rows,
      from: [-PLATE_SLOT.columns / 1150, -PLATE_SLOT.rows / 1150],
      scale: 575
    };
  }
  return createPictureAtlas(regions, ATLAS);
}

// Finds places in a picture of `width` by `height` pixels that is made of `regions`, like the ones above.
export function createPictureAtlas(regions, { width, height }) {
  const getScales = ({ scale }) => (Array.isArray(scale) ? scale : [scale, scale]);

  // Position in the picture, from 0 to 1, of a place in metres.
  function getUv(name, x, y) {
    const region = regions[name];
    const [across, up] = getScales(region);
    return [
      (region.left + (x - region.from[0]) * across) / width,
      (region.bottom + (y - region.from[1]) * up) / height
    ];
  }

  // The same regions for a picture of `size` times the full size, for a paint board.
  function listAreas(size) {
    return Object.entries(regions).map(([name, region]) => {
      const pixels = ['left', 'bottom', 'columns', 'rows'].map((key) => [
        key,
        Math.round(region[key] * size)
      ]);
      const scale = getScales(region).map((value) => value * size);
      return [name, { ...region, ...Object.fromEntries(pixels), scale }];
    });
  }

  return { width, height, getUv, listAreas };
}
