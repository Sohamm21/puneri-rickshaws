import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { createDetailedInstances } from '../../detailedInstances.js';
import { createIndicatorLights } from '../traffic/indicatorLights.js';
import { createCar, createDistantCar } from './carModel.js';
import { letBodyRock } from './rockingBody.js';
import { createVariants } from './variants.js';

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
// Hazard lights are only drawn for this many cars at once.
const MOST_ALARMED = 8;
// An indicator light has room for two lamps, and hazard lights need four.
const LIGHTS_PER_CAR = 2;

// Height and tilt of a car with the wheels on one side up on the footpath.
function climbKerb({ kerbSide }) {
  return {
    y: (Math.abs(kerbSide) * STREET.footpathHeight) / 2,
    roll: kerbSide * Math.atan(STREET.footpathHeight / CAR_TRACK)
  };
}

// Every parked car on the street and its lanes.
export function createCarView(parkedCars) {
  const stances = parkedCars.map(climbKerb);
  // The instances that draw each car, its place among them, and where its indicators are.
  const copies = [];
  const cars = parkedCars.map((car, index) => ({ ...car, ...stances[index], index }));
  const hazardLights = createIndicatorLights(MOST_ALARMED * LIGHTS_PER_CAR);
  const group = new THREE.Group();
  group.add(
    ...createVariants(CARS, cars, (look, placements) => {
      const nearModel = letBodyRock(createCar(look));
      const instances = createDetailedInstances(
        [
          { model: nearModel, upTo: CAR_DETAIL_DISTANCE },
          { model: letBodyRock(createDistantCar(look)) }
        ],
        placements,
        { isRocking: true }
      );
      const { indicators } = nearModel.userData;
      placements.forEach(
        ({ index }, i) => (copies[index] = { instances, i, indicators })
      );
      return instances;
    }),
    hazardLights.points
  );

  // Draws the cars that were hit, as listed by `getMoved` in parkedCars.js. Call it once per frame,
  // also if there are none, or hazard lights would stay on.
  function showMoved(moved, frameTime) {
    const blinking = [];
    for (const { index, x, z, yaw, lift, lean, pitch, roll, isAlarmed } of moved) {
      const { instances, i, indicators } = copies[index];
      const stance = stances[index];
      const place = { x, y: stance.y + lift, z, yaw, roll: stance.roll + lean };
      instances.moveCopy(i, { ...place, sway: { pitch, roll } });
      if (!isAlarmed) continue;
      blinking.push({
        vehicle: { look: 0 },
        place: { ...place, pitch, roll: place.roll + roll },
        lamps: indicators,
        side: 0
      });
    }
    hazardLights.update(blinking.slice(0, MOST_ALARMED), frameTime);
  }

  return { group, showMoved };
}
