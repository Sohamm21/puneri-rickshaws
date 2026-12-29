import * as THREE from 'three';
import { mergeColoured } from '../../geometry.js';
import { createContactShadow } from '../contactShadow.js';
import { setLamps } from '../traffic/vehicleLamps.js';
import { createArches, createShell, createUnderside } from './carBody.js';
import { createFittings, createPlates } from './carFittings.js';
import { createLamps, findCarLamps } from './carLamps.js';
import { useCarPicture } from './carMaterial.js';
import { getCarBody, getCarPicture, listPlates } from './carPicture.js';
import { createDistantWheels, createWheels } from './carWheels.js';

const COLOURS = {
  gloss: 0x0b0c0e,
  plastic: 0x1c1d1f,
  chrome: 0xc4c7c9,
  mirror: 0x9aa4aa,
  steel: 0x8b9094,
  lamp: 0xe9eeee,
  tailLamp: 0xa3100e,
  plate: 0xe9e9e4,
  dark: 0x0e0f10,
  tyre: 0x1a1a1b,
  rim: 0xb9bdc0
};

const getPaintFinish = ({ isMetallic }) => (isMetallic ? 'metallicPaint' : 'paint');

// Merges parts into one mesh that shows the picture of the body type, over a soft shadow. Every level of detail
// uses this, so a car keeps its look when it swaps.
function assembleCar(parts, look) {
  const colours = { ...COLOURS, [getPaintFinish(look)]: look.colour };
  const car = new THREE.Group();
  setLamps(car, findCarLamps(getCarBody(look.shape)));
  const { children } = mergeColoured(colours, parts, 0.75);
  useCarPicture(children[0].material, getCarPicture(look.shape));
  car.add(...children, createContactShadow(2.5, 4.9, { y: 0.045, strength: 0.75 }));
  return car;
}

// A car with real wheels and wheel arches, for the near or the middle level of detail.
function createDetailedCar(look, detail) {
  const body = getCarBody(look.shape);
  const paint = getPaintFinish(look);
  const { lips, wells } = createArches(body, detail);
  const plate = listPlates(look.shape).findIndex(({ number }) => number === look.number);
  const { faces, backs } = createPlates(body, Math.max(0, plate));
  const parts = [
    {
      [paint]: [createShell(body, detail), ...lips],
      dark: [createUnderside(body.shape), ...wells, ...backs],
      plate: faces
    },
    createLamps(body, detail),
    ...createFittings(body, detail, { paint, isTaxi: look.isTaxi }),
    ...createWheels(body.shape, {
      steering: look.steering,
      isSteel: look.isTaxi,
      atlas: body.atlas,
      isNear: detail === 'near'
    })
  ];
  return assembleCar(parts, look);
}

// Car facing -z, as seen from beside it. A look is one of carLooks.js: `shape` names one of
// CAR_SHAPES, and `steering` turns the front wheels.
export const createCar = (look) => createDetailedCar(look, 'near');

// The same car with fewer triangles, from a few car lengths away.
export const createMiddleCar = (look) => createDetailedCar(look, 'middle');

// The same outline with hardly any triangles, for cars down the street. Its windows and doors are in the picture.
export function createDistantCar(look) {
  const body = getCarBody(look.shape);
  const parts = [
    { [getPaintFinish(look)]: [createShell(body, 'far')] },
    { tyre: createDistantWheels(body.shape) },
    createLamps(body, 'far')
  ];
  return assembleCar(parts, look);
}

// The models of a car by distance, for createDetailedInstances.
export function createCarLevels(look) {
  return [
    { model: createCar(look), upTo: 12 },
    { model: createMiddleCar(look), upTo: 60 },
    { model: createDistantCar(look) }
  ];
}
