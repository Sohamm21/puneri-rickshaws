import {
  blendPoses,
  getStandingPlace,
  placePose
} from '../../../../client/bike/riderPoses.js';
import { createWavingPose } from '../../../../client/world/passengers/boardingPoses.js';
import { getPassengerLook } from '../../../../client/world/passengers/looks.js';
import { easeBetween } from '../../../../shared/math.js';
import { createWheelEffects } from '../effects/driving.js';
import { createPassenger } from '../people.js';
import { createTrack } from '../track.js';
import { RIVAL } from './cast.js';
import { chooseTraffic, createWay, mixPlaces } from './tools.js';

// The passenger of the last two shots waits 641 m along the road.
export const LAST_PASSENGER = { id: 21, kind: 'tourist', spot: 57 };
export const STOP = { along: 640.9, offset: -4.05 };

// When her arm goes up, and when it comes down again because the auto stands.
const ARM = { rises: [-0.25, 0.12], falls: [1.75, 2.15] };
const WAVES_PER_SECOND = 1.9;

// Her pose at a `time`: she waves with her whole left arm, the one beside the camera, high above her head, for somebody `height` times as tall as
// the people of the game.
function getWavingPose(time, height) {
  const resting = createWavingPose(0, height);
  const waving = createWavingPose(-1, height);
  // She looks at the autos, which come from her right.
  waving.head.copy(createWavingPose(1, height).head);
  const swing = Math.sin(time * WAVES_PER_SECOND * Math.PI * 2);
  const hand = waving.hands[-1];
  hand.end.set(-0.27, 1.84 - 0.04 * Math.abs(swing), -0.24 - 0.2 * swing);
  hand.hint.set(-0.42, 1.55, -0.22 - 0.06 * swing);
  hand.end.multiplyScalar(height);
  hand.hint.multiplyScalar(height);
  hand.hold = 0;
  const raised = easeBetween(...ARM.rises, time) * (1 - easeBetween(...ARM.falls, time));
  return blendPoses(resting, waving, raised);
}

// Shot 14: two autos race for one passenger who waves. Ours slides in broadside and stops at her feet.
export const wave = {
  timeOfDay: 'blue',
  looks: 32,
  clears: { trees: ['E644', 'E631'] },
  finish: { exposure: 1.55 },
  isSwept: true,
  direct(kit) {
    const { at, onRoad, effects, actors, over, stage, getGround } = kit;
    const hero = createTrack({
      points: onRoad([
        { t: -1.5, along: 595, offset: 0.2 },
        { t: -0.6, along: 613.3, offset: 0.5 },
        { t: 0, along: 623, offset: 0.4 },
        { t: 0.35, along: 628.6, offset: -0.3 },
        { t: 0.75, along: 634.6, offset: -1.9 },
        { t: 1.15, along: 638.7, offset: -3.4 },
        { t: 1.45, along: 640.6, offset: -3.95 },
        { t: 1.7, ...STOP },
        { t: 4, ...STOP }
      ]),
      slide: [
        [0.15, 0],
        [0.65, -0.75],
        [1, -0.8],
        [1.6, 0]
      ],
      skid: [
        [0.15, 0],
        [0.3, 1],
        [1.2, 1],
        [1.55, 0]
      ],
      lean: [
        [0.4, 0],
        [0.85, -0.13],
        [1.2, -0.1],
        [1.55, 0]
      ]
    });
    const rival = createTrack({
      points: onRoad([
        { t: -1.5, along: 590, offset: -1.8 },
        { t: -0.6, along: 604, offset: -1.7 },
        { t: 0, along: 613.5, offset: -1.6 },
        { t: 0.6, along: 623, offset: -0.6 },
        { t: 1.2, along: 633, offset: 1 },
        { t: 1.8, along: 643.5, offset: 1.6 },
        { t: 3, along: 664, offset: 1.4 }
      ])
    });
    const passenger = createPassenger(LAST_PASSENGER.kind, LAST_PASSENGER.id);
    const { height } = getPassengerLook(LAST_PASSENGER.id);
    // She faces the road, turned a little towards the autos that come.
    const kerb = at(641, -6.1);
    const place = getStandingPlace({
      x: kerb.x,
      y: getGround(kerb.x, kerb.z),
      z: kerb.z,
      yaw: at(641).yaw - Math.PI / 2 - 0.3
    });
    const wheels = createWheelEffects(effects, { index: 0, smoke: 1.3, dust: 1.4 });
    const rivalWheels = createWheelEffects(effects, { index: 1, dust: 1.4 });
    const readPlace = createWay([
      [-1, 645.3, -6.75, 0.95],
      [0, 645.4, -6.7, 0.95],
      [0.9, 646.1, -6.3, 0.85],
      [1.7, 646.6, -5.35, 0.8],
      [2.6, 646.3, -5.2, 0.85]
    ]);
    return {
      cast: {
        hero,
        others: [{ id: 'rival', vehicle: 'auto', ...RIVAL, track: rival }],
        keepsTraffic: chooseTraffic(kit, ({ along }) => along < 560)
      },
      lamps: () => [actors.getHero(), actors.getRival('rival')],
      prepare: () => stage.scene.add(passenger.mesh),
      figures: [passenger],
      act(time, dt) {
        passenger.setPose(placePose(getWavingPose(time, height), place));
        wheels.update(actors.getHero(), dt);
        rivalWheels.update(actors.getRival('rival'), dt);
      },
      view(time) {
        const from = over(...readPlace(time));
        const aim = mixPlaces(
          over(641, -6.1),
          actors.getHero(),
          0.08 + 0.4 * easeBetween(0.2, 1.3, time)
        );
        return {
          from,
          at: { ...aim, y: from.y + 0.6 },
          lens: 35,
          aperture: 0.8,
          focus: 5
        };
      }
    };
  }
};
