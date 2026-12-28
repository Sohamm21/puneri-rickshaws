import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dressMaterial } from '../street/clothShader.js';
import { createPersonParts } from '../street/personModel.js';
import { mergePerson, PERSON_COLOURS } from '../street/personMesh.js';
import { createSeatedPose } from '../street/personPose.js';
import { addHead, addPlait, addPonytail, HAIR } from '../street/personHead.js';
import { addCap } from './cap.js';
import { addHelmet } from './helmet.js';
import { addScarf } from './scarf.js';

// Shirts of riders end above the elbow, and jackets at the wrist, at this height of somebody who
// stands.
const SLEEVE_END = 1.17;
const JACKET_SLEEVE_END = 0.88;
// Where hair comes out below a scarf.
const NAPE = 1.49;
// The middle of each grip of the handlebars.
const SCOOTER_GRIP = [0.285, 1.037, -0.413];
const MOTORBIKE_GRIP = [0.295, 1.026, -0.332];
const LENS_COLOUR = 0x15171a;
// How they sit on a scooter, as in personPose.js.
const SCOOTER_POSES = {
  man: createSeatedPose({
    hip: { y: 0.85, z: 0.25 },
    lean: 0.16,
    knee: [0.16, 0.8, -0.16],
    foot: [0.11, 0.33, -0.08],
    elbow: [0.4, 0.95, 0.05],
    hand: SCOOTER_GRIP
  }),
  // Upright and close to the handlebar, with her knees together.
  woman: createSeatedPose({
    hip: { y: 0.86, z: 0.19 },
    lean: 0.09,
    knee: [0.086, 0.81, -0.21],
    foot: [0.085, 0.33, -0.08],
    elbow: [0.31, 0.9, 0.02],
    hand: SCOOTER_GRIP,
    lap: { seatHeight: 0.81 }
  }),
  pillion: createSeatedPose({
    hip: { y: 0.9, z: 0.6 },
    lean: 0.06,
    knee: [0.25, 0.79, 0.21],
    foot: [0.23, 0.33, 0.3],
    elbow: [0.4, 1.0, 0.65],
    hand: [0.19, 1.0, 0.24],
    lap: { seatHeight: 0.875, nearest: 0.4 }
  })
};

// On a motorbike the knees are against the tank, and the feet on pegs beside the engine.
const MOTORBIKE_RIDER = createSeatedPose({
  hip: { y: 0.885, z: 0.2 },
  lean: 0.17,
  knee: [0.2, 0.75, -0.19],
  foot: [0.18, 0.295, 0.02],
  elbow: [0.42, 0.98, 0.0],
  hand: MOTORBIKE_GRIP
});
const POSES = {
  scooter: SCOOTER_POSES,
  motorbike: {
    man: MOTORBIKE_RIDER,
    woman: MOTORBIKE_RIDER,
    pillion: createSeatedPose({
      hip: { y: 0.925, z: 0.6 },
      lean: 0.06,
      knee: [0.26, 0.8, 0.21],
      foot: [0.23, 0.345, 0.36],
      elbow: [0.4, 1.02, 0.65],
      hand: [0.19, 1.03, 0.24],
      lap: { seatHeight: 0.89, nearest: 0.4 }
    })
  }
};

// Only the colours that a look has, so that the others stay as in personMesh.js.
function pickColours({ helmet, cap, scarf, gloves, jacket }) {
  const colours = { lenses: LENS_COLOUR, helmet, cap, gloves, jacket };
  if (scarf) colours[scarf.print] = scarf.colour;
  return Object.fromEntries(Object.entries(colours).filter(([, value]) => value));
}

// A rider as one of the PERSON_KINDS of personModel.js, who can also stand or fall. `look` is one
// of the riders of twoWheelerLooks.js.
export function describeRider(look) {
  const { trousers, isWoman, helmet, cap, scarf, gloves, jacket, hairBelow } = look;
  const kind = {
    isRider: true,
    isWoman,
    hair: isWoman ? 'long' : 'short',
    trousers,
    shoes: isWoman ? 'sandals' : 'shoes',
    sleeveEnd: jacket ? JACKET_SLEEVE_END : SLEEVE_END,
    hasSlits: isWoman,
    hasCollar: !isWoman,
    hasGloves: Boolean(gloves),
    hasJacket: Boolean(jacket),
    hasSunglasses: look.hasSunglasses,
    isNeckCovered: Boolean(scarf),
    colours: pickColours(look)
  };
  if (!helmet && !scarf && !cap) return kind;
  return {
    ...kind,
    addHeadwear(shape) {
      if (scarf) addScarf(shape, scarf.print);
      else addHead(shape);
      if (hairBelow === 'plait') addPlait(shape, NAPE);
      if (hairBelow === 'ponytail') addPonytail(shape, NAPE);
      if (cap) {
        HAIR.short(shape);
        addCap(shape);
      }
      if (helmet) {
        addHelmet(shape, {
          isOpen: Boolean(scarf || look.isHelmetOpen),
          hasStripe: look.hasHelmetStripe,
          hasStrap: !scarf
        });
      }
    }
  };
}

// Someone sitting on a two-wheeler, as one shape.
function createRider(look, pose, isNear) {
  const kind = { ...describeRider(look), isGripping: true };
  const parts = createPersonParts(kind, isNear ? 'near' : 'far');
  delete parts.phone;
  const colours = { ...PERSON_COLOURS, ...kind.colours, dyed: look.shirt };
  const geometry = mergePerson(parts, colours);
  geometry.setAttribute('rest', geometry.attributes.position.clone());
  return pose.bend(geometry);
}

// One mesh with the one or two people on a two-wheeler, the driver first. `model` is what they sit
// on: a 'scooter' or a 'motorbike'.
export function createRiders(people, isNear, model = 'scooter') {
  const riders = people.map((person, i) => {
    const pose = i > 0 ? 'pillion' : person.isWoman ? 'woman' : 'man';
    return createRider(person, POSES[model][pose], isNear);
  });
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    side: THREE.DoubleSide
  });
  return new THREE.Mesh(
    mergeGeometries(riders),
    dressMaterial(material, { isDetailed: isNear, hasOwnLimbs: true })
  );
}
