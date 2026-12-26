import * as THREE from 'three';
import { createDetailedInstances } from '../../geometry.js';
import { createCar, createDistantCar } from './carModel.js';
import { createDistantScooter, createScooter } from './scooterModel.js';
import { createVariants } from './variants.js';

const SCOOTER_COLOURS = [0x24272b, 0x8a8d90, 0x1f3557, 0x6e1c1c, 0xd5d4ce, 0x303236];
const CAR_COLOURS = [0xcfcfca, 0xd6d5cf, 0x9a9da0, 0x33363a, 0x6d1f20, 0x2a3f5e];
// Riders leave them slanted, not square to the kerb.
const SCOOTER_SLANT = 0.45;

export function createParkedVehicles({ parkedScooters, parkedCars }) {
  const scooters = parkedScooters.map((scooter) => {
    const noseToKerb = scooter.side === 'east' ? -1 : 1;
    const slant = SCOOTER_SLANT + (scooter.size - 0.5) * 0.25;
    return { ...scooter, yaw: scooter.yaw + noseToKerb * (Math.PI / 2 - slant) };
  });
  const cars = parkedCars.map((car) => ({
    ...car,
    yaw: car.yaw + (car.size - 0.5) * 0.08
  }));
  const group = new THREE.Group();
  group.add(
    ...createVariants(SCOOTER_COLOURS, scooters, (colour, placements) =>
      createDetailedInstances(
        { near: createScooter(colour), far: createDistantScooter(colour) },
        placements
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
