import { Matrix4, Quaternion, Vector3 } from 'three';
import { AUTO_SEAT } from '../../../../client/rickshaw/passengerPoses.js';
import {
  blendPoses,
  getStandingPlace,
  placePose
} from '../../../../client/bike/riderPoses.js';
import { readMovement } from '../../../../client/world/passengers/boardingPoses.js';
import { getDirections } from '../../../../shared/traffic/impact.js';
import { easeBetween, lerp } from '../../../../shared/math.js';
import { createDriver } from '../../people/driver.js';
import { createKaku } from '../../people/kaku.js';
import { createWheelEffects, getPoint, getVelocity } from '../effects/driving.js';
import { createLitter, createWake } from '../effects/litter.js';
import { createActing, hideGamePeople } from '../people.js';
import { createTrack } from '../track.js';
import { EVENING, KERB, upright } from './haggle.js';
import { OURS, RIVAL } from './cast.js';
import { BAR, driving } from './driverPoses.js';
import { chooseTraffic } from './tools.js';

const BEAT = 60 / 130;
// When the picture cuts, in seconds of the film: to her feet, to the auto from the side, and to the one who was too late.
const [FEET, SIDE, LATE] = [2, 4, 7].map((beats) => beats * BEAT);
// She steps in, and the next picture shows her on the seat: sitting down itself is not shown.
const SEATED = SIDE + 0.36;
// In seconds of the street: when the rival stands, when she lifts her foot, how long she needs to sit, and when he is off.
const STOPS = 1.62;
const CLIMBS = 1.6;
const SITTING = 1.45;
const PULLS = 2.98;
// The rival stops here, with his back seat beside her.
const STOP = { along: 140.2, offset: -3.62 };
const DOOR = { along: STOP.along - 0.33, offset: STOP.offset - 1 };
// She is smaller than the passengers for whom the way into the auto is made.
const SHORTER = 0.075;
// When she has reached each pose of that way, as shares: hand on the post, foot on the floor, up, turned, seated.
const PACES = [0, 0.2, 0.36, 0.58, 0.78, 1];
const LITTER = [
  ['page', 128.2, -1.6],
  ['cup', 126.4, -0.7],
  ['cup', 131.2, -1.4],
  ['bag', 130.3, -0.9]
];

const ARM_OUT = [
  [-0.27, 0.86, -0.1],
  [0.36, 1.3, -0.42]
];
const elbows = [
  [-0.45, 0.8, 0.2],
  [0.6, 0.9, 0]
];
// She stops an auto, and pulls back from the one that comes too close.
const HER_PART = [
  [0, upright({ headTurn: -0.8, hands: ARM_OUT, elbows })],
  [0.5, upright({ headTurn: -0.8, hands: [ARM_OUT[0], [0.38, 1.36, -0.4]], elbows })],
  [1, upright({ headTurn: -0.9, hands: ARM_OUT, elbows })],
  [
    1.24,
    upright({
      hip: [-0.03, 0.815, 0.05],
      pitch: 0.17,
      headTurn: -0.7,
      hands: [
        [-0.2, 1.05, -0.2],
        [0.16, 1.18, -0.2]
      ],
      elbows
    })
  ],
  [
    1.55,
    upright({
      pitch: 0.05,
      headTurn: -0.3,
      hands: [
        [-0.24, 0.95, -0.18],
        [0.2, 1.05, -0.24]
      ],
      elbows
    })
  ]
];
const waving = (hand, roll) =>
  driving({
    hip: [-0.24, 0.735, -0.14],
    roll: -0.24,
    hands: [hand, BAR],
    elbows: [
      [-1, 0.8, 0],
      [0.42, 0.85, -0.2]
    ],
    turns: [[0.1, 0, roll], null]
  });
// He drives, and waves back at the one who was too late.
const HIS_PART = [
  [0, driving()],
  [PULLS - 0.12, driving()],
  [PULLS + 0.06, waving([-0.98, 1.56, 0.02], -2.7)],
  [PULLS + 0.24, waving([-1.06, 1.36, 0.02], -1.9)],
  [PULLS + 0.42, waving([-0.96, 1.58, 0.02], -2.7)],
  [PULLS + 0.6, waving([-1.06, 1.36, 0.02], -1.9)],
  [PULLS + 0.8, waving([-0.96, 1.56, 0.02], -2.7)],
  [PULLS + 1.2, waving([-1.06, 1.36, 0.02], -1.9)]
];

// Shot 3: a black auto comes for her, but the red one of a rival tears past it, cuts in and takes her, and leaves the
// other one in the dust. This time the model of the player plays the rival.
export const steal = {
  timeOfDay: 'golden',
  daylight: EVENING,
  clears: { parkedScooters: KERB, cornerPosts: ['W146'], signals: ['W146'] },
  finish: { exposure: 1.2, saturation: 1.08, tint: [1.08, 1, 0.9] },
  looks: 56,
  direct(kit) {
    const { at, onRoad, effects, actors, over, getGround, getLevel, stage } = kit;
    const { smoke, debris, random } = effects;
    const arrive = createTrack({
      points: onRoad([
        { t: -1, along: 101, offset: -1 },
        { t: 0, along: 119.3, offset: -1 },
        { t: 0.6, along: 130.6, offset: -0.95 },
        { t: 0.9, along: 135.6, offset: -1.3 },
        { t: 1.1, along: 138, offset: -2.3 },
        { t: 1.3, along: 139.4, offset: -3.15 },
        { t: 1.5, along: 140.08, offset: -3.55 },
        { t: STOPS + 0.05, ...STOP },
        { t: PULLS, ...STOP }
      ]),
      skid: [
        [0.88, 0],
        [0.96, 1],
        [1.5, 0.9],
        [STOPS + 0.05, 0]
      ],
      slide: [
        [0.85, 0],
        [1.15, -0.3],
        [1.4, -0.14],
        [STOPS + 0.05, 0]
      ],
      lean: [
        [0, 0.02],
        [0.75, 0.05],
        [1.05, -0.1],
        [1.35, 0.03],
        [STOPS + 0.05, 0]
      ]
    });
    const [standing, ...onwards] = onRoad([
      { t: PULLS - 1, ...STOP },
      { t: PULLS - 0.5, ...STOP },
      { t: PULLS, ...STOP },
      { t: PULLS + 0.12, along: STOP.along + 0.12, offset: STOP.offset },
      { t: PULLS + 0.3, along: 141, offset: -3.55 },
      { t: PULLS + 0.6, along: 143.8, offset: -3 },
      { t: PULLS + 0.9, along: 148.4, offset: -2 },
      { t: PULLS + 1.4, along: 157, offset: -1.2 }
    ]);
    const leave = createTrack({
      points: [{ ...standing, yaw: at(STOP.along).yaw }, ...onwards],
      skid: [
        [PULLS, 0],
        [PULLS + 0.08, 1],
        [PULLS + 0.5, 0]
      ]
    });
    const hero = (time) => (time < PULLS - 0.03 ? arrive : leave)(time);
    const ours = createTrack({
      points: onRoad([
        { t: -1.6, along: 112, offset: -3.6 },
        { t: 0, along: 126.4, offset: -3.7 },
        { t: 0.6, along: 131.2, offset: -3.7 },
        { t: 0.9, along: 133.2, offset: -3.7 },
        { t: 1.1, along: 134.6, offset: -3.7 },
        { t: 1.3, along: 135.9, offset: -3.7 },
        { t: 1.5, along: 136.8, offset: -3.7 },
        { t: 1.68, along: 137.2, offset: -3.7 },
        { t: 1.8, along: 137.3, offset: -3.7 },
        { t: 6, along: 137.3, offset: -3.7 }
      ]),
      skid: [
        [0.95, 0],
        [1.05, 0.8],
        [1.6, 0.5],
        [1.75, 0]
      ]
    });
    const wheels = [0.3, 0.3].map((share, index) =>
      createWheelEffects(effects, { index, smoke: share, dust: share * 2 })
    );
    const litter = createLitter({
      random,
      getGround,
      getWind: createWake(actors.getHero)
    });
    const [driver, kaku] = [createDriver(), createKaku()];
    const [playHer, playHim] = [HER_PART, HIS_PART].map(createActing);
    const { yaw: road } = at(STOP.along);
    const kerb = at(DOOR.along, DOOR.offset - 0.12);
    const ground = (place) => getGround(place.x, place.z);
    const climb = AUTO_SEAT.getClimb(
      { hasBackpack: false, isSaree: true },
      ground(kerb) - ground(at(STOP.along, STOP.offset)),
      0.95
    ).map((key, i) => ({ ...key, at: PACES[i] }));
    // She holds on to the bar behind the driver, and her elbows hang below her hands, or an arm would go across her face.
    for (const { pose } of climb.slice(1, 3))
      pose.hands[-1].end.add({ x: 0, y: -0.08, z: -0.09 });
    climb[3].pose.hands[-1].end.y -= 0.12;
    for (const { pose } of climb.slice(1, -1))
      for (const side of [-1, 1])
        pose.hands[side].hint
          .copy(pose.hands[side].end)
          .add({ x: -0.3, y: -0.6, z: side * 0.1 });
    let hasPulledOff = false;
    let isClear = false;
    // The second of the street in which the picture cuts to her on the seat.
    let seatedSince = null;

    // On the seat: the springs still swing a little, and she turns her head to the driver.
    function getSeatedPose(time) {
      const since = time - seatedSince;
      const swing = 0.03 * Math.exp(-since * 4) * Math.cos(since * 13);
      const pose = placePose(
        readMovement(climb, 1),
        new Matrix4().makeTranslation(0, swing, 0)
      );
      // Her hands lie in her lap.
      const { x, y, z } = pose.hip;
      pose.hands[-1].end.set(x - 0.08, y + 0.15, z - 0.22);
      pose.hands[-1].hint.set(x - 0.36, y + 0.16, z + 0.06);
      pose.hands[1].end.set(x + 0.06, y + 0.16, z - 0.25);
      pose.hands[1].hint.set(x + 0.36, y + 0.16, z + 0.06);
      const turn = -0.4 * easeBetween(0.15, 0.7, since);
      pose.head.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn));
      return pose;
    }

    // At the kerb, and then up into the auto at her own pace, where she sits down and rides along.
    function actHer(time) {
      // What he pushes ahead of him takes the end of her saree along.
      const gust = easeBetween(1.05, 1.3, time) * easeBetween(CLIMBS + 0.2, 1.5, time);
      kaku.setBreeze({
        back: gust * (0.6 + 0.15 * Math.sin(time * 26)),
        aside: gust * (0.35 + 0.1 * Math.sin(time * 19))
      });
      const waiting = placePose(
        playHer(time),
        getStandingPlace({ ...kerb, yaw: road - Math.PI / 2 })
      );
      if (time < CLIMBS) {
        kaku.setPose(waiting);
        return;
      }
      const pose =
        seatedSince === null
          ? readMovement(climb, Math.min(1, (time - CLIMBS) / SITTING))
          : getSeatedPose(time);
      const { x, z, yaw } = actors.getHero();
      const place = getStandingPlace({ x, y: getGround(x, z), z, yaw });
      const smaller = placePose(pose, new Matrix4().makeTranslation(0, -SHORTER, 0));
      // Her feet stay on the ground and on the floor, and her hand on the bar.
      for (const limbs of ['hands', 'feet'])
        for (const side of [-1, 1]) smaller[limbs][side] = pose[limbs][side];
      const climbing = placePose(smaller, place);
      const share = easeBetween(CLIMBS, CLIMBS + 0.25, time);
      kaku.setPose(share < 1 ? blendPoses(waiting, climbing, share) : climbing);
    }

    function actHim(time) {
      const { x, z, yaw } = actors.getHero();
      driver.setPose(
        placePose(playHim(time), getStandingPlace({ x, y: getGround(x, z), z, yaw }))
      );
    }

    // Leaves come up behind the rival, and grit flies ahead of his sliding wheels.
    function throwUp(time, dt) {
      const auto = actors.getHero();
      const { x, z } = getVelocity(auto);
      if (time < 1 && random() < dt * 130) {
        const place = getPoint(
          auto,
          { right: -0.3 - random() * 1.7, front: 1 + random() * 4, up: 0.05 },
          getGround
        );
        const away = { x: x * 0.55, y: 1.5, z: z * 0.55 };
        debris.burst('leaf', place, away, { count: 1, spread: 2.4 });
      }
      if (time > 0.98 && time < 1.4 && random() < dt * 220) {
        const place = getPoint(
          auto,
          { right: (random() - 0.5) * 1.3, front: 1.2 - random() * 2, up: 0.04 },
          getGround
        );
        const away = { x: x * 0.95, y: 1.7, z: z * 0.95 };
        debris.burst(random() < 0.16 ? 'leaf' : 'stone', place, away, {
          count: 2,
          spread: 1.7
        });
      }
    }

    // Dust that he leaves behind for ours.
    function pullOff() {
      const { x, z } = getDirections(actors.getHero().yaw).forward;
      for (let i = 0; i < 50; i++) {
        const point = { right: i % 2 ? 0.55 : -0.55, front: -0.9, up: 0.06 };
        const place = getPoint(actors.getHero(), point, getGround);
        const pace = 1 + random() * 4.5;
        const away = {
          x: -x * pace + (random() - 0.5) * 2.4,
          y: 0.2 + random() * 1.4,
          z: -z * pace + (random() - 0.5) * 2.4
        };
        smoke.add('dust', place, away, {
          size: 0.24,
          growth: 6,
          life: 2,
          opacity: 0.075,
          softness: 0.7
        });
      }
      const place = getPoint(actors.getHero(), { front: -0.9, up: 0.05 }, getGround);
      const away = { x: -x * 4, y: 2, z: -z * 4 };
      debris.burst('stone', place, away, { count: 40, spread: 2 });
    }

    // Behind the front wheel of the rival, close to the road, while he passes ours.
    function getChase() {
      const rival = actors.getHero();
      const from = getPoint(rival, { right: -1.08, front: -0.6, up: 0.36 }, getLevel);
      const aim = getPoint(rival, { right: -1.15, front: 8, up: 1.75 }, getLevel);
      return { from, at: aim, lens: 21, aperture: 5.6, focus: 6 };
    }

    // Beside her feet: he comes in across the nose of ours and slides towards the lens.
    function getCutIn(filmTime) {
      const share = easeBetween(FEET, SIDE, filmTime);
      return {
        from: over(143.75 - 0.35 * share, -4.95, 0.36 + 0.04 * share),
        at: over(138.6, -3.85 + 0.15 * share, 1.22),
        lens: 24,
        aperture: 4,
        focus: 4.4
      };
    }

    // Leaves only the dust beyond an `offset` of the road, behind the auto, when the picture cuts to its side, or it would lie like fog over her.
    function clearTheAir(offset) {
      isClear = true;
      const { right } = getDirections(road);
      const behind = at(STOP.along, offset);
      smoke.takeAway(
        ({ x, z }) => (x - behind.x) * right.x + (z - behind.z) * right.z < 0
      );
    }

    // From the footpath, along the whole auto: his head at the one edge, and she gets in behind him.
    function getBoarding(filmTime) {
      const share = easeBetween(SIDE - 0.2, LATE + 0.2, filmTime);
      return {
        from: over(139.5 + 0.25 * share, -8.3 + 0.6 * share, 1.32),
        at: over(139.82 - 0.05 * share, -3.9, 1.62),
        lens: 61,
        aperture: 2.8,
        // From him to her.
        focus: lerp(
          4.75,
          4.35 - 0.6 * share,
          easeBetween(SIDE + 0.3, SIDE + 0.75, filmTime)
        )
      };
    }

    // From further ahead beside the auto: she sits behind him, and he looks at the road.
    function getSeated(filmTime) {
      const share = easeBetween(SEATED, LATE + 0.2, filmTime);
      return {
        from: over(140.75 - 0.15 * share, -7.4 + 0.3 * share, 1.34),
        at: over(139.8, -3.65, 1.3),
        lens: 61,
        aperture: 2.8,
        focus: 3.9 - 0.3 * share
      };
    }

    // From the seat of ours, past the handlebar.
    function getLate(filmTime) {
      const auto = actors.getRival('ours');
      const share = easeBetween(LATE, LATE + 1, filmTime);
      const from = getPoint(
        auto,
        { right: -1, front: 0.2 + 0.25 * share, up: 1.2 },
        getLevel
      );
      const aim = getPoint(auto, { right: -0.55, front: 9, up: 1.45 }, getLevel);
      const focus = lerp(0.9, 6, easeBetween(LATE + 0.05, LATE + 0.35, filmTime));
      return { from, at: aim, lens: 24, aperture: 4, focus };
    }

    return {
      cast: {
        hero,
        ...RIVAL,
        springs: 0.6,
        // It has settled when the picture cuts to its side.
        bouncing: (time) => 1 - 0.85 * easeBetween(1.3, STOPS, time),
        others: [{ id: 'ours', vehicle: 'auto', ...OURS, track: ours }],
        keepsTraffic: chooseTraffic(kit, ({ along }) => along < 70)
      },
      figures: [driver, kaku],
      // Slower at the start of the chase, faster past ours, and nearly still where they almost touch.
      rate(filmTime) {
        if (filmTime < FEET) return 0.7 + 0.7 * easeBetween(0.25, 0.5, filmTime);
        const slow =
          easeBetween(FEET + 0.05, FEET + 0.14, filmTime) *
          easeBetween(FEET + 0.68, FEET + 0.58, filmTime);
        return 1 - 0.66 * slow;
      },
      prepare() {
        hideGamePeople(stage.scene, stage.getRide());
        for (const [kind, along, offset] of LITTER) litter.lay(kind, at(along, offset));
        for (let i = 0; i < 16; i++)
          litter.lay('scrap', at(122 + random() * 14, -2 + random() * 1.8));
        stage.scene.add(driver.group, kaku.group, litter.group);
      },
      act(time, dt) {
        wheels[0].update(actors.getHero(), dt);
        wheels[1].update(actors.getRival('ours'), dt);
        litter.update(dt);
        throwUp(time, dt);
        actHer(time);
        actHim(time);
        if (time < PULLS + 0.06 || hasPulledOff) return;
        hasPulledOff = true;
        pullOff();
      },
      view(time, filmTime) {
        if (filmTime < FEET) return getChase();
        if (filmTime < SIDE) return getCutIn(filmTime);
        if (!isClear) clearTheAir(-3);
        if (filmTime < SEATED) return getBoarding(filmTime);
        if (seatedSince === null) {
          seatedSince = time;
          clearTheAir(-1.8);
          actHer(time);
        }
        return filmTime < LATE ? getSeated(filmTime) : getLate(filmTime);
      }
    };
  }
};
