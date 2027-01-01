import { easeBetween, lerp } from '../../../../shared/math.js';
import { softenLamp } from '../effects/beamGlare.js';
import { createWheelEffects, hangDust } from '../effects/driving.js';
import { createTrack } from '../track.js';
import { OURS } from './cast.js';
import { gap } from './gap.js';
import { chooseTraffic, slowDown } from './tools.js';

const START = 573;
const STREET_LAMP = { colour: [13, 8.5, 5], reach: 24 };
// Where the camera stands on the road.
const CAMERA = { along: 589.5, offset: 2.2 };

// For the advertisement: an auto slides broadside past the camera in the evening. Its lamps sweep over the lens and light up
// its own tyre smoke.
export const beamDrift = {
  timeOfDay: 'blue',
  vehicle: 'auto',
  looks: 48,
  seconds: 1.75,
  clears: gap.clears,
  finish: { exposure: 1.2, vignette: 0.5 },
  direct(kit) {
    const { at, onRoad, effects, actors, stage, over } = kit;
    const hero = createTrack({
      points: onRoad(
        [
          [-1.5, -21, -2.4],
          [0, 0, -2.3],
          [0.5, 6.8, -1.9],
          [1, 13.2, -0.9],
          [1.5, 19, -0.7],
          [2, 24.5, -1.2],
          [2.8, 34, -1.6]
        ].map(([t, ahead, offset]) => ({ t, along: START + ahead, offset }))
      ),
      slide: [
        [0.05, 0],
        [0.3, 0.16],
        [0.85, -0.82],
        [1.3, -0.95],
        [1.9, -0.1]
      ],
      skid: [
        [0.15, 0],
        [0.4, 1],
        [1.6, 1],
        [2.1, 0]
      ],
      lean: [
        [0.2, 0],
        [0.6, -0.14],
        [1.2, -0.1],
        [1.7, 0.05],
        [2, 0]
      ]
    });
    const wheels = createWheelEffects(effects, { index: 0, dust: 2.2, smoke: 2.2 });
    return {
      cast: {
        hero,
        look: { ...OURS.look, bike: 'classic' },
        plate: OURS.plate,
        keepsTraffic: chooseTraffic(kit, () => false)
      },
      prepare() {
        softenLamp(stage.getRide().model.root);
        hangDust(effects, at(START + 14), { count: 300, reach: 11 });
      },
      // Its own, and two street lamps over the smoke behind it.
      lamps: () => [
        { ...actors.getHero(), share: 1.6 },
        { ...at(577, -4.5, 4.2), glow: STREET_LAMP },
        { ...at(584, -4.5, 4.2), glow: STREET_LAMP }
      ],
      act: (time, dt) => wheels.update(actors.getHero(), dt),
      rate: slowDown({ from: 0.6, to: 1.35, slow: 0.5, soft: 0.15, back: 0.2 }),
      view(time) {
        const { x, z } = actors.getHero();
        const near = easeBetween(0, 1.3, time);
        const from = over(CAMERA.along - 0.8 * near, CAMERA.offset, 0.38);
        return {
          from,
          at: { x, y: from.y + lerp(0.9, 0.75, near), z },
          lens: 34,
          aperture: 5.6,
          roll: lerp(0.06, -0.05, near),
          shake: 0.35
        };
      }
    };
  }
};
