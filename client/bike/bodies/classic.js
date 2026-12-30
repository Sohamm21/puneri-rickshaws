import {
  COWL,
  createCowl,
  createGrabRail,
  createSeatAndTail,
  createTank,
  TANK
} from '../bodywork.js';
import { createCrashGuard, createEngine, createExhaust } from '../engine.js';
import { createFillerCap } from '../fillerCap.js';
import { createFrame, createRearEnd, createShocks } from '../frame.js';
import {
  createCowlFlash,
  createFrontPlate,
  createRearPlate,
  createTankFlashes
} from '../labels.js';
import { createBarAndMirrors, createFork, createFrontIndicators } from '../steering.js';
import { createRunningGear } from './parts.js';

// The black and yellow commuter that every bike taxi was at first.
export function createClassicBody() {
  return {
    ...createRunningGear(),
    bodywork: [
      createTank(),
      createFillerCap(TANK),
      createSeatAndTail(),
      createGrabRail(),
      ...createEngine(),
      createExhaust(),
      createCrashGuard(),
      createFrame(),
      createShocks(),
      createRearEnd()
    ],
    steering: [
      ...createFork(),
      createCowl(),
      ...createBarAndMirrors(),
      createFrontIndicators()
    ],
    labels: {
      body: [...createTankFlashes(TANK, { lift: 0.0215 }), createRearPlate()],
      steering: [createCowlFlash(COWL), createFrontPlate()]
    }
  };
}
