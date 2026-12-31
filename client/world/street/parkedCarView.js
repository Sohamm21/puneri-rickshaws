import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { patientPause } from '../../patientPause.js';
import { createDetailedInstances } from '../../detailedInstances.js';
import { createIndicatorLights } from '../traffic/indicatorLights.js';
import { PARKED_CAR_LOOKS } from './carLooks.js';
import { createCarLevels } from './carModel.js';
import { letBodyRock } from './rockingBody.js';
import { createVariants } from './variants.js';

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

// Takes the soft shadow off a model and returns it.
function takeShadow(model) {
  const shadow = model.children.find(({ material }) => material.transparent);
  model.remove(shadow);
  return shadow;
}

// Every parked car on the street and its lanes, one look at a time with a pause after each.
export async function createCarView(parkedCars) {
  const stances = parkedCars.map(climbKerb);
  // The instances that draw each car, its place among them, and where its indicators are.
  const copies = [];
  const cars = parkedCars.map((car, index) => ({ ...car, ...stances[index], index }));
  const hazardLights = createIndicatorLights(MOST_ALARMED * LIGHTS_PER_CAR);
  const group = new THREE.Group();
  const looks = createVariants(PARKED_CAR_LOOKS, cars, (look, placements) => ({
    look,
    placements
  }));
  // It is the same for all cars, so one draw call is enough for it.
  const shadow = new THREE.Group();
  for (const { look, placements } of looks) {
    const levels = createCarLevels(look);
    for (const { model } of levels) {
      const own = takeShadow(model);
      if (shadow.children.length === 0) shadow.add(own);
      letBodyRock(model);
    }
    const instances = createDetailedInstances(levels, placements, { isRocking: true });
    const { indicators } = levels[0].model.userData;
    placements.forEach(({ index }, i) => (copies[index] = { instances, i, indicators }));
    group.add(instances);
    await patientPause();
  }
  const shadows = createDetailedInstances([{ model: shadow }], cars);
  group.add(shadows, hazardLights.points);

  // Draws the cars that were hit, as listed by `getMoved` in parkedCars.js. Call it once per frame,
  // also if there are none, or hazard lights would stay on.
  function showMoved(moved, frameTime) {
    const blinking = [];
    for (const { index, x, z, yaw, lift, lean, pitch, roll, isAlarmed } of moved) {
      const { instances, i, indicators } = copies[index];
      const stance = stances[index];
      const place = { x, y: stance.y + lift, z, yaw, roll: stance.roll + lean };
      instances.moveCopy(i, { ...place, sway: { pitch, roll } });
      shadows.moveCopy(index, place);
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
