import { easeBetween, lerp } from '../../../../shared/math.js';
import { createWheelEffects, getPoint, getVelocity } from '../effects/driving.js';
import { getPush } from '../lens.js';
import { createTrack, readKeys } from '../track.js';
import { OURS, RIVAL } from './cast.js';
import { chooseTraffic, slowDown } from './tools.js';

const PACE = 13;
const BIKE_PACE = 21;
const START = 566;
// The bike is between the two autos, and then they close the road right behind it.
const PASSES = 1;
const CLOSES = 1.34;
const PARTS = 1.58;
const TOUCHING = 0.68;
// The front wheel comes up before the gap, and drops back on the road when the bike is through.
const WHEELIE = [
  [0.42, 0],
  [0.8, 0.5],
  [1.1, 0.6],
  [1.42, 0.5],
  [1.66, 0],
  [1.74, -0.05],
  [1.9, 0]
];
const LANDS = 1.66;
const SLOW = { from: 0.88, to: 2.45 };
// From the middle of the bike to the axle of the rear wheel, and its radius.
const REAR = { back: 0.64, up: 0.3 };

// Shot 13: two autos close the road. The bike lifts its front wheel and bursts through the gap in slow motion, and they
// bang together behind it. The camera flies through the gap just ahead of it.
export const gap = {
  timeOfDay: 'blue',
  vehicle: 'bike',
  looks: 64,
  clears: {
    trees: [
      'W577',
      'W567',
      'E575',
      'E593',
      'W589',
      'W601',
      'E601',
      'E609',
      'W609',
      'W613',
      'E617',
      'W621',
      'E583',
      'W583',
      'E565',
      'W550'
    ]
  },
  finish: { exposure: 1.2 },
  direct(kit) {
    const { onRoad, effects, actors, getGround, over } = kit;
    const { debris, smoke, sparks, random } = effects;
    const getBikePlace = (time) => START + PACE * PASSES + BIKE_PACE * (time - PASSES);
    const createLane = (side) =>
      createTrack({
        points: onRoad(
          [
            [-1.5, 2],
            [-0.4, 1.8],
            [0.4, 1.55],
            [0.8, 1.32],
            [PASSES, 1.22],
            [1.2, 0.98],
            [CLOSES, TOUCHING],
            [PARTS, 0.7],
            [1.75, 1],
            [2.1, 1.12],
            [3, 1.1]
          ].map(([t, away]) => ({ t, along: START + PACE * t, offset: side * away }))
        ),
        lean: [
          [1, 0],
          [1.24, -0.07],
          [CLOSES, -0.02],
          [1.64, 0.15],
          [1.85, -0.03],
          [2.05, 0]
        ].map(([t, away]) => [t, side * away])
      });
    const [left, right] = [-1, 1].map(createLane);
    const hero = createTrack({
      vehicle: 'bike',
      points: onRoad(
        [-1.5, -0.5, 0.3, PASSES, 1.6, 2.2, 3].map((t) => ({
          t,
          along: getBikePlace(t),
          offset: t < 0 ? 0.15 : 0
        }))
      )
    });
    const wheels = [
      createWheelEffects(effects, { index: 0, vehicle: 'bike', dust: 2 }),
      createWheelEffects(effects, { index: 1, dust: 1.6 }),
      createWheelEffects(effects, { index: 2, dust: 1.6 })
    ];
    let owed = 0;
    let hasLanded = false;

    // Where the two autos scrape along each other.
    function scrape(time, dt) {
      if (time < CLOSES || time > PARTS) return;
      const auto = actors.getRival('right');
      const velocity = getVelocity(auto);
      owed += dt * 4200;
      for (; owed > 1; owed--) {
        const point = {
          right: -0.67,
          front: 1.1 - random() * 1.9,
          up: 0.42 + random() * 0.2
        };
        const place = getPoint(auto, point, getGround);
        effects.flare({ ...place, y: place.y + 0.1 }, 4.5, 0.12);
        const spray = { x: velocity.x * 1.1, y: 1.8, z: velocity.z * 1.1 };
        sparks.burst(place, spray, { count: 1, spread: 3, life: 0.5, brightness: 2 });
      }
    }

    // Dust and small stones under the front wheel when it drops back on the road.
    function land() {
      hasLanded = true;
      const { x, z } = getVelocity(actors.getHero());
      const wheel = getPoint(actors.getHero(), { front: 0.71, up: 0.05 }, getGround);
      for (let i = 0; i < 26; i++) {
        const away = {
          x: x * 0.7 + (random() - 0.5) * 3,
          y: random() * 1.1,
          z: z * 0.7 + (random() - 0.5) * 3
        };
        const look = { size: 0.16, growth: 5, life: 1.1, opacity: 0.2 };
        smoke.add('dust', wheel, away, look);
      }
      const onwards = { x: x * 0.8, y: 1.6, z: z * 0.8 };
      debris.burst('stone', wheel, onwards, { count: 22, spread: 1.8 });
    }

    return {
      cast: {
        hero,
        look: { auto: 'classic', bike: 'night' },
        plate: 'लय भारी',
        others: [
          { id: 'left', vehicle: 'auto', ...OURS, track: left },
          { id: 'right', vehicle: 'auto', ...RIVAL, track: right }
        ],
        // Turns about the rear wheel, which stays on the road.
        body(time) {
          const pitch = readKeys(WHEELIE, time);
          if (pitch < 0) return { pitch };
          const lift = REAR.back * Math.sin(pitch) + REAR.up * (1 - Math.cos(pitch));
          return { pitch, lift };
        },
        keepsTraffic: chooseTraffic(kit, ({ along }) => along < 505)
      },
      lamps: () => [actors.getHero(), actors.getRival('left'), actors.getRival('right')],
      act(time, dt) {
        wheels[0].update(actors.getHero(), dt);
        wheels[1].update(actors.getRival('left'), dt);
        wheels[2].update(actors.getRival('right'), dt);
        scrape(time, dt);
        if (time >= LANDS && !hasLanded) land();
      },
      rate: slowDown({ ...SLOW, slow: 0.26, soft: 0.14, back: 0.2 }),
      view(time) {
        const place = getBikePlace(time);
        // Closer while the front wheel is up, and to the side of it afterwards.
        const near = easeBetween(0.3, PASSES, time);
        const aside = easeBetween(0.95, 1.4, time);
        return {
          from: over(place + lerp(5.4, 4.1, near), lerp(0.12, 1, aside), 0.5),
          at: over(place, lerp(0, -0.15, aside), 1),
          lens: 27,
          aperture: 4,
          roll: 0.05 * near,
          push: 1.4 * Math.max(getPush(time, CLOSES), getPush(time, LANDS))
        };
      }
    };
  }
};
