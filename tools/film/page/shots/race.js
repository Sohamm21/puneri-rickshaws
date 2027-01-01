import { easeBetween, lerp } from '../../../../shared/math.js';
import {
  createWheelEffects,
  getPoint,
  getVelocity,
  hangDust
} from '../effects/driving.js';
import { getPush } from '../lens.js';
import { createTrack } from '../track.js';
import { RIVAL } from './cast.js';
import { chooseTraffic, pointAtSun, slowDown } from './tools.js';

const HITS = [0.8, 1.75];
// At the second hit they scrape along each other until now, in slow motion.
const PARTS = 2.02;
const SLOW = { from: 1.72, to: 2.97 };
// How far each auto, the left one as -1, leans away from the other one, in radians: outwards when it swerves, and thrown over
// on two wheels by a hit. Never both alike.
const LEANS = {
  [-1]: [
    [0.3, 0],
    [0.62, 0.1],
    [0.76, 0.06],
    [0.9, 0.12],
    [1.06, -0.035],
    [1.2, 0.01],
    [1.42, 0],
    [1.62, 0.09],
    [1.76, 0.03],
    [1.9, -0.025],
    [PARTS, 0.03],
    [2.18, 0.2],
    [2.42, -0.03],
    [2.56, 0]
  ],
  1: [
    [0.2, 0],
    [0.55, 0.08],
    [0.74, 0.05],
    [0.92, 0.2],
    [1.15, -0.03],
    [1.28, 0],
    [1.5, 0.07],
    [1.74, 0.05],
    [1.86, -0.03],
    [PARTS, 0.02],
    [2.14, 0.11],
    [2.34, -0.03],
    [2.5, 0]
  ]
};
// When a wheel that was in the air comes down again, and whose: 1 for ours.
const DROPS = [
  [1.13, 1],
  [2.4, -1]
];
// Metres from the middle of the road to the middle of each auto when they touch.
const TOUCHING = 0.68;
const PACE = 15;
const START = 257;

// Shot 4: two autos wheel to wheel, seen from low behind them against the sun. They bang into each other twice.
export const race = {
  timeOfDay: 'golden',
  daylight: {
    sky: { sun: pointAtSun(8, 2) },
    clouds: [255, 205, 150],
    light: { from: pointAtSun(14, 2), strength: 7.5, colour: [1, 0.6, 0.3] }
  },
  // A whip pan needs many looks, or it would show stripes.
  looks: (time) => (time < 0.2 ? 150 : 48),
  finish: { exposure: 1.25, saturation: 1.1, tint: [1.12, 1, 0.84] },
  direct(kit) {
    const { at, onRoad, effects, actors, getGround, over } = kit;
    const { debris, sparks, smoke, random } = effects;
    const createLane = (side) =>
      createTrack({
        points: onRoad(
          [
            [-1.5, 1.1],
            [-0.5, 1.12],
            [0.3, 1.2],
            [0.55, 1.12],
            [HITS[0], TOUCHING],
            [1, 0.95],
            [1.3, 1.16],
            [1.52, 1.08],
            [HITS[1], TOUCHING],
            [1.88, TOUCHING],
            [PARTS, TOUCHING],
            [2.2, 0.95],
            [2.45, 1.1],
            [3, 1.1]
          ].map(([t, away]) => ({
            t,
            along: START + PACE * t + side * 0.35 * Math.sin(t * 2.2),
            offset: side * away
          }))
        ),
        lean: LEANS[side].map(([t, away]) => [t, side * away])
      });
    const [rival, hero] = [-1, 1].map(createLane);
    const effectsOf = [0, 1].map((index) =>
      createWheelEffects(effects, { index, dust: 2.6 })
    );
    let hits = 0;
    let owed = 0;
    let drops = 0;

    // Dust under a wheel that drops back on the road.
    function thump(side) {
      const state = side > 0 ? actors.getHero() : actors.getRival('rival');
      const { x, z } = getVelocity(state);
      const wheel = getPoint(
        state,
        { right: -side * 0.55, front: -0.8, up: 0.05 },
        getGround
      );
      for (let i = 0; i < 16; i++) {
        const away = {
          x: x * 0.5 + (random() - 0.5) * 2.6,
          y: random() * 1.1,
          z: z * 0.5 + (random() - 0.5) * 2.6
        };
        smoke.add('dust', wheel, away, {
          size: 0.2,
          growth: 5,
          life: 1.3,
          opacity: 0.24
        });
      }
      debris.burst(
        'stone',
        wheel,
        { x: x * 0.7, y: 1.4, z: z * 0.7 },
        { count: 14, spread: 1.8 }
      );
    }

    // Their sides scrape along each other for a moment.
    function scrape(time, dt) {
      const since = time - HITS[Math.max(0, hits - 1)];
      if (hits === 0 || since > (hits === 2 ? PARTS - HITS[1] : 0.13)) return;
      const velocity = getVelocity(actors.getHero());
      owed += dt * (hits === 2 ? 4200 : 1500);
      for (; owed > 1; owed--) {
        const place = getPoint(
          actors.getHero(),
          { right: -0.67, front: -1.2 + random() * 1.6, up: 0.42 + random() * 0.12 },
          getGround
        );
        // The hot metal lights up the paint and the road beside it.
        if (hits === 2) effects.flare({ ...place, y: place.y + 0.1 }, 4.5, 0.12);
        const spray = { x: velocity.x * 0.72, y: 1.3, z: velocity.z * 0.72 };
        sparks.burst(place, spray, {
          count: 1,
          spread: 2.6,
          life: 0.45,
          brightness: 1.8
        });
      }
    }

    // Leaves lie on the road, and fly up in the wind of the autos.
    function lift(dt) {
      if (random() > dt * 34) return;
      const place = getPoint(
        actors.getHero(),
        { right: -2.4 + random() * 3.4, front: -1, up: 0.05 },
        getGround
      );
      const velocity = getVelocity(actors.getHero());
      debris.burst(
        'leaf',
        place,
        { x: velocity.x * 0.5, y: 1.6, z: velocity.z * 0.5 },
        { count: 1, spread: 1.8 }
      );
    }

    return {
      cast: {
        hero,
        others: [{ id: 'rival', vehicle: 'auto', ...RIVAL, track: rival }],
        keepsTraffic: chooseTraffic(kit, ({ along }) => along > 345)
      },
      prepare: () => hangDust(effects, at(START + 14), { count: 500, reach: 16 }),
      act(time, dt) {
        effectsOf[0].update(actors.getHero(), dt);
        effectsOf[1].update(actors.getRival('rival'), dt);
        if (time >= HITS[hits]) {
          hits++;
          const place = getPoint(actors.getHero(), { right: -0.67, up: 0.5 }, getGround);
          smoke.add(
            'dust',
            place,
            { ...getVelocity(actors.getHero()), y: 0.5 },
            { size: 0.3, growth: 4, life: 0.8, opacity: 0.2 }
          );
        }
        while (drops < DROPS.length && time >= DROPS[drops][0]) thump(DROPS[drops++][1]);
        scrape(time, dt);
        lift(dt);
      },
      rate: slowDown({ ...SLOW, slow: 0.2, soft: 0.08, back: 0.1 }),
      view(time, filmTime) {
        // The whip out of the shot before ends here.
        const whip = easeBetween(-0.2, 0.17, time) - 1;
        // Close to where they touch, as long as it is slow.
        const near =
          easeBetween(SLOW.from - 0.25, SLOW.from + 0.5, filmTime) *
          easeBetween(SLOW.to + 0.3, SLOW.to - 0.1, filmTime);
        const from = over(
          START + PACE * time - 5.5 + 1.5 * near,
          lerp(-0.1 + 0.5 * Math.sin(time * 1.5), 0.12, near),
          lerp(0.42, 0.36, near)
        );
        return {
          from,
          at: over(START + PACE * time, 16 * whip, lerp(1.67, 1.02, near)),
          lens: 25,
          aperture: lerp(4, 7, near),
          sway: 1,
          push: 1.4 * Math.max(...HITS.map((hit) => getPush(time, hit, 0.3)))
        };
      }
    };
  }
};
