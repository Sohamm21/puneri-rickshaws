import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { lerp } from '../../../shared/math.js';
import { createDetailedInstances } from '../../detailedInstances.js';
import { createCar, createDistantCar } from './carModel.js';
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
// Mostly white and silver, as on any Indian street.
const CARS = [
  { shape: 'hatchback', colour: 0xdddcd6, steering: 0 },
  { shape: 'suv', colour: 0xe2e1dc, steering: 0.35 },
  { shape: 'sedan', colour: 0x9ba0a4, steering: 0 },
  { shape: 'hatchback', colour: 0x74191c, steering: -0.4 },
  { shape: 'sedan', colour: 0xd8d7d0, steering: 0.2 },
  { shape: 'suv', colour: 0x2b2f34, steering: 0 },
  { shape: 'hatchback', colour: 0x2f5377, steering: 0.4 },
  { shape: 'hatchback', colour: 0x83888c, steering: 0 },
  { shape: 'taxi', colour: 0xe6e6e1, steering: 0.15 }
];
const CAR_DETAIL_DISTANCE = 60;
// Distance between the left and right wheels.
const CAR_TRACK = 1.4;

const up = new THREE.Vector3();

// How far over a scooter leans, from its number between 0 and 1.
function getLean(lean) {
  if (lean > SIDE_STAND_SHARE) return 0;
  return lerp(SIDE_STAND_LEAN.least, SIDE_STAND_LEAN.most, lean / SIDE_STAND_SHARE);
}

// Height and tilt of a car with the wheels on one side up on the footpath.
function climbKerb({ kerbSide }) {
  return {
    y: (Math.abs(kerbSide) * STREET.footpathHeight) / 2,
    roll: kerbSide * Math.atan(STREET.footpathHeight / CAR_TRACK)
  };
}

// Every parked scooter and car on the street and its lanes. `moveScooter` draws one of the
// scooters somewhere else, after it was hit.
export function createParkedVehicles({ parkedScooters, parkedCars }) {
  const scooters = parkedScooters.map((scooter, index) => ({
    ...scooter,
    index,
    roll: getLean(scooter.lean)
  }));
  // The instances that draw each scooter, and its place among them.
  const copies = [];
  const cars = parkedCars.map((car) => ({ ...car, ...climbKerb(car) }));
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
    }),
    ...createVariants(CARS, cars, (look, placements) =>
      createDetailedInstances(
        [
          { model: createCar(look), upTo: CAR_DETAIL_DISTANCE },
          { model: createDistantCar(look) }
        ],
        placements
      )
    )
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
