import { BIKE } from '../../../../shared/config.js';
import { clamp, easeBetween } from '../../../../shared/math.js';
import { createWheelEffects, getPoint, getVelocity } from '../effects/driving.js';
import { getKnock } from '../lens.js';
import { createTrack } from '../track.js';
import { chooseTraffic, createWay, mixPlaces, slowDown } from './tools.js';

export const HIT = 0.85;
// Metal touches the road this long after the hit, and slides until then.
const DOWN = HIT + 0.33;
const STILL = HIT + 2.15;

// How the bike goes on until it is hit, and then slides on its side until it lies there. `points` are along the road.
export const BIKE_FALLS = {
  vehicle: 'bike',
  points: [
    { t: -2, along: 549.1, offset: -0.6 },
    { t: -1, along: 556.1, offset: -0.6 },
    { t: 0, along: 563.1, offset: -0.6 },
    { t: 0.5, along: 566.6, offset: -0.55 },
    { t: HIT, along: 569.15, offset: -0.5 },
    { t: HIT + 0.1, along: 570.2, offset: -0.35 },
    { t: HIT + 0.3, along: 572.4, offset: 0.1 },
    { t: HIT + 0.6, along: 574.9, offset: 0.7 },
    { t: HIT + 0.9, along: 577.1, offset: 1 },
    { t: HIT + 1.3, along: 579.3, offset: 1.25 },
    { t: HIT + 1.7, along: 580.75, offset: 1.37 },
    { t: STILL, along: 581.3, offset: 1.42 },
    { t: 5, along: 581.3, offset: 1.42 }
  ],
  slide: [
    [HIT, 0],
    [HIT + 1.25, -1.7],
    [HIT + 1.7, -2.35],
    [STILL, -2.6]
  ],
  // It rocks once as it comes to rest.
  lean: [
    [STILL - 0.12, 0],
    [STILL, 0.05],
    [STILL + 0.13, -0.025],
    [STILL + 0.25, 0]
  ]
};

// Shot 11: the auto rams a bike taxi from behind. The bike goes over in slow motion, and slides past the lens on its side
// in a shower of sparks.
export const knockdownLong = {
  timeOfDay: 'blue',
  // Nobody gets up again here: the rider and the bike stay down.
  changeGame() {
    BIKE.fall.downTime = 20;
    BIKE.fall.remount.lie = { least: 18, most: 18 };
  },
  clears: { trees: ['E575', 'E565', 'W577'] },
  looks: 40,
  finish: { exposure: 1.5 },
  direct(kit) {
    const { at, onRoad, effects, actors, getGround } = kit;
    const hero = createTrack({
      points: onRoad([
        { t: -2, along: 525.5, offset: -1.9 },
        { t: -1, along: 540, offset: -1.7 },
        { t: 0, along: 554.6, offset: -1.35 },
        { t: 0.5, along: 562, offset: -1.1 },
        { t: HIT, along: 567.2, offset: -0.95 },
        { t: 1.1, along: 570, offset: -1.3 },
        { t: 1.6, along: 574.4, offset: -2.4 },
        { t: 2.2, along: 579.5, offset: -2.7 },
        { t: 3, along: 587, offset: -2.5 }
      ]),
      skid: [
        [HIT, 0],
        [HIT + 0.05, 0.8],
        [HIT + 0.4, 0.8],
        [HIT + 0.7, 0]
      ]
    });
    const bike = createTrack({ ...BIKE_FALLS, points: onRoad(BIKE_FALLS.points) });
    const heroWheels = createWheelEffects(effects, { index: 0, dust: 1.4 });
    const bikeWheels = createWheelEffects(effects, { index: 1, vehicle: 'bike' });
    const { smoke, sparks, debris, random } = effects;
    let hasHit = false;
    let owed = 0;

    // Glass, dust and a few sparks where the front of the auto meets the bike.
    function crash() {
      const place = getPoint(
        actors.getHero(),
        { right: 0.35, front: 1.35, up: 0.55 },
        getGround
      );
      const velocity = { ...getVelocity(actors.getHero()), y: 1.4 };
      debris.burst('glass', place, velocity, { count: 90, spread: 2.8, room: 0.15 });
      sparks.burst(
        place,
        { ...velocity, y: 2 },
        { count: 170, spread: 5, life: 0.5, brightness: 2 }
      );
      for (let i = 0; i < 26; i++) {
        const away = {
          x: velocity.x * 0.7 + (random() - 0.5) * 4,
          y: random() * 1.2,
          z: velocity.z * 0.7 + (random() - 0.5) * 4
        };
        smoke.add('dust', { ...place, y: place.y - 0.3 }, away, {
          size: 0.16,
          growth: 6,
          life: 2.6,
          opacity: 0.16
        });
      }
    }

    // The handlebar and the crash guard scrape over the tar.
    function scrape(time, dt) {
      if (time < DOWN || time > STILL) return;
      const state = actors.getRival('bike');
      const velocity = getVelocity(state);
      const pace = Math.hypot(velocity.x, velocity.z);
      owed += dt * 1500 * clamp(pace / 9, 0, 1);
      const count = Math.floor(owed);
      owed -= count;
      for (let i = 0; i < count; i++) {
        const point =
          random() < 0.6 ? { right: 0.62, front: 0.42 } : { right: 0.42, front: -0.35 };
        const place = getPoint(state, { ...point, up: 0.03 }, getGround);
        const spray = { x: velocity.x * 0.75, y: 1.9, z: velocity.z * 0.75 };
        sparks.burst(place, spray, { count: 1, spread: 2.6, life: 0.6, brightness: 2 });
      }
      if (random() < dt * 45) {
        const place = getPoint(state, { right: 0.4, up: 0.05 }, getGround);
        const away = { x: velocity.x * 0.3, y: 0.4, z: velocity.z * 0.3 };
        smoke.add('dust', place, away, {
          size: 0.2,
          growth: 5,
          life: 2.4,
          opacity: 0.15
        });
      }
    }

    // Along the road, to its right and above it.
    const readPlace = createWay([
      [-1, 560, 1.6, 0.5],
      [0, 566.9, 1.5, 0.48],
      [HIT, 572.6, 1.5, 0.4],
      [HIT + 0.35, 575.4, 1.6, 0.32],
      [HIT + 0.8, 579.2, 1.9, 0.28],
      [HIT + 1.3, 582.4, 2.2, 0.28],
      [HIT + 1.8, 584.4, 2.3, 0.28],
      [HIT + 2.2, 585, 2.3, 0.28],
      [5, 585.2, 2.3, 0.28]
    ]);
    return {
      cast: {
        hero,
        others: [
          {
            id: 'bike',
            vehicle: 'bike',
            look: { bike: 'night' },
            plate: 'लय भारी',
            track: bike
          }
        ],
        keepsTraffic: chooseTraffic(kit, ({ along }) => along < 505 || along > 640)
      },
      rate: slowDown({ from: 0.72, to: 2.05, slow: 0.3 }),
      lamps: () => [actors.getHero()],
      act(time, dt) {
        heroWheels.update(actors.getHero(), dt);
        if (time < HIT) bikeWheels.update(actors.getRival('bike'), dt);
        if (time >= HIT && !hasHit) {
          hasHit = true;
          actors.fall('bike', 1);
          crash();
        }
        scrape(time, dt);
      },
      view(time) {
        const [along, offset, height] = readPlace(time);
        const down = easeBetween(HIT, DOWN, time);
        const rider = getPoint(actors.getRival('bike'), { right: 0.5 * down }, getGround);
        const auto = actors.getHero();
        const aim = mixPlaces(rider, auto, 0.3 * (1 - easeBetween(HIT, HIT + 0.6, time)));
        const from = at(along, offset, height);
        const y =
          from.y +
          1.05 -
          0.3 * easeBetween(HIT, HIT + 0.6, time) +
          0.55 * easeBetween(HIT + 0.9, HIT + 1.9, time);
        return {
          from,
          at: { ...aim, y },
          lens: 27,
          aperture: 2.2,
          // It calms down as soon as the bike slides.
          shake:
            (0.7 + 3.5 * getKnock(time, HIT, 0.25) + 2 * getKnock(time, DOWN, 0.3)) *
            (1 - easeBetween(DOWN, DOWN + 0.3, time)),
          roll: 0.04
        };
      }
    };
  }
};
