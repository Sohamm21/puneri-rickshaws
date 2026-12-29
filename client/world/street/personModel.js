import { clamp } from '../../../shared/math.js';
import { JOINTS } from './bodyShape.js';
import { SURFACES } from './clothShader.js';
import { addBackpack, addDupatta, addSaree, addTop } from './personClothes.js';
import { addDistantPerson } from './personDistant.js';
import { addHead, HAIR } from './personHead.js';
import { addArms, addFootwear, addTrousers } from './personLimbs.js';
import { createParts, mergePerson, PERSON_COLOURS } from './personMesh.js';
import { createRounded } from './roundedShape.js';
import { addSunJacket } from './sunJacket.js';
import { createWalkingMaterial, createWalkingShadowMaterial } from './walkCycle.js';

const SHIRT_HEM = 0.83;
const LEG_SWING = 0.45;
const KNEE_BEND = -0.95;
const ARM_SWING = 0.5;
const ELBOW_BEND = 0.5;
// A saree only allows short steps.
const SAREE_SWING = 0.3;
const SAREE_HEM_DEPTH = 0.185;
// Round shapes get this share of their sides.
const SIDES_SHARE = { close: 1.5, near: 1, far: 0.45 };

const leg =
  (swing = LEG_SWING, bend = KNEE_BEND) =>
  (side) =>
  () => ({ limb: [side * swing, JOINTS.hip.y, JOINTS.knee.y, bend], push: 0 });
// Arms swing against the leg on the same side.
const arm = (side) => () => ({
  limb: [-side * ARM_SWING, JOINTS.shoulder.y, JOINTS.elbow.y, ELBOW_BEND],
  push: 0
});
// Loose cloth below the hips, pushed out by legs that swing by `swing`.
const drape =
  (swing = LEG_SWING) =>
  (halfDepth) =>
  (x, y, z) => ({
    limb: [0, JOINTS.hip.y, 0, 0],
    push: clamp(z / halfDepth, -1, 1) * swing
  });

// Who walks down the street: mostly students, with everyone else in between. `second` names the colour
// that people.js can change for each person: trousers, a stole or a blouse.
export const PERSON_KINDS = [
  {
    hair: 'short',
    trousers: 'denim',
    second: 'denim',
    shoes: 'sneakers',
    sleeveEnd: 1.17,
    hasBackpack: true
  },
  {
    hair: 'long',
    isWoman: true,
    trousers: 'charcoal',
    shoes: 'sandals',
    sleeveEnd: 1.0,
    topHem: 0.58,
    dupatta: 'maroon',
    second: 'maroon'
  },
  {
    hair: 'long',
    isWoman: true,
    trousers: 'denim',
    second: 'denim',
    shoes: 'sneakers',
    sleeveEnd: 1.2,
    hasBackpack: true
  },
  {
    hair: 'short',
    trousers: 'khaki',
    second: 'khaki',
    shoes: 'shoes',
    sleeveEnd: 0.88,
    hasCollar: true,
    hasPocket: true,
    hasMoustache: true,
    stubble: 0.45
  },
  {
    hair: 'bun',
    isWoman: true,
    isSaree: true,
    second: 'maroon',
    shoes: 'sandals',
    sleeveEnd: 1.24
  },
  {
    hair: 'topi',
    colours: { hair: 0x6f6b66 },
    trousers: 'white',
    shoes: 'sandals',
    sleeveEnd: 0.88,
    topHem: 0.55,
    hasCollar: true,
    hasMoustache: true,
    stubble: 0.1
  }
];

// The shapes of a person who stands about 1.74 m tall and faces -z, listed by colour. `detail` is
// 'close' for the driver, 'near', or 'far' with fewer sides to every shape and no face. Riders have
// an `addHeadwear` instead of `hair`, and `isGripping` hands hold a bar. With a
// `thumbTip` of [x, y, z] the left thumb is stretched out to there.
export function createPersonParts(kind, detail) {
  const { parts, add } = createParts();
  const shape = {
    ...kind,
    add,
    isDetailed: detail !== 'far',
    isClose: detail === 'close',
    rounded: createRounded(SIDES_SHARE[detail])
  };
  if (kind.addHeadwear) {
    kind.addHeadwear(shape);
  } else {
    addHead(shape);
    HAIR[kind.hair](shape);
  }
  addArms(shape, {
    sleeveColour: kind.isSaree ? 'maroon' : kind.hasJacket ? 'jacket' : 'dyed',
    sleeveEnd: kind.sleeveEnd,
    swingFor: arm
  });
  if (kind.isSaree) {
    addSaree(shape, {
      colour: 'dyed',
      blouseColour: 'maroon',
      drape: drape(SAREE_SWING),
      hemDepth: SAREE_HEM_DEPTH
    });
  } else {
    addTrousers(shape, kind.trousers, leg());
    addTop(shape, {
      colour: 'dyed',
      hemY: kind.topHem ?? SHIRT_HEM,
      drape: drape(),
      hasCollar: kind.hasCollar,
      hasPocket: kind.hasPocket
    });
  }
  addFootwear(shape, kind.shoes, kind.isSaree ? leg(SAREE_SWING, 0) : leg());
  if (kind.hasJacket) addSunJacket(shape);
  if (kind.dupatta) addDupatta(shape, kind.dupatta);
  if (kind.hasBackpack) addBackpack(shape);
  return parts;
}

// Everybody from far away: in a shirt, in a kurta or in a saree. The colours do the rest.
const DISTANT_KINDS = [
  { topHem: 0.83 },
  { topHem: 0.56 },
  { topHem: 0.04, isSaree: true }
];

// Which of the three somebody of a kind looks like from far away, and what the second colour is there if
// it is not their own: the stole of a salwar suit cannot be seen, but her trousers can.
export function getDistantLook(kind) {
  if (kind.isSaree) return { number: 2, second: null };
  const isTrousers = kind.second === kind.trousers;
  const second = isTrousers ? null : PERSON_COLOURS[kind.trousers];
  return { number: kind.topHem ? 1 : 0, second };
}

// The models for DISTANT_KINDS, with the same as createPersonModel.
export function createDistantModels() {
  return DISTANT_KINDS.map((kind) => {
    const { parts, add } = createParts();
    const swing = kind.isSaree ? SAREE_SWING : LEG_SWING;
    const legs = { swing, bend: kind.isSaree ? 0 : KNEE_BEND };
    const limbs = { leg: leg(swing, legs.bend), arm, drape: drape(swing) };
    addDistantPerson({ add }, kind, limbs);
    return {
      geometry: mergePerson(parts, PERSON_COLOURS),
      secondColour: PERSON_COLOURS.khaki,
      material: createWalkingMaterial(legs, false),
      shadowMaterial: createWalkingShadowMaterial(legs)
    };
  });
}

// Somebody who walks, runs and falls, moved by walkCycle.js.
export function createPersonModel(kind, { isDetailed }) {
  const parts = createPersonParts(kind, isDetailed ? 'near' : 'far');
  const colours = { ...PERSON_COLOURS, ...kind.colours };
  const { second = null } = kind;
  const secondColour = colours[second] ?? 0;
  if (second) {
    // Only the shading is baked. The crowd says which colour it is.
    colours[second] = 0xffffff;
    for (const { attributes } of parts[second] ?? []) {
      const { surface } = attributes;
      for (let i = 0; i < surface.count; i++) surface.setX(i, SURFACES.second);
    }
  }
  const geometry = mergePerson(parts, colours);
  const legs = kind.isSaree
    ? { swing: SAREE_SWING, bend: 0 }
    : { swing: LEG_SWING, bend: KNEE_BEND, isRider: kind.isRider };
  return {
    geometry,
    secondColour,
    material: createWalkingMaterial(legs, isDetailed),
    shadowMaterial: createWalkingShadowMaterial(legs)
  };
}
