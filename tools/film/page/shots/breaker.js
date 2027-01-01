import {
  createWheelEffects,
  getPoint,
  getVelocity,
  hangDust
} from '../effects/driving.js';
import { getPush } from '../lens.js';
import { createTrack } from '../track.js';
import { createWay, pointAtSun, slowDown } from './tools.js';

const PACE = 14;
// When the front wheel meets the speed breaker 301 m along, when all wheels are in the air, and when they land.
const MEETS = 0.3;
const LEAVES = 0.38;
const LANDS = 0.82;
// How the body rocks after the landing: radians at first, swings a second, and how fast it comes to rest.
const ROCKS = { most: 0.155, rate: 2.4, calm: 2.6 };
// Which wheel hits the road when, in seconds after the first, and where it is.
const WHEELS = [
  { after: 0, right: 0, front: 1.2 },
  { after: 0.045, right: -0.55, front: -0.8 },
  { after: 0.1, right: 0.55, front: -0.8 }
];

// A swing that dies out, `since` seconds after it began.
const swing = (since, { most, rate, calm }) =>
  since < 0 ? 0 : most * Math.exp(-calm * since) * Math.sin(2 * Math.PI * rate * since);

// Shot 5: the auto takes a speed breaker at full speed and flies.
export const breaker = {
  timeOfDay: 'golden',
  daylight: {
    sky: { sun: pointAtSun(8, 20) },
    clouds: [255, 205, 150],
    light: { from: pointAtSun(16, 14), strength: 7.5, colour: [1, 0.6, 0.3] }
  },
  clears: {
    parkedScooters: ['W292', 'W293', 'W294', 'W295', 'W296'],
    lamps: ['E302', 'W291']
  },
  looks: 40,
  finish: { exposure: 1.25, saturation: 1.1, tint: [1.12, 1, 0.84] },
  direct(kit) {
    const { at, onRoad, effects, actors, getGround, over, getLevel } = kit;
    const { debris, smoke, random } = effects;
    const drive = createTrack({
      points: onRoad(
        [-1.5, -0.7, 0, 0.5, 1, 1.8].map((t) => ({
          t,
          along: 299.8 + PACE * (t - MEETS),
          offset: -1.2
        }))
      ),
      lean: [
        [LEAVES, 0],
        [0.68, 0.07],
        [LANDS, 0.05],
        [LANDS + 0.1, 0]
      ]
    });
    // The front wheel twitches, and he catches it.
    const hero = (time) => {
      const state = drive(time);
      const twitch = swing(time - LANDS - 0.03, { most: 0.42, rate: 3.1, calm: 5 });
      return { ...state, steer: state.steer + twitch };
    };
    const wheels = createWheelEffects(effects, { index: 0, dust: 2 });
    let hasLeft = false;
    let landed = 0;

    // How high it is on its way through the air, from 0 to 1.
    function getFlight(time) {
      const share = (time - LEAVES) / (LANDS - LEAVES);
      return share < 0 || share > 1 ? 0 : 4 * share * (1 - share);
    }

    // Dust and stones from under the whole auto, or from one wheel `at` a place of it.
    function puff({ count, up, opacity, at: wheel = null }) {
      const state = actors.getHero();
      const velocity = getVelocity(state);
      for (let i = 0; i < count; i++) {
        const point = {
          right: wheel ? wheel.right + (random() - 0.5) * 0.2 : (random() - 0.5) * 1.5,
          front: wheel ? wheel.front + (random() - 0.5) * 0.3 : -0.9 + random() * 2,
          up: 0.06
        };
        const away = {
          x: velocity.x * 0.35 + (random() - 0.5) * 3.4,
          y: random() * up,
          z: velocity.z * 0.35 + (random() - 0.5) * 3.4
        };
        smoke.add('dust', getPoint(state, point, getGround), away, {
          size: 0.24,
          growth: 6,
          life: 2,
          opacity
        });
      }
      debris.burst(
        'stone',
        getPoint(state, { up: 0.05 }, getGround),
        { ...velocity, y: 1.8 },
        { count: count * 1.4, spread: 3, room: 0.6 }
      );
    }

    const readPlace = createWay([
      [-1, 304.6, 2.4, 0.24],
      [0.3, 304.7, 2.4, 0.24],
      [0.9, 308.4, 2.7, 0.3],
      [1.6, 314.5, 2.9, 0.35]
    ]);
    return {
      cast: {
        hero,
        body(time) {
          const share = (time - LEAVES) / (LANDS - LEAVES);
          const up = getFlight(time);
          const settle =
            time > LANDS
              ? Math.exp((LANDS - time) * 9) * Math.cos((time - LANDS) * 24)
              : 0;
          const since = time - LANDS;
          return {
            lift: 0.44 * up - 0.1 * settle,
            // The nose goes up first and comes down first, and nods once.
            pitch:
              up > 0
                ? 0.15 * Math.cos(share * Math.PI) + 0.04 * up
                : since > 0
                  ? -0.15 * Math.exp(-15 * since) +
                    swing(since, { most: 0.05, rate: 1.7, calm: 5 })
                  : 0,
            roll: swing(since, ROCKS),
            wheels: up > 0 ? -0.05 * Math.min(1, up * 4) : 0
          };
        }
      },
      rate: slowDown({ from: 0.3, to: 1, slow: 0.42, soft: 0.12, back: 0.15 }),
      prepare: () => hangDust(effects, at(302), { count: 500, reach: 9 }),
      act(time, dt) {
        if (getFlight(time) === 0) wheels.update(actors.getHero(), dt);
        if (time >= LEAVES && !hasLeft) {
          hasLeft = true;
          puff({ count: 26, up: 1.6, opacity: 0.22 });
        }
        while (landed < WHEELS.length && time >= LANDS + WHEELS[landed].after)
          puff({ count: 18, up: 1, opacity: 0.3, at: WHEELS[landed++] });
      },
      view(time) {
        const { x, z } = getPoint(actors.getHero(), { front: 0.35 }, getLevel);
        const from = over(...readPlace(time));
        return {
          from,
          at: { x, y: from.y + 1.4, z },
          lens: 26,
          aperture: 4,
          push: 2 * getPush(time, LANDS),
          roll: -0.04
        };
      }
    };
  }
};
