import { easeBetween } from '../../../../shared/math.js';
import { createWheelEffects, hangDust } from '../effects/driving.js';
import { createTrack } from '../track.js';
import { chooseTraffic, createWay, mixPlaces } from './tools.js';

// Shot 10: quiet above the roofs, then the drone tips over, falls past the trees in front of Vaishali and ends right
// behind the auto that races through below.
export const dropLong = {
  timeOfDay: 'blue',
  finish: { exposure: 1.5 },
  direct(kit) {
    const { at, onRoad, effects, actors } = kit;
    const hero = createTrack({
      points: onRoad([
        { t: -2, along: 481, offset: -0.5 },
        { t: 0, along: 509, offset: -0.4 },
        { t: 1, along: 523, offset: 0.2 },
        { t: 2, along: 537.4, offset: 0.4 },
        { t: 3, along: 552, offset: -0.7 },
        { t: 3.6, along: 561, offset: -1.2 },
        { t: 4.4, along: 573, offset: -1.5 }
      ])
    });
    const wheels = createWheelEffects(effects, { index: 0, dust: 1.6 });
    const readPlace = createWay([
      [-2, 501.4, -3.6, 19.1],
      [-1, 505, -3.4, 18.6],
      [0, 508.5, -3.2, 18],
      [0.8, 513, -2.9, 15.2],
      [1.5, 521.5, -2.2, 8],
      [2.1, 532, -1.2, 2.6],
      [2.8, 542.6, -1, 1.05],
      [3.4, 551, -1.1, 0.9],
      [3.75, 558.4, -0.3, 0.78],
      [4.2, 566.6, 0.6, 0.66]
    ]);
    return {
      from: -0.95,
      cast: {
        hero,
        keepsTraffic: chooseTraffic(kit, ({ along }) => along > 585 || along < 440)
      },
      prepare: () => hangDust(effects, at(540), { count: 300, reach: 9 }),
      act: (time, dt) => wheels.update(actors.getHero(), dt),
      view(time) {
        const from = at(...readPlace(time));
        const place = actors.getHero();
        // First the terrace, then the auto.
        const turn = easeBetween(0.9, 2, time);
        const terrace = at(545, 7, 1.5);
        const auto = {
          ...place,
          y: from.y * 0 + at(536).y + 1.15 + 0.5 * easeBetween(2.9, 3.7, time)
        };
        return {
          from,
          at: mixPlaces(terrace, auto, turn),
          lens: 24,
          aperture: 5.6,
          focus: 12 - 6 * easeBetween(1.2, 2.6, time),
          roll: 0.12 * Math.sin(Math.PI * easeBetween(0.6, 2.6, time))
        };
      }
    };
  }
};
