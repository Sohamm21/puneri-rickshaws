// The old trees of FC Road. Sizes are in metres for a tree of scale 1. Each kind has a few shapes,
// and `share` is how common a shape is.
//
// `trunk`: height of the fork, and how far it has moved over the road and along it by then.
// `limbs`: `rise` is how much of their height they gain in the first half, and `lowest` where the
// first one leaves the trunk, as a share of its height.
// `crown`: how far it reaches over the `road`, back to the `wall` and `along` the road, its height
// in the middle and at the `edge`, and how far some clumps `drop` below the others. `spread` is how
// far the leaves of a clump lie from its middle.
// `leaves`: cards for each clump, their size, and the `picture` from leafTextures.js.
const FEATHERY = { picture: 'feather', perClump: 7, size: 2.3 };
const GLOSSY = { picture: 'leaf', perClump: 8, size: 2 };

const RAIN_TREES = [
  // Wide and flat, the shape that arches over the road.
  {
    share: 3,
    seed: 12,
    trunk: { height: 3.9, lean: 0.8, sway: 0.3 },
    limbs: { count: 5, radius: 0.24, rise: 0.62, lowest: 0.72 },
    crown: {
      clumps: 26,
      road: 8.6,
      wall: 4,
      along: 7.4,
      top: 11.2,
      edge: 7.6,
      drop: 1.5,
      spread: 1.5
    },
    leaves: { ...FEATHERY, tint: 0xdfe6cf }
  },
  // Leans far out from the houses.
  {
    share: 2,
    seed: 40,
    trunk: { height: 4.8, lean: 1.9, sway: -0.7 },
    limbs: { count: 4, radius: 0.25, rise: 0.55, lowest: 0.6 },
    crown: {
      clumps: 23,
      road: 9.6,
      wall: 3,
      along: 6.2,
      top: 12,
      edge: 7.8,
      drop: 1.9,
      spread: 1.6
    },
    leaves: { ...FEATHERY, tint: 0xd2ddc2 }
  },
  // Tall, with steep stems that part low down.
  {
    share: 2,
    seed: 77,
    trunk: { height: 2.9, lean: 0.35, sway: 0.5 },
    limbs: { count: 6, radius: 0.21, rise: 0.74, lowest: 0.85 },
    crown: {
      clumps: 25,
      road: 7.2,
      wall: 3.8,
      along: 6.4,
      top: 13.2,
      edge: 8.2,
      drop: 2.2,
      spread: 1.5
    },
    leaves: { ...FEATHERY, tint: 0xe2ead0 }
  }
];

// Banyans and peepals: dark, dense and round, some with hanging roots.
const BANYANS = [
  {
    share: 1,
    seed: 23,
    hangingRoots: 12,
    trunk: { height: 3, lean: 0.4, sway: -0.3 },
    limbs: { count: 6, radius: 0.27, rise: 0.6, lowest: 0.75 },
    crown: {
      clumps: 24,
      road: 6.6,
      wall: 3.8,
      along: 5.8,
      top: 11,
      edge: 6.7,
      drop: 1,
      spread: 1.4
    },
    leaves: { ...GLOSSY, tint: 0xcfd8c4 }
  },
  {
    share: 1,
    seed: 58,
    hangingRoots: 0,
    trunk: { height: 4.2, lean: 0.9, sway: 0.6 },
    limbs: { count: 5, radius: 0.2, rise: 0.7, lowest: 0.65 },
    crown: {
      clumps: 20,
      road: 5.4,
      wall: 3.4,
      along: 4.8,
      top: 12.4,
      edge: 7,
      drop: 1.2,
      spread: 1.3
    },
    leaves: { ...GLOSSY, tint: 0xdde4c6 }
  }
];

// Gulmohars: smaller, thin and light green, with sky between their branches.
const GULMOHARS = [
  {
    share: 2,
    seed: 91,
    trunk: { height: 3.4, lean: 1.1, sway: -0.4 },
    limbs: { count: 4, radius: 0.17, rise: 0.66, lowest: 0.7 },
    crown: {
      clumps: 17,
      road: 6.4,
      wall: 3.4,
      along: 5.6,
      top: 9,
      edge: 7,
      drop: 0.7,
      spread: 1.4
    },
    leaves: { ...FEATHERY, perClump: 6, size: 2.1, tint: 0xf4f7d8 }
  }
];

export const TREE_KINDS = [...RAIN_TREES, ...BANYANS, ...GULMOHARS];
