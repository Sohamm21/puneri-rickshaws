import { clamp, easeBetween, lerp } from '../../../../shared/math.js';
import {
  createWheelEffects,
  getPoint,
  getVelocity,
  hangDust
} from '../effects/driving.js';
import { getPush } from '../lens.js';
import { createActing } from '../people.js';
import { createTrack } from '../track.js';
import { createWay, pointAtSun, slowDown } from './tools.js';

const PACE = 11.5;
// The deepest pothole of the road is 452 m along.
const HOLE = { along: 452, offset: -3 };
const HIT = 0.36;

const sitting = (more) => ({
  hip: [0, 0.79, 0.9],
  pitch: 0.04,
  feet: [
    [-0.12, 0.42, 0.44],
    [0.12, 0.42, 0.44]
  ],
  knees: [
    [-0.15, 1.3, 0.2],
    [0.15, 1.3, 0.2]
  ],
  hands: [
    [-0.14, 0.95, 0.56],
    [0.14, 0.95, 0.56]
  ],
  elbows: [
    [-0.42, 0.95, 0.95],
    [0.42, 0.95, 0.95]
  ],
  ...more
});
// Both hands against the hood, which stops him.
const UNDER_THE_HOOD = {
  hands: [
    [-0.3, 1.56, 0.4],
    [0.27, 1.5, 0.3]
  ],
  elbows: [
    [-0.6, 1.1, 0.3],
    [0.55, 0.9, 0.2]
  ]
};
// The passenger is thrown off the seat with his arms and feet in the air, and lands on it again.
const THROWN = [
  [HIT + 0.03, sitting()],
  [HIT + 0.09, sitting({ hip: [0, 0.76, 0.9], pitch: -0.12, head: -0.15 })],
  [
    HIT + 0.21,
    sitting({
      hip: [0, 0.96, 0.84],
      pitch: -0.42,
      head: -0.5,
      headTurn: 0.25,
      ...UNDER_THE_HOOD,
      feet: [
        [-0.2, 0.72, 0.2],
        [0.17, 0.6, 0.26]
      ]
    })
  ],
  [
    HIT + 0.3,
    sitting({
      hip: [0.03, 0.94, 0.85],
      pitch: -0.45,
      roll: 0.1,
      head: -0.45,
      headTurn: 0.3,
      ...UNDER_THE_HOOD,
      feet: [
        [-0.2, 0.68, 0.2],
        [0.17, 0.55, 0.26]
      ]
    })
  ],
  [
    HIT + 0.42,
    sitting({
      hip: [0, 0.74, 0.88],
      pitch: -0.45,
      head: -0.2,
      hands: [
        [-0.3, 1, 0.24],
        [0.3, 1, 0.24]
      ]
    })
  ],
  [HIT + 0.62, sitting()]
];

// From 0 up to 1 and back between two times.
const getBump = (from, to, time) =>
  Math.sin(Math.PI * clamp((time - from) / (to - from), 0, 1)) ** 2;

// Shot 6: the front wheel falls into the pothole in slow motion, and the passenger leaves the seat.
export const pothole = {
  timeOfDay: 'golden',
  daylight: {
    sky: { sun: pointAtSun(8, 20) },
    clouds: [255, 205, 150],
    light: { from: pointAtSun(17, 14), strength: 7.5, colour: [1, 0.6, 0.3] }
  },
  clears: { lamps: ['W449'] },
  looks: 36,
  finish: { exposure: 1.3, saturation: 1.1, tint: [1.1, 1, 0.86] },
  direct(kit) {
    const { at, onRoad, effects, actors, stage, over, getLevel } = kit;
    const { debris, smoke, random } = effects;
    const hero = createTrack({
      points: onRoad(
        [-1.5, -0.7, 0, 0.5, 1, 2].map((t) => ({
          t,
          along: HOLE.along - 1.25 + PACE * (t - HIT),
          offset: HOLE.offset
        }))
      )
    });
    const wheels = createWheelEffects(effects, { index: 0, dust: 2 });
    const playPassenger = createActing(THROWN);
    let hasHit = false;

    // Dust and small stones jump out of the hole.
    function burst() {
      const place = at(HOLE.along, HOLE.offset, 0.12);
      const velocity = getVelocity(actors.getHero());
      const onwards = { x: velocity.x * 0.35, y: 2.3, z: velocity.z * 0.35 };
      debris.burst('stone', place, onwards, { count: 160, spread: 2, room: 0.3 });
      for (let i = 0; i < 60; i++) {
        // It rolls out to both sides, thinner the further it gets.
        const side = i % 2 === 0 ? 1 : -1;
        const away = {
          x: onwards.x * (0.6 + 1.6 * random()) + (random() - 0.5) * 2.6,
          y: 0.3 + random() * 1.5,
          z: onwards.z * (0.6 + 1.6 * random()) + (random() - 0.5) * 2.6
        };
        const from = at(
          HOLE.along + (random() - 0.5) * 1.1,
          HOLE.offset + side * random() * 0.6,
          0.1 + random() * 0.2
        );
        smoke.add('dust', from, away, {
          size: 0.14,
          growth: 7,
          life: 1.5,
          opacity: 0.22,
          softness: 0.6
        });
      }
    }

    // Beside the road ahead of the hole, then up and along with whoever is thrown about.
    const readPlace = createWay([
      [-1, 453.6, -0.75, 0.5],
      [0.2, 453.6, -0.75, 0.5],
      [HIT + 0.04, 453.55, -0.7, 0.55],
      [HIT + 0.18, 453.5, -0.4, 1.1],
      [HIT + 0.3, 454.5, -0.3, 1.2],
      [HIT + 0.45, 456.2, -0.3, 1.2],
      [1.4, 461.9, -0.3, 1.2]
    ]);
    return {
      cast: {
        hero,
        passenger: { kind: 'office', id: 12 },
        body(time) {
          const since = time - HIT;
          if (since < 0) return {};
          const swing = Math.exp(-since * 5);
          return {
            pitch: -0.13 * swing * Math.sin(Math.min(since * 26, Math.PI * 3)),
            lift: 0.05 * swing * Math.sin(since * 22),
            // The tyre stands on the edge of the hole instead of in it, and jumps less high than in the game.
            wheels: 0.034 * getBump(0.14, 0.26, since) - 0.09 * getBump(0.27, 0.57, since)
          };
        }
      },
      rate: slowDown({ from: 0.27, to: 1.45, slow: 0.24, soft: 0.1, back: 0.25 }),
      prepare: () => hangDust(effects, at(452, -2), { count: 500, reach: 7 }),
      act(time, dt) {
        const { passenger } = stage.getRide().model;
        passenger.getSitting()?.setPose(playPassenger(time));
        wheels.update(actors.getHero(), dt);
        if (time < HIT || hasHit) return;
        hasHit = true;
        burst();
      },
      view(time) {
        const state = actors.getHero();
        // From the wheel to whoever sits behind it.
        const rise = easeBetween(HIT + 0.02, HIT + 0.17, time);
        const from = over(...readPlace(time));
        const wheel = getPoint(state, { front: 1.1, up: 0.6 }, getLevel);
        const seat = getPoint(state, { front: -0.6, up: 1.25 }, getLevel);
        const aim = {
          x: lerp(wheel.x, seat.x, rise),
          y: lerp(from.y + 0.25, from.y + 0.08, rise),
          z: lerp(wheel.z, seat.z, rise)
        };
        return {
          from,
          at: aim,
          lens: lerp(28, 25, rise),
          aperture: 2.8,
          push: 2 * getPush(time, HIT, 0.14)
        };
      }
    };
  }
};
