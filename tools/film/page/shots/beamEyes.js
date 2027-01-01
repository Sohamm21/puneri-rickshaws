import { clamp, easeBetween, lerp } from '../../../../shared/math.js';
import { findLamps, paintGlare, softenLamp } from '../effects/beamGlare.js';
import { createWheelEffects, getPoint, hangDust } from '../effects/driving.js';
import { createTrack } from '../track.js';
import { OURS, RIVAL } from './cast.js';
import { gap } from './gap.js';
import { drawHelmet } from './helmet.js';
import { chooseTraffic, slowDown } from './tools.js';

const START = 560;
const EYES = { front: -0.34, up: 1.56 };
const FLASHES = 0.28;
// From when to when the eyes of the biker get used to the dark again, in seconds of the film.
const SEES = [1.15, 1.7];

// For the advertisement: through the eyes of a biker. An auto comes towards him and flashes its upper beam, the street
// drowns in white, he swerves past it blindly, and when he sees again another auto is right before him.
export const beamEyes = {
  timeOfDay: 'blue',
  vehicle: 'bike',
  looks: 48,
  seconds: 2.16,
  clears: gap.clears,
  finish: { exposure: 1.35 },
  direct(kit) {
    const { at, onRoad, effects, actors, stage, getLevel } = kit;
    const drive = (points, more = {}) =>
      createTrack({
        ...more,
        points: onRoad(
          points.map(([t, ahead, offset]) => ({ t, along: START + ahead, offset }))
        )
      });
    const bike = drive(
      [
        [-1.5, -19.5, -0.3],
        [0, 0, -0.35],
        [0.4, 5.2, -0.4],
        [0.8, 10.4, -1.1],
        [1.15, 15, -1.4],
        [1.4, 18, -1.15],
        [1.65, 20.9, -0.1],
        [1.9, 23.8, 0.85],
        [2.6, 32, 1]
      ],
      {
        vehicle: 'bike',
        lean: [
          [0.35, 0],
          [0.65, -0.3],
          [0.95, 0.06],
          [1.15, -0.12],
          [1.5, 0.42],
          [1.95, -0.05],
          [2.3, -0.1]
        ]
      }
    );
    const auto = drive([
      [-1.5, 40, 0.8],
      [0, 21.5, 0.5],
      [0.9, 11.6, 0.5],
      [1.3, 7, 0.6],
      [2.6, -8, 1.2]
    ]);
    const slow = drive([
      [-1.5, 15, -1.1],
      [0, 22.5, -1],
      [1.5, 25.8, -0.95],
      [2.6, 28.4, -0.95]
    ]);
    const wheels = createWheelEffects(effects, { index: 1, dust: 2 });
    let hasFlashed = false;
    // Where the light was last, because it stays in his eyes after the auto is gone.
    let lamps = { x: 540, y: 900 };
    return {
      cast: {
        hero: bike,
        look: { auto: 'classic', bike: 'night' },
        others: [
          { id: 'auto', vehicle: 'auto', ...OURS, track: auto },
          { id: 'slow', vehicle: 'auto', ...RIVAL, track: slow }
        ],
        keepsTraffic: chooseTraffic(kit, () => false)
      },
      lamps: () => [actors.getHero(), actors.getRival('auto')],
      prepare() {
        stage.getRide().model.showFromInside(true);
        softenLamp(stage.getRide().model.root);
        hangDust(effects, at(START + 14), { count: 300, reach: 12 });
      },
      act(time, dt) {
        wheels.update(actors.getRival('auto'), dt);
        if (time < FLASHES || hasFlashed) return;
        hasFlashed = true;
        actors.flash('auto');
      },
      rate: slowDown({ from: 0.5, to: 1.05, slow: 0.62, soft: 0.15, back: 0.2 }),
      view() {
        const state = actors.getHero();
        return {
          from: getPoint(state, EYES, getLevel),
          at: getPoint(state, { front: 7, up: 0.95 }, getLevel),
          lens: 25,
          aperture: 8,
          focus: 8,
          shake: 0.3,
          roll: -0.3 * state.tilt
        };
      },
      paint(context, time) {
        const rise = easeBetween(FLASHES, FLASHES + 0.1, time);
        const left = 1 - easeBetween(...SEES, time);
        const state = actors.getRival('auto');
        const ahead = Math.hypot(
          state.x - stage.camera.position.x,
          state.z - stage.camera.position.z
        );
        if (time < 1 && ahead > 4) {
          const { x, y } = findLamps(stage.camera, state);
          lamps = { x: clamp(x, 260, 820), y };
        }
        const drowned = easeBetween(0.42, 0.95, time) * lerp(0.5, 0.9, left);
        paintGlare(context, lamps, rise * left * 0.94, { drowned, veil: 0.85 });
        drawHelmet(context);
      }
    };
  }
};
