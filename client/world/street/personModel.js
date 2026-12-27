import { clamp } from '../../../shared/math.js';
import { box, loft, mergeColoured } from '../../geometry.js';
import { addHead, HAIR } from './personHead.js';
import { createRounded } from './roundedShape.js';
import {
  createWalkingMaterial,
  createWalkingShadowMaterial,
  setMovement,
  SURFACES
} from './walkCycle.js';

const SIDES = [-1, 1];
const HIP_Y = 0.92;
const SHIRT_HEM = 0.85;
const KNEE_Y = 0.5;
const SHOULDER_Y = 1.4;
const ELBOW_Y = 1.13;
const LEG_SWING = 0.45;
const KNEE_BEND = -0.95;
const ARM_SWING = 0.5;
// Cloth needs enough sides to go round the legs without cutting through them.
const MIN_CLOTH_SIDES = 9;
// A saree only allows short steps.
const SAREE_SWING = 0.3;

const COLOURS = {
  skin: 0x8f6244,
  hair: 0x17120f,
  eyes: 0x120e0c,
  eyeWhites: 0xd9d2c6,
  lips: 0x7a3b33,
  phone: 0x15171a,
  white: 0xdedad0,
  denim: 0x2f3e59,
  khaki: 0x7d6c52,
  charcoal: 0x2b2b2e,
  maroon: 0x6d2338,
  shoes: 0x2a211c,
  sneakers: 0xb9b5aa,
  sandals: 0x5b3c28,
  grey: 0x77736d,
  bag: 0x23303b,
  // Replaced by each person's own colour.
  dyed: 0xffffff
};

const SURFACE_BY_COLOUR = {
  dyed: SURFACES.clothes,
  skin: SURFACES.skin,
  phone: SURFACES.phone
};

const swingLeg = (swing, bend) => () => ({ limb: [swing, HIP_Y, KNEE_Y, bend], push: 0 });
const still = () => ({ limb: [0, 0, 0, 0], push: 0 });
const leg = (side) => swingLeg(side * LEG_SWING, KNEE_BEND);
// Arms swing against the leg on the same side.
const arm = (side) => () => ({
  limb: [-side * ARM_SWING, SHOULDER_Y, ELBOW_Y, 0.5],
  push: 0
});
// Loose cloth below the hips, pushed out by legs that swing by `swing`.
const drape =
  (halfDepth, swing = LEG_SWING) =>
  (x, y, z) => ({
    limb: [0, HIP_Y, 0, 0],
    push: clamp(z / halfDepth, -1, 1) * swing
  });

// Collects shapes by colour, noting how each one moves.
function createParts() {
  const parts = {};
  function add(colour, geometry, limb = still) {
    parts[colour] ??= [];
    parts[colour].push(
      setMovement(geometry, limb, SURFACE_BY_COLOUR[colour] ?? SURFACES.plain)
    );
  }
  return { parts, add };
}

// Skin starts just inside the sleeve, so there is nothing underneath to poke through.
function addArms({ add, rounded }, sleeveColour, sleeveEnd) {
  const isLongSleeve = sleeveEnd < ELBOW_Y;
  for (const side of SIDES) {
    const swing = arm(side);
    const elbow = (halfWidth) => [
      side * 0.228,
      ELBOW_Y,
      0.004,
      halfWidth,
      halfWidth + 0.003
    ];
    add(
      'skin',
      rounded([
        // Fingers, palm and wrist, then the forearm.
        [side * 0.222, 0.735, -0.03, 0.007, 0.018],
        [side * 0.224, 0.775, -0.028, 0.012, 0.031],
        [side * 0.226, 0.82, -0.02, 0.015, 0.035],
        [side * 0.228, 0.87, -0.01, 0.019, 0.025],
        [side * 0.23, isLongSleeve ? 0.92 : 1.03, 0, 0.03, 0.034],
        ...(isLongSleeve ? [] : [elbow(0.034)]),
        [side * 0.228, Math.max(sleeveEnd + 0.03, 0.95), 0, 0.035, 0.038]
      ]),
      swing
    );
    add(
      'skin',
      rounded(
        [
          [side * 0.216, 0.775, -0.062, 0.007, 0.008],
          [side * 0.22, 0.84, -0.04, 0.011, 0.013]
        ],
        5
      ),
      swing
    );
    add(
      sleeveColour,
      rounded(
        [
          [
            side * 0.23,
            sleeveEnd,
            0,
            isLongSleeve ? 0.036 : 0.05,
            isLongSleeve ? 0.041 : 0.055
          ],
          ...(isLongSleeve ? [elbow(0.048)] : []),
          [side * 0.218, 1.29, 0.002, 0.053, 0.06],
          [side * 0.196, 1.38, 0.002, 0.054, 0.064],
          [side * 0.165, 1.425, 0.004, 0.045, 0.056],
          [side * 0.12, 1.445, 0.006, 0.02, 0.035]
        ],
        10
      ),
      swing
    );
  }
  add('phone', box(0.07, 0.145, 0.012, 0.215, 0.78, -0.07), arm(1));
}

function addShoes({ add, rounded }, colour, swingFor) {
  for (const side of SIDES) {
    add(
      colour,
      rounded(
        [
          [side * 0.088, 0, -0.045, 0.041, 0.128],
          [side * 0.088, 0.03, -0.045, 0.045, 0.132],
          [side * 0.088, 0.062, -0.022, 0.041, 0.1],
          [side * 0.088, 0.1, 0.012, 0.04, 0.055]
        ],
        10
      ),
      swingFor(side)
    );
  }
}

function addTrousers({ add, rounded }, colour) {
  for (const side of SIDES) {
    add(
      colour,
      rounded(
        [
          [side * 0.088, 0.055, 0.006, 0.054, 0.066],
          [side * 0.088, 0.28, 0.008, 0.055, 0.064],
          [side * 0.087, KNEE_Y, 0, 0.058, 0.064],
          [side * 0.084, 0.7, 0, 0.07, 0.072],
          [side * 0.074, 0.92, 0, 0.074, 0.076]
        ],
        10
      ),
      leg(side)
    );
  }
}

const TORSO_TOP = [
  [0, 1.05, 0, 0.148, 0.106],
  [0, 1.17, -0.004, 0.158, 0.113],
  [0, 1.28, -0.006, 0.174, 0.119],
  [0, 1.37, 0, 0.182, 0.1],
  [0, 1.42, 0.004, 0.142, 0.08],
  [0, 1.45, 0.006, 0.086, 0.067],
  [0, 1.468, 0.008, 0.055, 0.057]
];

function addCollar({ add, rounded }, colour) {
  add(
    colour,
    rounded(
      [
        [0, 1.445, 0.006, 0.075, 0.074],
        [0, 1.482, 0.01, 0.057, 0.061]
      ],
      10
    )
  );
}

// Shirts and kurtas are the same garment, cut at a different height.
function addTop({ add, rounded }, hemY) {
  const flare = (HIP_Y - hemY) * 0.12;
  const halfDepth = 0.142 + flare;
  add(
    'dyed',
    rounded(
      [[0, hemY, 0, 0.18 + flare, halfDepth], [0, HIP_Y, 0, 0.174, 0.136], ...TORSO_TOP],
      12,
      MIN_CLOTH_SIDES
    ),
    drape(halfDepth)
  );
}

function addSaree(shape) {
  const { add, rounded } = shape;
  const hemDepth = 0.185;
  const swayingCloth = drape(hemDepth, SAREE_SWING);
  add(
    'dyed',
    rounded(
      [
        [0, 0.05, 0, 0.18, hemDepth],
        [0, 0.45, 0, 0.172, 0.155],
        [0, HIP_Y, 0, 0.178, 0.135],
        [0, 1.08, 0, 0.158, 0.114]
      ],
      12,
      MIN_CLOTH_SIDES
    ),
    swayingCloth
  );
  add('maroon', rounded(TORSO_TOP, 12));
  // The loose end goes up across the chest, over the left shoulder and down the back.
  const pallu = [
    [0.1, 1.04, -0.125, 0.09],
    [0.02, 1.2, -0.137, 0.1],
    [-0.08, 1.37, -0.125, 0.09],
    [-0.12, 1.47, -0.07, 0.08],
    [-0.12, 1.49, 0.03, 0.08],
    [-0.11, 1.4, 0.105, 0.09],
    [-0.09, 1.2, 0.132, 0.1],
    [-0.08, HIP_Y, 0.155, 0.11],
    [-0.08, 0.62, 0.19, 0.11]
  ];
  add(
    'dyed',
    loft(
      pallu.map(([x, y, z, half]) => [x - half, x + half].map((edge) => [edge, y, z]))
    ),
    swayingCloth
  );
  addShoes(shape, 'sandals', (side) => swingLeg(side * SAREE_SWING, 0));
}

function addBackpack(shape) {
  const { add, rounded } = shape;
  add(
    'bag',
    rounded([
      [0, 0.98, 0.17, 0.12, 0.06],
      [0, 1.02, 0.18, 0.15, 0.09],
      [0, 1.3, 0.17, 0.14, 0.08],
      [0, 1.42, 0.13, 0.08, 0.04]
    ])
  );
  // Straps lie on the chest and go over the shoulders.
  const strap = [
    [1.08, -0.095],
    [1.26, -0.115],
    [1.38, -0.096],
    [1.46, -0.03],
    [1.44, 0.1]
  ];
  for (const side of SIDES) {
    const edges = [side * 0.09 - 0.02, side * 0.09 + 0.02];
    add('bag', loft(strap.map(([y, z]) => edges.map((x) => [x, y, z]))));
  }
}

// Who walks down FC Road: mostly students, with everyone else in between.
export const PERSON_KINDS = [
  {
    hair: 'short',
    trousers: 'denim',
    shoes: 'sneakers',
    sleeveEnd: 1.2,
    hasBackpack: true
  },
  {
    hair: 'long',
    isWoman: true,
    trousers: 'charcoal',
    shoes: 'sandals',
    sleeveEnd: 1.17,
    topHem: 0.6
  },
  {
    hair: 'long',
    isWoman: true,
    trousers: 'denim',
    shoes: 'sneakers',
    sleeveEnd: 1.22,
    hasBackpack: true
  },
  {
    hair: 'short',
    trousers: 'khaki',
    shoes: 'shoes',
    sleeveEnd: 0.93,
    hasCollar: true
  },
  { hair: 'bun', isWoman: true, isSaree: true, sleeveEnd: 1.24 },
  {
    hair: 'topi',
    hairColour: 'grey',
    trousers: 'white',
    shoes: 'sandals',
    sleeveEnd: 0.92,
    topHem: 0.55,
    hasCollar: true
  }
];

// Stands about 1.7 m tall, facing -z. The plain version, for people far away, has fewer sides
// to every shape and no face. Riders who fell off have an `addHeadwear` instead of `hair`, and more
// `colours` for it.
export function createPersonModel(kind, { isDetailed }) {
  const { parts, add } = createParts();
  const shape = { add, isDetailed, rounded: createRounded(isDetailed ? 1 : 0.45) };
  const hairShape = {
    ...shape,
    add: (colour, ...rest) =>
      add(colour === 'hair' ? (kind.hairColour ?? 'hair') : colour, ...rest)
  };
  if (kind.addHeadwear) {
    kind.addHeadwear(shape, hairShape);
  } else {
    addHead(hairShape);
    HAIR[kind.hair](hairShape);
  }
  addArms(shape, kind.isSaree ? 'maroon' : 'dyed', kind.sleeveEnd);
  if (kind.isSaree) {
    addSaree(shape);
  } else {
    addTrousers(shape, kind.trousers);
    addShoes(shape, kind.shoes, leg);
    addTop(shape, kind.topHem ?? SHIRT_HEM);
  }
  if (kind.hasCollar) addCollar(shape, 'dyed');
  if (kind.hasBackpack) addBackpack(shape);

  const [{ geometry }] = mergeColoured({ ...COLOURS, ...kind.colours }, [parts]).children;
  const legs = kind.isSaree
    ? { swing: SAREE_SWING, bend: 0 }
    : { swing: LEG_SWING, bend: KNEE_BEND, isRider: kind.isRider };
  return {
    geometry,
    material: createWalkingMaterial(legs),
    shadowMaterial: createWalkingShadowMaterial(legs)
  };
}
