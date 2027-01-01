import { easeBetween, lerp } from '../../../../shared/math.js';
import { createWheelEffects, getPoint, getVelocity } from '../effects/driving.js';
import { lightFire } from '../effects/fire.js';
import { getPush } from '../lens.js';
import { createTrack, readKeys } from '../track.js';
import { OURS } from './cast.js';
import { gap } from './gap.js';
import { chooseTraffic, slowDown } from './tools.js';

const PACE = 16;
const START = 560;
// When the fire throws the auto up, and when it is back on the road.
const LEAVES = 0.5;
const LANDS = 1.55;
const HIGHEST = 1.9;
const getPlace = (time) => START + PACE * time;

// For the action reel: a wall of fire throws an auto into the air. It flies past close to the camera in slow motion, and
// comes down hard.
export const leap = {
  timeOfDay: 'blue',
  vehicle: 'auto',
  looks: 64,
  seconds: 3.8,
  clears: gap.clears,
  finish: { exposure: 1.15, vignette: 0.5 },
  direct(kit) {
    const { onRoad, effects, actors, getGround, over, at } = kit;
    const { debris, smoke, sparks, random } = effects;
    const hero = createTrack({
      points: onRoad(
        [-1.5, 0, 1, 2, 3].map((t) => ({ t, along: getPlace(t), offset: 0 }))
      ),
      lean: [
        [LEAVES, 0],
        [1, 0.24],
        [LANDS, 0.08],
        [LANDS + 0.2, -0.05],
        [LANDS + 0.45, 0]
      ]
    });
    const wheels = createWheelEffects(effects, { index: 0, dust: 2 });
    const fire = at(getPlace(LEAVES) - 6, 0, 1.2);
    let hasBurnt = false;
    let hasLanded = false;
    const getShare = (time) => (time - LEAVES) / (LANDS - LEAVES);
    const isFlying = (time) => time > LEAVES && time < LANDS;

    // Dust, stones and sparks where it comes down.
    function land() {
      hasLanded = true;
      const auto = actors.getHero();
      const { x, z } = getVelocity(auto);
      const place = getPoint(auto, { up: 0.08 }, getGround);
      for (let i = 0; i < 90; i++) {
        const away = {
          x: x * 0.5 + (random() - 0.5) * 7,
          y: random() * 2,
          z: z * 0.5 + (random() - 0.5) * 7
        };
        const look = { size: 0.3, growth: 6, life: 1.8, opacity: 0.22 };
        smoke.add('dust', place, away, look);
      }
      const spray = { x: x * 0.8, y: 2, z: z * 0.8 };
      sparks.burst(place, spray, { count: 260, spread: 4, life: 0.6, brightness: 3 });
      debris.burst('stone', place, spray, { count: 40, spread: 3 });
    }

    return {
      cast: {
        hero,
        look: { ...OURS.look, bike: 'classic' },
        plate: OURS.plate,
        body(time) {
          if (!isFlying(time)) return {};
          const share = getShare(time);
          return {
            lift: HIGHEST * 4 * share * (1 - share),
            // The nose goes up first, and comes down first.
            pitch: readKeys(
              [
                [0, 0],
                [0.3, 0.3],
                [0.85, -0.2],
                [1, -0.06]
              ],
              share
            ),
            wheels: -0.07 * Math.min(1, share * 6, (1 - share) * 6)
          };
        },
        keepsTraffic: chooseTraffic(kit, () => false)
      },
      act(time, dt) {
        if (!isFlying(time)) wheels.update(actors.getHero(), dt);
        if (time >= LANDS && !hasLanded) land();
        if (time < LEAVES - 0.06 || hasBurnt) return;
        hasBurnt = true;
        lightFire(effects, fire, { seconds: 1.8 });
      },
      rate: slowDown({ from: LEAVES + 0.1, to: 2.75, slow: 0.42, soft: 0.14, back: 0.2 }),
      view(time) {
        // In front of it on the road, and it flies over the shoulder of the camera.
        const flight = easeBetween(LEAVES, LANDS, time);
        const share = getShare(time);
        const up = isFlying(time) ? HIGHEST * 4 * share * (1 - share) : 0;
        return {
          from: over(
            getPlace(time) + lerp(7.5, 4.6, flight),
            lerp(-0.6, 1.9, flight),
            0.4
          ),
          at: over(getPlace(time), 0, 1 + 0.75 * up),
          lens: 25,
          aperture: 5.6,
          roll: lerp(-0.05, 0.06, flight),
          push: 1.6 * Math.max(getPush(time, LEAVES), getPush(time, LANDS))
        };
      }
    };
  }
};
