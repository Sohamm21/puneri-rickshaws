import { easeBetween } from '../../../../shared/math.js';
import { createWheelEffects, getPoint, getVelocity } from '../effects/driving.js';
import { getPush } from '../lens.js';
import { createTrack } from '../track.js';
import { RIVAL_BIKE } from './cast.js';
import { chooseTraffic, createWay, mixPlaces, slowDown } from './tools.js';

const PACE = 12;
const START = 662;
// Exactly two beats of the music after the cut.
const BANG = 0.923;
const POURS = 0.62;

// Shot 8: the silencer of the bike bangs, the flash lights up the street, and the auto behind it is gone in black smoke.
export const bang = {
  timeOfDay: 'blue',
  looks: 28,
  clears: { trees: ['W671', 'W684'] },
  finish: { exposure: 1.55 },
  direct(kit) {
    const { at, onRoad, effects, actors, getGround, stage, over, getLevel } = kit;
    const { smoke, sparks, random } = effects;
    const follow = (ahead, offset, vehicle) =>
      createTrack({
        vehicle,
        points: onRoad(
          [-1.5, -0.7, 0, 0.6, 1.2, 1.8, 2.6].map((t) => ({
            t,
            along: START + ahead + PACE * t,
            offset
          }))
        )
      });
    // The driver cannot see anything any more and brakes.
    const hero = createTrack({
      points: onRoad([
        { t: -1.5, along: START - 4.3 - PACE * 1.5, offset: -1 },
        { t: 0, along: START - 4.3, offset: -0.95 },
        { t: 1.05, along: START - 4.3 + PACE * 1.05, offset: -0.95 },
        { t: 1.4, along: START + 11.3, offset: -0.8 },
        { t: 1.9, along: START + 13.3, offset: -0.7 },
        { t: 3, along: START + 13.3, offset: -0.7 }
      ])
    });
    const bike = follow(0, -0.6, 'bike');
    const wheels = createWheelEffects(effects, { index: 0, dust: 1.2 });
    let hasBanged = false;
    let owed = 0;

    const getPipe = () =>
      getPoint(
        actors.getRival('bike'),
        { right: 0.2, front: -0.85, up: 0.36 },
        getGround
      );

    // The flame out of the pipe, sparks, and light on everything around it.
    function explode() {
      actors.bang('bike');
      const place = getPipe();
      effects.flare({ ...place, y: place.y + 0.3 }, 120, 0.34);
      const { x, z } = getVelocity(actors.getRival('bike'));
      for (let i = 0; i < 46; i++) {
        const force = random();
        const away = {
          x: x * (0.9 - 0.9 * force) + (random() - 0.5) * 3,
          y: random() * 2.2,
          z: z * (0.9 - 0.9 * force) + (random() - 0.5) * 3
        };
        smoke.add('flame', place, away, {
          size: 0.13 + 0.14 * random(),
          growth: 4.5,
          life: 0.13,
          opacity: 0.55,
          softness: 0.1
        });
      }
      sparks.burst(
        place,
        { x: x * 0.35, y: 0.7, z: z * 0.35 },
        { count: 220, spread: 3.4, life: 0.3, brightness: 2 }
      );
    }

    // Black smoke that rolls on behind the bike, over the auto and at last over the camera.
    function pour(time, dt) {
      const since = time - BANG;
      if (since < 0 || since > POURS) return;
      const { x, z } = getVelocity(actors.getRival('bike'));
      owed += dt * 230;
      for (; owed > 1; owed--) {
        const place = getPipe();
        // Some of it shoots out far and thin, and the rest rolls up behind the bike.
        const force = random() ** 2;
        const onwards = 0.75 * random() + 0.1 - force * 0.35;
        const away = {
          x: x * onwards + (random() - 0.5) * (5 + 9 * force),
          y: 0.3 + random() * (3.6 + 5 * force),
          z: z * onwards + (random() - 0.5) * (5 + 9 * force)
        };
        smoke.add('soot', place, away, {
          size: 0.24 + 0.3 * random(),
          growth: 5 + 3 * random(),
          life: 2.8,
          opacity: 0.72 - 0.4 * force,
          softness: 0.6
        });
      }
    }

    // Along the road, beside the bike and in front of it.
    const readPlace = createWay([
      [-1, START + 4.1 - PACE, 1.35, 0.62],
      [0, START + 4.1, 1.3, 0.6],
      [BANG, START + 3.7 + PACE * BANG, 1.25, 0.56],
      [1.12, START + 15.6, 1.2, 0.6],
      [1.4, START + 17, 1.1, 0.74],
      [2.6, START + 17.6, 1, 0.85]
    ]);
    return {
      cast: {
        hero,
        others: [{ id: 'bike', vehicle: 'bike', ...RIVAL_BIKE, track: bike }],
        keepsTraffic: chooseTraffic(kit, ({ along }) => along < 610)
      },
      rate: slowDown({ from: BANG + 0.03, to: 1.65, slow: 0.42, soft: 0.1, back: 0.3 }),
      // The auto behind the cloud, and the street lamp over the footpath.
      lamps: () => [
        { ...actors.getHero(), share: 0.12 },
        { ...at(START + 18.5, 4.5, 4.6), glow: { colour: [26, 15, 6.5], reach: 22 } }
      ],
      prepare: () => (stage.smoke.group.visible = false),
      act(time, dt) {
        wheels.update(actors.getHero(), dt);
        if (time >= BANG && !hasBanged) {
          hasBanged = true;
          explode();
        }
        pour(time, dt);
      },
      view(time) {
        const from = over(...readPlace(time));
        const bike = getPoint(actors.getRival('bike'), { front: -0.5 }, getLevel);
        const auto = getPoint(actors.getHero(), { front: 1 }, getLevel);
        // It looks at the bike until the bang, and at the cloud after it.
        const aim = mixPlaces(bike, auto, easeBetween(BANG + 0.02, BANG + 0.45, time));
        return {
          from,
          at: { x: aim.x, y: from.y + 1.02, z: aim.z },
          focus: 5,
          lens: 28,
          aperture: 4,
          push: 2 * getPush(time, BANG),
          roll: -0.04
        };
      }
    };
  }
};
