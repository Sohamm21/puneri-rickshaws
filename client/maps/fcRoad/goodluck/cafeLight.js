import {
  createDayShare,
  createLampLight
} from '../../../world/street/litRooms/lampLight.js';
import { CORNER, getOutset, getPlace, FRONT_LENGTH } from './frontLine.js';

const TUBE_COLOUR = [1, 0.8, 0.54];
const DOWNLIGHT_COLOUR = [1, 0.84, 0.62];
const TUBE_POWER = 2;
const DOWNLIGHT_POWER = 0.45;
// Metres between the lamps under the sign.
const DOWNLIGHT_SPACING = 1.5;
// The tubes under the ceiling, turned along x or z.
export const TUBES = [
  { x: -5.6, y: 2.84, z: -2.7, isAcross: true },
  { x: -2.9, y: 2.84, z: -2.7, isAcross: true },
  { x: 0.1, y: 2.84, z: -2.4, isAcross: true },
  { x: 3.2, y: 2.84, z: -2.6, isAcross: true },
  { x: 5.2, y: 2.84, z: -4, isAcross: false },
  { x: 1.3, y: 2.84, z: -4.9, isAcross: true },
  { x: -4.4, y: 2.84, z: -4.9, isAcross: true }
];

export const DOWNLIGHTS = Array.from(
  { length: Math.floor(FRONT_LENGTH / DOWNLIGHT_SPACING) },
  (_, i) => ({ ...getPlace((i + 0.6) * DOWNLIGHT_SPACING, 0.24), y: 2.93 })
);

const LAMPS = [
  ...TUBES.map((lamp) => ({ ...lamp, colour: TUBE_COLOUR, power: TUBE_POWER })),
  ...DOWNLIGHTS.map((lamp) => ({
    ...lamp,
    colour: DOWNLIGHT_COLOUR,
    power: DOWNLIGHT_POWER
  }))
];

// The light of all lamps on a surface, and the share of the light of the sky in and in front of the cafe.
export const CAFE_LIGHT = {
  getLampLight: createLampLight(LAMPS),
  // The deepest place counts as the middle of the room for the round part as well.
  getDayShare: createDayShare(({ x, z }) => -getOutset(x, Math.max(z, CORNER.z)))
};
