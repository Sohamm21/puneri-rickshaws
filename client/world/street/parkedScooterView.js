import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';
import { createDetailedInstances } from '../../detailedInstances.js';
import { createDistantScooter, createScooter } from './scooterModel.js';
import { createVariants } from './variants.js';

// Most riders leave the handlebars turned left, because that is how they lock.
const SCOOTERS = [
  { colour: 0x1d1f23, steering: 0.55 },
  { colour: 0xd9d8d2, steering: 0.5 },
  { colour: 0x7f8488, steering: 0 },
  { colour: 0x1f3a66, steering: 0.6 },
  { colour: 0x7a1a1f, steering: 0.15 },
  { colour: 0x3b4046, steering: 0.45 },
  { colour: 0xe3e1da, steering: -0.2 },
  { colour: 0x2f6470, steering: 0.55 }
];
// Metres from the camera at which each model gives way to the next simpler one.
const SCOOTER_DETAIL = { near: 24, middle: 70 };
// Upright on the main stand, or leaning left on the side stand.
const SIDE_STAND_SHARE = 0.7;
const SIDE_STAND_LEAN = { least: 0.1, most: 0.2 };

const up = new THREE.Vector3();

// How far over a scooter leans, from its number between 0 and 1.
function getLean(lean) {
  if (lean > SIDE_STAND_SHARE) return 0;
  return lerp(SIDE_STAND_LEAN.least, SIDE_STAND_LEAN.most, lean / SIDE_STAND_SHARE);
}

// Every parked scooter on the street and its lanes. `moveScooter` draws one of them somewhere else,
// after it was hit.
export function createScooterView(parkedScooters) {
  const scooters = parkedScooters.map((scooter, index) => ({
    ...scooter,
    index,
    roll: getLean(scooter.lean)
  }));
  // The instances that draw each scooter, and its place among them.
  const copies = [];
  const group = new THREE.Group();
  group.add(
    ...createVariants(SCOOTERS, scooters, (look, placements) => {
      const instances = createDetailedInstances(
        [
          { model: createScooter(look), upTo: SCOOTER_DETAIL.near },
          { model: createScooter(look, 'middle'), upTo: SCOOTER_DETAIL.middle },
          { model: createDistantScooter(look) }
        ],
        placements
      );
      placements.forEach(({ index }, i) => (copies[index] = { instances, i }));
      return instances;
    })
  );

  // `position` and `rotation` are those of its body in parkedScooters.js.
  function moveScooter({ index, position: { x, y, z }, rotation }) {
    const { instances, i } = copies[index];
    // It only leans on its side stand while it is upright.
    const { roll } = scooters[index];
    const uprightness = Math.max(0, up.set(0, 1, 0).applyQuaternion(rotation).y);
    instances.moveCopy(i, { x, y, z, rotation, roll: roll * uprightness });
  }

  return { group, moveScooter };
}
