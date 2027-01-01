import { easeBetween, lerp } from '../../../../shared/math.js';
import { lightFire } from '../effects/fire.js';
import { createWheelEffects, getPoint, getVelocity } from '../effects/driving.js';
import { createTrack } from '../track.js';
import { OURS, RIVAL } from './cast.js';
import { gap } from './gap.js';
import { chooseTraffic, slowDown } from './tools.js';

const PACE = 15;
const START = 566;
// When the fire goes up behind them, and where: metres behind the bike.
const BOOM = 0.9;
const BEHIND = 15;
// How far behind the bike each auto is, to which side, and how far it leans over on two wheels.
const HUNTERS = [
  { id: 'left', behind: 3.9, offset: -2.35, lean: 0.3, ...OURS },
  { id: 'right', behind: 4.8, offset: 1.7, lean: -0.34, ...RIVAL }
];

// Not in the first reel: the bike slides towards the camera, two autos hunt it on two wheels, and a wall of fire goes up
// behind them in slow motion. The still at 1.42 s is the poster.
export const poster = {
  timeOfDay: 'blue',
  vehicle: 'bike',
  looks: 64,
  seconds: 3.4,
  clears: gap.clears,
  finish: {
    exposure: 1.15,
    vignette: 0.5,
    bloom: { strength: 0.16, radius: 0.6, threshold: 1.1 }
  },
  direct(kit) {
    const { onRoad, effects, actors, getGround, over, at } = kit;
    const { sparks } = effects;
    const createLane = (behind, offset, options) =>
      createTrack({
        points: onRoad(
          [-1.5, 0, 1, 2, 3].map((t) => ({ t, along: START + PACE * t - behind, offset }))
        ),
        ...options
      });
    const hero = createLane(0, 0, {
      vehicle: 'bike',
      slide: [[0, 0.42]],
      skid: [[0, 1]],
      lean: [[0, -0.42]]
    });
    const wheels = [
      createWheelEffects(effects, { index: 0, vehicle: 'bike', dust: 2 }),
      createWheelEffects(effects, { index: 1, dust: 1.6 }),
      createWheelEffects(effects, { index: 2, dust: 1.6 })
    ];
    const fire = at(START + PACE * BOOM - BEHIND, 0, 2.2);
    let hasBurnt = false;
    let owed = 0;

    // Sparks from the foot rest of the bike, which scrapes over the road.
    function scrape(dt) {
      const bike = actors.getHero();
      const { x, z } = getVelocity(bike);
      owed += dt * 1500;
      for (; owed > 1; owed--) {
        const place = getPoint(bike, { right: -0.3, front: -0.3, up: 0.08 }, getGround);
        const spray = { x: x * 0.8, y: 2.6, z: z * 0.8 };
        sparks.burst(place, spray, { count: 1, spread: 5, life: 0.6, brightness: 3 });
      }
    }

    return {
      cast: {
        hero,
        look: { auto: 'classic', bike: 'night' },
        plate: 'लय भारी',
        // A wheel that leans over stands on its edge, not in the road.
        body: () => ({ lift: 0.045 }),
        others: HUNTERS.map(({ id, behind, offset, lean, plate, look }) => ({
          id,
          vehicle: 'auto',
          plate,
          look,
          track: createLane(behind, offset, { lean: [[0, lean]] })
        })),
        keepsTraffic: chooseTraffic(kit, () => false)
      },
      lamps: () => [actors.getHero(), actors.getRival('left'), actors.getRival('right')],
      act(time, dt) {
        const drivers = [
          actors.getHero(),
          ...HUNTERS.map(({ id }) => actors.getRival(id))
        ];
        drivers.forEach((state, i) => wheels[i].update(state, dt));
        scrape(dt);
        if (time < BOOM || hasBurnt) return;
        hasBurnt = true;
        lightFire(effects, fire);
      },
      rate: slowDown({ from: BOOM + 0.05, to: 2.9, slow: 0.27, soft: 0.12 }),
      view(time) {
        const place = START + PACE * time;
        // From the side of the road towards the bike, and on past the front of it.
        const near = easeBetween(0, BOOM, time);
        const past = easeBetween(1.2, 1.75, time);
        return {
          from: over(
            place + lerp(7, 4.1, near),
            lerp(lerp(1.6, 0.02, near), -0.9, past),
            0.36
          ),
          at: over(place, -0.22, 1.12),
          lens: 33,
          aperture: 5.6,
          roll: 0.07
        };
      }
    };
  }
};
