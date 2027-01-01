import {
  createWheelEffects,
  getPoint,
  getVelocity,
  hangDust
} from '../effects/driving.js';
import { createLitter, createWake } from '../effects/litter.js';
import { getKnock } from '../lens.js';
import { createTrack } from '../track.js';
import { createWay, pointAtSun, slowDown } from './tools.js';

// What lies on the road where it slides: kinds of litter.js, metres along the road and to its right.
const LITTER = [
  ['page', 170.6, -4.6],
  ['page', 164.2, -3.1],
  ['bag', 168.4, -4.4],
  ['cup', 172.6, -6.4],
  ['cup', 169.2, -3.2],
  ['cup', 166.9, -2.7],
  ['cup', 163.7, -2.4],
  ['cup', 161.4, -1.2]
];
const SCRAPS = 24;
// The page of a newspaper that floats past the lens: metres to its right, above it and in front of it, and its turns.
const FLOATING = [
  [0.5, -0.66, 0.06, 0.95, 0.5, 0.4, -0.5],
  [0.68, -0.3, 0.26, 0.92, 1.1, 0.9, -0.1],
  [0.8, -0.02, 0.4, 0.88, 1.75, 1.3, 0.4],
  [0.92, 0.26, 0.56, 0.82, 2.4, 1.7, 0.9],
  [1.06, 0.6, 0.95, 0.7, 3.2, 2.1, 1.4]
];
// The one that covers the lens at the end.
const COVERING = [
  [1.9, -1.2, -0.12, 0.8, 0.5, 0.9, 0.4],
  [2.08, -0.3, -0.02, 0.34, 0.2, 0.35, 0.15],
  [2.2, 0, 0, 0.17, 0, 0.05, 0.03],
  [2.8, 0.03, 0.01, 0.16, 0, 0, 0]
];

// Shot 1: the auto shoots out of Bhandarkar Path, slides broadside at the lens against the low sun and tears past it, with
// the litter of the street in its wind.
export const driftLong = {
  timeOfDay: 'golden',
  daylight: {
    sky: { sun: pointAtSun(8, -5) },
    clouds: [255, 205, 150],
    light: { from: pointAtSun(14, -4), strength: 7.5, colour: [1, 0.6, 0.3] }
  },
  clears: { lamps: ['W163'] },
  looks: 72,
  shutter: 0.42,
  finish: { exposure: 1.2, saturation: 1.1, tint: [1.12, 1, 0.84] },
  direct({ at, onRoad, effects, actors, getGround, stage }) {
    const { random, debris } = effects;
    const hero = createTrack({
      points: onRoad([
        { t: -2, along: 180.9, offset: -37 },
        { t: -1, along: 178.6, offset: -26.5 },
        { t: -0.4, along: 176.9, offset: -18.8 },
        { t: -0.1, along: 175.8, offset: -14.2 },
        { t: 0.2, along: 174.1, offset: -9.6 },
        { t: 0.5, along: 171.7, offset: -5.8 },
        { t: 0.8, along: 168.7, offset: -3.4 },
        { t: 1.1, along: 165.6, offset: -2.2 },
        { t: 1.4, along: 162.2, offset: -1.75 },
        { t: 1.7, along: 158.4, offset: -1.6 },
        { t: 2.2, along: 151.6, offset: -1.6 },
        { t: 3, along: 139.5, offset: -1.6 }
      ]),
      slide: [
        [-0.4, 0],
        [0.05, -0.85],
        [0.7, -1.2],
        [1.05, -1.1],
        [1.42, 0.24],
        [1.66, -0.09],
        [1.88, 0]
      ],
      skid: [
        [-0.4, 0],
        [-0.2, 1],
        [1.25, 1],
        [1.6, 0]
      ],
      // It leans over its outer wheels, and falls back on all of them.
      lean: [
        [-0.4, 0],
        [0.5, -0.17],
        [1, -0.15],
        [1.4, 0],
        [1.7, 0]
      ]
    });
    const wheels = createWheelEffects(effects, { index: 0, smoke: 4.2, dust: 2 });
    // Along the road, to its right and above it: backwards in front of the auto, which then overtakes the camera.
    const readPlace = createWay([
      [-0.4, 173.6, -11, 0.46],
      [0.2, 168.9, -6.4, 0.42],
      [0.5, 166.3, -3.9, 0.4],
      [0.8, 163.9, -1.9, 0.38],
      [1.1, 161.6, -0.1, 0.36],
      [1.4, 160.2, 1.1, 0.36],
      [1.7, 159, 1.6, 0.42],
      [2.1, 157.9, 1.8, 0.5],
      [2.8, 156.6, 1.9, 0.55]
    ]);
    const litter = createLitter({
      random,
      getGround,
      getWind: createWake(actors.getHero)
    });
    const [floating, covering] = [FLOATING, COVERING].map((keys) => {
      const page = litter.make.page();
      page.castShadow = false;
      litter.group.add(page);
      return { page, read: createWay(keys), from: keys[0][0], to: keys.at(-1)[0] };
    });
    floating.page.scale.setScalar(0.24);
    covering.page.scale.setScalar(0.62);

    // Holds a page in front of the lens, which is at `from` and looks at `aim`.
    function hold({ page, read, from: start, to }, time, from, aim) {
      page.visible = time > start && time < to;
      if (!page.visible) return;
      const [right, up, ahead, ...turns] = read(time);
      const yaw = Math.atan2(from.x - aim.x, from.z - aim.z);
      const rise = Math.atan2(aim.y - from.y, Math.hypot(aim.x - from.x, aim.z - from.z));
      const flat = ahead * Math.cos(rise) - up * Math.sin(rise);
      page.position.set(
        from.x + right * Math.cos(yaw) - flat * Math.sin(yaw),
        from.y + ahead * Math.sin(rise) + up * Math.cos(rise),
        from.z - right * Math.sin(yaw) - flat * Math.cos(yaw)
      );
      page.rotation.set(turns[0] + rise, turns[1] + yaw, turns[2], 'YXZ');
    }

    // Dry leaves come up from the road, down from the trees and off the kerb with stones and dust.
    function lift(time, dt) {
      const auto = actors.getHero();
      if (random() < dt * 60 && time < 1.7) {
        const { x, z } = getVelocity(auto);
        const wheel = getPoint(
          auto,
          { right: random() - 0.5, front: -1, up: 0.05 },
          getGround
        );
        const away = { x: x * 0.5, y: 2.6, z: z * 0.5 };
        debris.burst('leaf', wheel, away, { count: 1, spread: 2.6 });
        debris.burst('stone', wheel, away, { count: 1, spread: 2 });
      }
      if (random() < dt * 14) {
        const above = at(160 + random() * 9, -4 + random() * 6, 2.6 + random() * 1.4);
        debris.burst('leaf', above, { x: 0.6, y: -0.6, z: 0.3 }, { count: 1, spread: 1 });
      }
    }

    return {
      from: 0,
      rate: slowDown({ from: 0.6, to: 1.35, slow: 0.35, soft: 0.2, back: 0.3 }),
      cast: { hero },
      prepare() {
        hangDust(effects, at(168, -2), { count: 700, reach: 8 });
        for (const [kind, along, offset] of LITTER) litter.lay(kind, at(along, offset));
        for (let i = 0; i < SCRAPS; i++)
          litter.lay('scrap', at(161 + random() * 12, -1 - random() * 5));
        stage.scene.add(litter.group);
      },
      act(time, dt) {
        wheels.update(actors.getHero(), dt);
        lift(time, dt);
        litter.update(dt);
      },
      view(time) {
        const { x, z } = actors.getHero();
        const from = at(...readPlace(time));
        const away = Math.hypot(x - from.x, z - from.z);
        const aim = { x, y: from.y + 0.25 + away * 0.2, z };
        for (const page of [floating, covering]) hold(page, time, from, aim);
        return {
          from,
          at: aim,
          lens: 23,
          aperture: 4,
          shake: 0.6 + getKnock(time, 1.55, 0.4) * 3,
          roll: -0.05
        };
      }
    };
  }
};
