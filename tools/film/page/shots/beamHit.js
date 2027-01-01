import { easeBetween, lerp } from '../../../../shared/math.js';
import { findLamps, getBeam, paintGlare, softenLamp } from '../effects/beamGlare.js';
import { createWheelEffects, hangDust } from '../effects/driving.js';
import { createTrack } from '../track.js';
import { OURS } from './cast.js';
import { gap } from './gap.js';
import { chooseTraffic } from './tools.js';

const PACE = 15;
const START = 562;
const FLASHES = 0.42;
// When the light begins to fill the whole picture, and when it has.
const DROWNS = [1.1, 1.52];

// For the advertisement: an auto comes out of the dark at the lens, and its upper beam hits the camera until all is white.
export const beamHit = {
  timeOfDay: 'blue',
  vehicle: 'auto',
  looks: 48,
  seconds: 1.72,
  clears: gap.clears,
  direct(kit) {
    const { onRoad, effects, actors, over, at, stage } = kit;
    const hero = createTrack({
      points: onRoad(
        [
          [-1.5, -0.5],
          [0, -0.35],
          [0.6, 0.15],
          [1.2, 0],
          [2.2, 0]
        ].map(([t, offset]) => ({ t, along: START + PACE * t, offset }))
      )
    });
    const wheels = createWheelEffects(effects, { index: 0, dust: 2.4 });
    const finish = {
      exposure: 1,
      vignette: 0.55,
      bloom: { strength: 0.16, radius: 0.55, threshold: 1.1 }
    };
    let hasFlashed = false;
    return {
      finish,
      cast: {
        hero,
        look: { ...OURS.look, bike: 'classic' },
        plate: OURS.plate,
        keepsTraffic: chooseTraffic(kit, () => false)
      },
      prepare() {
        softenLamp(stage.getRide().model.root);
        hangDust(effects, at(START + 16), { count: 300, reach: 11, height: 2.4 });
      },
      lamps: () => [actors.getHero()],
      act(time, dt) {
        wheels.update(actors.getHero(), dt);
        const beam = getBeam(time - FLASHES);
        // The eye closes a little against the light, and the street goes dark around it.
        finish.exposure = lerp(1, 0.8, beam);
        finish.bloom.strength = lerp(0.16, 0.5, beam);
        if (time < FLASHES || hasFlashed) return;
        hasFlashed = true;
        stage.getRide().flashUpperBeam();
      },
      view(time) {
        const place = START + PACE * time;
        const near = easeBetween(-0.3, 1.75, time);
        return {
          from: over(place + lerp(7.4, 3.4, near), lerp(0.75, 0.1, near), 0.42),
          at: over(place, lerp(-0.1, 0, near), lerp(1.25, 0.95, near)),
          lens: 42,
          aperture: 4,
          roll: lerp(-0.07, 0.03, near),
          shake: 0.35
        };
      },
      paint(context, time) {
        const rise = easeBetween(FLASHES, FLASHES + 0.1, time);
        const drowned = easeBetween(...DROWNS, time);
        const lamps = findLamps(stage.camera, actors.getHero());
        // Until then the sky stays dark, so that the lamps are the brightest by far.
        const veil = lerp(0.1, 1, drowned);
        paintGlare(context, lamps, rise * lerp(0.72, 1, drowned), { drowned, veil });
      }
    };
  }
};
