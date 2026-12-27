import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';
import { createDetailedInstances } from '../../geometry.js';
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
const SCOOTER_DETAIL = { detailDistance: 22, areaSize: 20 };
// Upright on the main stand, or leaning left on the side stand.
const SIDE_STAND_SHARE = 0.7;
const SIDE_STAND_LEAN = { least: 0.1, most: 0.2 };
const CAR_COLOURS = [0xcfcfca, 0xd6d5cf, 0x9a9da0, 0x33363a, 0x6d1f20, 0x2a3f5e];

// How far over a scooter leans, from its number between 0 and 1.
function getLean(lean) {
  if (lean > SIDE_STAND_SHARE) return 0;
  return lerp(SIDE_STAND_LEAN.least, SIDE_STAND_LEAN.most, lean / SIDE_STAND_SHARE);
}

// Every parked scooter and car on the street and its lanes.
export function createParkedVehicles({ parkedScooters, parkedCars }) {
  const scooters = parkedScooters.map((scooter) => ({
    ...scooter,
    roll: getLean(scooter.lean)
  }));
  const cars = parkedCars.map((car) => ({
    ...car,
    yaw: car.yaw + (car.size - 0.5) * 0.08
  }));
  const group = new THREE.Group();
  group.add(
    ...createVariants(SCOOTERS, scooters, (look, placements) =>
      createDetailedInstances(
        { near: createScooter(look), far: createDistantScooter(look) },
        placements,
        SCOOTER_DETAIL
      )
    ),
    ...createVariants(CAR_COLOURS, cars, (colour, placements) =>
      createDetailedInstances(
        { near: createCar(colour), far: createDistantCar(colour) },
        placements
      )
    )
  );
  return group;
}
