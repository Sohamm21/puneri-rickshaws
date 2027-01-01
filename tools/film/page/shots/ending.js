import { easeBetween } from '../../../../shared/math.js';
import { hangDust } from '../effects/driving.js';
import { createTrack } from '../track.js';
import { paintTitle } from './title.js';
import { chooseTraffic } from './tools.js';
import { STOP } from './wave.js';

// Shot 15: the auto stands there with its passenger, the street goes on softly behind it, and the name comes.
export const ending = {
  timeOfDay: 'blue',
  looks: 24,
  clears: { trees: ['E644', 'E631'] },
  finish: { exposure: 1.5 },
  direct(kit) {
    const { at, onRoad, effects, over } = kit;
    const hero = createTrack({
      points: onRoad([
        { t: -4, along: 634, offset: -3.6 },
        { t: -3, along: 639.8, offset: -3.75 },
        { t: -2.5, ...STOP },
        { t: 6, ...STOP }
      ])
    });
    return {
      cast: {
        hero,
        passenger: { kind: 'tourist', id: 21 },
        keepsTraffic: chooseTraffic(kit, ({ along }) => along < 565 && along > 480)
      },
      prepare: () => hangDust(effects, at(645, -3), { count: 300, reach: 6 }),
      view(time) {
        const push = easeBetween(-0.4, 4.4, time);
        const from = over(650.6 - 1.3 * push, -2.3 - 0.4 * push, 0.6);
        const { x, z } = over(641.8, -4.2);
        return {
          from,
          at: { x, y: from.y + 1.75, z },
          lens: 32,
          aperture: 1.6,
          focus: 8.2 - 1.3 * push
        };
      },
      paint: paintTitle
    };
  }
};
