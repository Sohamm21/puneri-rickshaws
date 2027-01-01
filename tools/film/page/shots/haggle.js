import { PointLight } from 'three';
import { getStandingPlace, placePose } from '../../../../client/bike/riderPoses.js';
import { easeBetween, lerp } from '../../../../shared/math.js';
import { createDriver } from '../../people/driver.js';
import { createKaku } from '../../people/kaku.js';
import { getDirections } from '../../../../shared/traffic/impact.js';
import { createWheelEffects, getPoint } from '../effects/driving.js';
import { createActing, hideGamePeople } from '../people.js';
import { createTrack } from '../track.js';
import { BAR, driving } from './driverPoses.js';
import { chooseTraffic, pointAtSun } from './tools.js';

// The scooters that park in front of Goodluck.
export const KERB = ['W135', 'W136', 'W137', 'W139', 'W140', 'W141'];
// `spot` is where the game lets her wait, numbered as in shared/match/kerbSpots.js.
export const KAKU = { id: 28, kind: 'kaku', spot: 6 };
// The light of the evening on the front of the cafe, for this shot and the next one.
export const EVENING = {
  sky: { sun: pointAtSun(12, -150) },
  clouds: [255, 214, 168],
  light: { from: pointAtSun(27, -62), strength: 6.2, colour: [1, 0.72, 0.46] }
};
const BEAT = 60 / 130;
// When the picture cuts, in seconds: over her shoulder, to her from behind, and in front of the auto.
const [PRICE, ANSWER, OFF] = [2, 4.5, 7].map((beats) => beats * BEAT);
// Where the auto stands, and she.
const PLACE = { along: 139.2, offset: -4.4 };
const SPOT = { along: 138.95, offset: -3.05 };
// He stops at an angle, with the nose to the road.
const SLANT = -0.28;
const STOPS = 0.74;
const PULLS = 3.62;

const FEET = [
  [-0.09, 0.085, 0.01],
  [0.09, 0.085, 0.01]
];
// Her weight is on her left leg.
export const upright = (more) => ({
  hip: [-0.045, 0.822, 0],
  pitch: 0,
  roll: 0.05,
  feet: FEET,
  ...more
});
const DROPPED = [0.26, 0.77, -0.05];
const RESTING = [-0.24, 0.84, -0.12];
const HOLDING = [-0.27, 0.9, -0.2];
const HER_ELBOWS = [
  [-0.45, 0.8, 0.2],
  [0.6, 0.9, 0]
];
const scolding = (hand, more) =>
  upright({ pitch: 0.05, hands: [HOLDING, hand], elbows: HER_ELBOWS, ...more });
// She listens, throws up her hand, and is left standing with it.
const HER_PART = [
  [ANSWER + 0.05, upright({ hands: [RESTING, DROPPED] })],
  [ANSWER + 0.32, scolding([0.4, 1.56, -0.14], { head: 0.1 })],
  [ANSWER + 0.62, scolding([0.48, 1.4, -0.22])],
  [ANSWER + 0.92, scolding([0.42, 1.57, -0.12], { head: 0.08 })],
  [PULLS + 0.1, scolding([0.44, 1.5, -0.16])],
  [PULLS + 0.6, scolding([0.42, 1.3, -0.2], { pitch: 0.09, headTurn: -0.2 })],
  [PULLS + 1.4, scolding([0.4, 1.2, -0.2], { pitch: 0.06, headTurn: -0.3 })]
];
// He turns to her, and his hand says the price, and later that she may go.
const turned = (hand, more) =>
  driving({
    headTurn: -1.62,
    twist: -0.75,
    hands: [[-0.24, 1.04, -0.55], hand],
    elbows: [
      [-0.42, 0.85, -0.2],
      [0.42, 0.8, -0.2]
    ],
    ...more
  });
const REST = [0.3, 0.8, -0.38];
const OPEN = [null, [1.2, 0.2, 1.35]];
// His arm stays in front of the rails behind his seat, or they would go through it.
const offering = (hand) =>
  turned(hand, {
    turns: OPEN,
    elbows: [
      [-0.42, 0.85, -0.2],
      [0.44, 0.8, -0.28]
    ]
  });
const HIS_PART = [
  [STOPS - 0.25, driving()],
  [PRICE, turned(BAR, { headTurn: -1.3, twist: -0.4 })],
  [PRICE + 0.3, offering([0.55, 1.17, -0.2])],
  [PRICE + 0.55, offering([0.57, 1.09, -0.22])],
  [PRICE + 0.8, offering([0.55, 1.16, -0.2])],
  [ANSWER + 0.1, turned(REST)],
  [OFF - 0.24, turned(REST)],
  [OFF - 0.02, turned([0.6, 1.16, -0.1], { turns: [null, [1.1, 0, 0.7]] })],
  [OFF + 0.14, turned([0.74, 1.2, -0.02], { turns: [null, [1.1, 0, 2.3]] })],
  [PULLS - 0.08, turned([0.62, 1.1, -0.16], { turns: [null, [1.1, 0, 1.4]] })],
  [PULLS + 0.16, driving()]
];

// Shot 2: an auto brakes hard in front of a woman at Goodluck, he names a cheeky price, she throws up her hand, and he
// drives off and leaves her in the dust. Her face stays turned away or far off, because it is not made for a camera from
// close by.
export const haggle = {
  timeOfDay: 'golden',
  daylight: EVENING,
  looks: 48,
  clears: { parkedScooters: KERB, cornerPosts: ['W146'], signals: ['W146'] },
  finish: { exposure: 1.2, saturation: 1.08, tint: [1.08, 1, 0.9] },
  direct(kit) {
    const { at, onRoad, getGround, stage, over, effects, actors } = kit;
    const { smoke, debris, random } = effects;
    const arrive = createTrack({
      points: onRoad([
        { t: -1, along: 125, offset: -4.1 },
        { t: 0, along: 135.7, offset: -4.25 },
        { t: 0.25, along: 137.8, offset: -4.33 },
        { t: 0.5, along: 138.95, offset: -4.39 },
        { t: STOPS, ...PLACE },
        { t: PULLS, ...PLACE }
      ]),
      slide: [
        [0.15, 0],
        [0.62, SLANT]
      ],
      skid: [
        [0.05, 0],
        [0.15, 1],
        [STOPS - 0.1, 0.9],
        [STOPS + 0.04, 0]
      ]
    });
    const [standing, ...onwards] = onRoad([
      { t: PULLS - 1, ...PLACE },
      { t: PULLS - 0.5, ...PLACE },
      { t: PULLS, ...PLACE },
      { t: PULLS + 0.12, along: PLACE.along + 0.12, offset: PLACE.offset + 0.03 },
      { t: PULLS + 0.35, along: 140.2, offset: -4.15 },
      { t: PULLS + 0.6, along: 142.3, offset: -3.92 },
      { t: PULLS + 0.8, along: 144.8, offset: -3.88 },
      { t: PULLS + 1.4, along: 154, offset: -4 }
    ]);
    const leave = createTrack({
      points: [{ ...standing, yaw: at(PLACE.along).yaw + SLANT }, ...onwards],
      skid: [
        [PULLS, 0],
        [PULLS + 0.08, 1],
        [PULLS + 0.6, 0.3]
      ]
    });
    const wheels = createWheelEffects(effects, { index: 0, smoke: 0.55, dust: 2 });
    const [driver, kaku] = [createDriver(), createKaku()];
    const [playHer, playHim] = [HER_PART, HIS_PART].map(createActing);
    const { yaw: road } = at(PLACE.along);
    const { forward } = getDirections(road);
    // How many cuts have cleared the air so far.
    let cleared = 0;

    // The wind of the auto that leaves takes the end of her saree along.
    function actHer(time) {
      const gust =
        easeBetween(PULLS + 0.15, PULLS + 0.5, time) *
        (1 - 0.5 * easeBetween(PULLS + 0.9, PULLS + 1.5, time));
      const flutter = Math.sin(time * 17) * 0.13 + Math.sin(time * 29) * 0.05;
      kaku.setBreeze({ back: gust * (0.55 + flutter), aside: -gust * (0.5 + flutter) });
      kaku.setPose(
        placePose(
          playHer(time),
          getStandingPlace({
            ...at(SPOT.along, SPOT.offset),
            yaw: road + Math.PI / 2 - 0.4
          })
        )
      );
    }

    function actHim(time) {
      const { x, z, yaw } = actors.getHero();
      driver.setPose(
        placePose(playHim(time), getStandingPlace({ x, y: getGround(x, z), z, yaw }))
      );
    }

    // A few dry leaves fly ahead when he brakes, and up behind him when he leaves.
    function throwLeaves(time, dt) {
      const isBraking = time > 0.2 && time < STOPS;
      const isLeaving = time > PULLS + 0.05 && time < PULLS + 0.7;
      if ((!isBraking && !isLeaving) || random() > dt * 45) return;
      const pace = isBraking ? 3.5 : -2.5;
      const point = { right: random() * 1.4 - 0.4, front: isBraking ? 1 : -1, up: 0.05 };
      const away = {
        x: forward.x * pace,
        y: 1.4 + random(),
        z: forward.z * pace
      };
      const place = getPoint(actors.getHero(), point, getGround);
      debris.burst('leaf', place, away, { count: 1, spread: 1.6 });
    }

    // What his back wheels throw up when he leaves. It rolls over the camera and ends the shot.
    function leaveDust(time, dt) {
      if (time < PULLS + 0.04 || time > PULLS + 1.3) return;
      const count = 420 * dt;
      for (let i = 0; i < Math.floor(count + random()); i++) {
        const side = random() < 0.35 ? -0.55 : 0.55;
        const point = { right: side + random() * 0.3, front: -0.9, up: 0.08 };
        const place = getPoint(actors.getHero(), point, getGround);
        const back = 0.4 + random() * 2.2;
        const away = {
          x: -forward.x * back + (random() - 0.5) * 2.6,
          y: 0.3 + random() * 1.8,
          z: -forward.z * back + (random() - 0.5) * 2.6
        };
        smoke.add('dust', place, away, {
          size: 0.32,
          growth: 8,
          life: 2,
          opacity: 0.15,
          softness: 0.6
        });
      }
    }

    // Only the dust behind the auto stays when the picture cuts, or it would lie like fog over the two.
    function clearTheAir(cut) {
      if (cleared >= cut) return;
      cleared = cut;
      const { right } = getDirections(road);
      const behind = at(PLACE.along, -5.6);
      smoke.takeAway(
        ({ x, z }) => (x - behind.x) * right.x + (z - behind.z) * right.z > 0
      );
    }

    // Low on the road: he comes in from behind her and stops with the nose towards the lens.
    const getArrival = (time) => ({
      from: over(141.2, lerp(-0.75, -0.95, easeBetween(-0.2, PRICE, time)), 0.42),
      at: over(139.2, -4.8, 1.75),
      lens: 22,
      aperture: 5.6,
      focus: 3.8
    });

    // Over her shoulder, slowly closer to him.
    function getOffer(time) {
      const share = easeBetween(PRICE - 0.3, ANSWER + 0.3, time);
      return {
        from: over(139.6, -1.5 - 0.16 * share, 1.46),
        at: over(138.95, -4.4, 1.34),
        lens: 45,
        aperture: 2,
        focus: 2.85 - 0.16 * share
      };
    }

    // From low behind her, closer with her hand, and then on to his face.
    function getScorn(time) {
      const share = easeBetween(ANSWER + 0.05, ANSWER + 0.5, time);
      return {
        from: over(140.2 - 0.14 * share, -1.1 - 0.26 * share, 0.8),
        at: over(138.98, -3.9, 1.22 + 0.04 * share),
        lens: 28,
        aperture: 2.8,
        focus: lerp(2.1, 3.25, easeBetween(ANSWER + 0.45, ANSWER + 0.75, time))
      };
    }

    // In front of him, beside the way he takes past the lens, with her behind.
    const getEscape = () => ({
      from: over(143.9, -2.6, 0.7),
      at: over(139.2, -3.72, 1.4),
      lens: 30,
      aperture: 4,
      focus: 4.4
    });

    return {
      cast: {
        hero: (time) => (time < PULLS - 0.03 ? arrive : leave)(time),
        // He has settled when the picture cuts to him.
        bouncing: (time) =>
          1 - 0.7 * easeBetween(STOPS, PRICE, time) + 0.7 * easeBetween(OFF, PULLS, time),
        keepsTraffic: chooseTraffic(kit, ({ along }) => along > 175)
      },
      figures: [driver, kaku],
      prepare() {
        hideGamePeople(stage.scene, stage.getRide());
        stage.scene.add(driver.group, kaku.group);
        // Light that the road throws back under his roof.
        const { x, y, z } = at(PLACE.along + 0.45, PLACE.offset + 1.2, 1.05);
        const glow = new PointLight(0xffd2a0, 1, 2.2, 1.6);
        glow.position.set(x, y, z);
        stage.scene.add(glow);
      },
      act(time, dt) {
        wheels.update(actors.getHero(), dt);
        throwLeaves(time, dt);
        leaveDust(time, dt);
        actHer(time);
        actHim(time);
      },
      view(time) {
        if (time < PRICE) return getArrival(time);
        clearTheAir(1);
        if (time < ANSWER) return getOffer(time);
        clearTheAir(2);
        return time < OFF ? getScorn(time) : getEscape();
      }
    };
  }
};
