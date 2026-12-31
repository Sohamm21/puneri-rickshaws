import { createAtlas } from './carAtlas.js';
import { CAR_FRONTS } from './carFronts.js';
import { paintFront } from './carFrontPaint.js';
import { paintHeadLamp, paintTailLamp } from './carLampPaint.js';
import { DRIVING_CAR_LOOKS, PARKED_CAR_LOOKS } from './carLooks.js';
import { paintRear } from './carRearPaint.js';
import { CAR_REARS } from './carRears.js';
import { createCarRelief } from './carRelief.js';
import { CAR_SHAPES } from './carShapes.js';
import { paintSide } from './carSidePaint.js';
import { createCarSurface } from './carSurface.js';
import { paintTop } from './carTopPaint.js';
import { paintWheel } from './carWheelPaint.js';
import { createPictureStore, finishSteps, paintAreasInSteps } from './pictureStore.js';
import { paintPlate } from './platePaint.js';

// The number plates that cars of a body type have, as { number, isTaxi }.
export function listPlates(name) {
  return [...PARKED_CAR_LOOKS, ...DRIVING_CAR_LOOKS]
    .filter(({ shape }) => shape === name)
    .map(({ number, isTaxi = false }) => ({ number, isTaxi }));
}

const bodies = new Map();

// Everything that all cars of a body type share: { shape, front, rear, surface, relief, atlas }.
export function getCarBody(name) {
  if (!bodies.has(name)) {
    const [shape, front, rear] = [CAR_SHAPES[name], CAR_FRONTS[name], CAR_REARS[name]];
    const lamps = { ...front.lamps, tailLamp: rear.lamp };
    const outlines = Object.fromEntries(
      Object.entries(lamps).map(([lamp, { outline }]) => [lamp, outline])
    );
    bodies.set(name, {
      shape,
      front,
      rear,
      surface: createCarSurface(shape),
      relief: createCarRelief(shape, rear),
      atlas: createAtlas(outlines)
    });
  }
  return bodies.get(name);
}

// The steps that paint the picture of a body type, `size` times as large as in carAtlas.js.
function paintInSteps(name, size) {
  const body = getCarBody(name);
  const painters = {
    side: (area) => paintSide(area, body),
    top: (area) => paintTop(area, body),
    front: (area) => paintFront(area, body),
    rear: (area) => paintRear(area, body),
    tailLamp: (area) => paintTailLamp(area, body.rear.lamp),
    headLamp: (area) => paintHeadLamp(area, body.front.lamps.headLamp),
    wheel: paintWheel
  };
  const { brow } = body.front.lamps;
  if (brow) painters.brow = (area) => paintHeadLamp(area, brow);
  listPlates(name).forEach((plate, i) => {
    painters[`plate${i}`] = (area) => paintPlate(area, plate);
  });
  return paintAreasInSteps(body.atlas, painters, size);
}

// Does all steps at once, and returns the picture.
export const paintCar = (name, size) => finishSteps(paintInSteps(name, size));

// The files with their pictures, by body type.
export const CAR_FILES = Object.fromEntries(
  Object.keys(CAR_SHAPES).map((name) => [name, `vehicles/${name}`])
);
const pictures = createPictureStore(paintInSteps, CAR_FILES);

// The picture of a body type as textures { colours, details }, painted now if `prepareCarPictures` has not.
export const getCarPicture = pictures.get;

// Starts to load the pictures of all body types, for prepareCarPictures.
export const requestCarPictures = () => pictures.request(Object.keys(CAR_SHAPES));

// Gets the pictures of all body types ready, with many breaks so that the page does not freeze.
export const prepareCarPictures = (pause) =>
  pictures.prepare(Object.keys(CAR_SHAPES), pause);
