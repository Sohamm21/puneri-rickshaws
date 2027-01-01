import { easeBetween, lerp } from '../../../../shared/math.js';
import { findLamps, getBeam, paintGlare, softenLamp } from '../effects/beamGlare.js';
import { createWheelEffects, getPoint, hangDust } from '../effects/driving.js';
import { createTrack } from '../track.js';
import { OURS, RIVAL_BIKE } from './cast.js';
import { gap } from './gap.js';
import { chooseTraffic, slowDown } from './tools.js';

const PACE = 14;
const START = 556;
const FLASHES = 0.45;

// For the advertisement: an auto hunts a bike through the dusty evening air. Its upper beam floods the biker from behind, he
// wobbles in the light and slides out of the way, and then the lamps hit the camera.
export const beamChase = {
  timeOfDay: 'blue',
  vehicle: 'auto',
  looks: 48,
  seconds: 1.75,
  clears: gap.clears,
  direct(kit) {
    const { at, onRoad, effects, actors, stage, getGround, getLevel } = kit;
    const { smoke, random } = effects;
    const drive = (points, more = {}) =>
      createTrack({
        ...more,
        points: onRoad(
          points.map(([t, ahead, offset]) => ({
            t,
            along: START + PACE * t + ahead,
            offset
          }))
        )
      });
    const hero = drive([
      [-1.5, 0, -1.1],
      [0, 0, -1],
      [1, 0.4, -0.8],
      [2.4, 1.4, -0.7]
    ]);
    const bike = drive(
      [
        [-1.5, 6.4, -0.6],
        [0, 6.4, -0.5],
        [0.5, 6.4, -0.5],
        [0.75, 6.3, -0.15],
        [1, 6.1, -0.75],
        [1.25, 6.1, 0],
        [1.6, 6.4, 2.3],
        [2.4, 7, 3.4]
      ],
      {
        vehicle: 'bike',
        lean: [
          [0.5, 0],
          [0.68, 0.22],
          [0.9, -0.32],
          [1.18, 0.42],
          [1.5, 0.3],
          [1.8, -0.1]
        ],
        slide: [
          [0.85, 0],
          [1.05, 0.16],
          [1.3, -0.34],
          [1.8, 0]
        ],
        skid: [
          [0.85, 0],
          [1, 0.8],
          [1.5, 1],
          [1.9, 0]
        ]
      }
    );
    const wheels = [
      createWheelEffects(effects, { index: 0, dust: 1.5 }),
      createWheelEffects(effects, { index: 1, vehicle: 'bike', dust: 2.4 })
    ];
    const finish = {
      exposure: 1.05,
      vignette: 0.5,
      bloom: { strength: 0.16, radius: 0.55, threshold: 1.1 }
    };
    let hasFlashed = false;
    let owed = 0;

    // Dust of the street that hangs before the auto, which only the light lets one see.
    function raiseDust(dt) {
      owed += dt * 46;
      for (; owed > 1; owed--) {
        const point = {
          right: (random() - 0.5) * 5,
          front: 2 + random() * 5,
          up: 0.3 + random() * 1.1
        };
        const place = getPoint(actors.getHero(), point, getGround);
        const drift = { x: random() - 0.5, y: 0.25, z: random() - 0.5 };
        smoke.add('dust', place, drift, {
          size: 0.7,
          growth: 1.8,
          life: 1.7,
          opacity: 0.07,
          softness: 0.6
        });
      }
    }

    return {
      finish,
      cast: {
        hero,
        look: { ...OURS.look, bike: 'classic' },
        plate: OURS.plate,
        others: [{ id: 'bike', vehicle: 'bike', ...RIVAL_BIKE, track: bike }],
        keepsTraffic: chooseTraffic(kit, () => false)
      },
      prepare() {
        softenLamp(stage.getRide().model.root);
        hangDust(effects, at(START + 20), { count: 300, reach: 12 });
      },
      lamps: () => [{ ...actors.getHero(), share: hasFlashed ? 2.6 : 0.8 }],
      act(time, dt) {
        wheels[0].update(actors.getHero(), dt);
        wheels[1].update(actors.getRival('bike'), dt);
        raiseDust(dt);
        finish.bloom.strength = lerp(0.16, 0.34, getBeam(time - FLASHES));
        if (time < FLASHES || hasFlashed) return;
        hasFlashed = true;
        stage.getRide().flashUpperBeam();
      },
      rate: slowDown({ from: 0.62, to: 1.25, slow: 0.6, soft: 0.15, back: 0.2 }),
      view(time) {
        const state = actors.getHero();
        // Just ahead of the bike on the road, looking back at it and into the lamps behind it.
        const near = easeBetween(0.9, 1.7, time);
        return {
          from: getPoint(
            state,
            { front: lerp(11.2, 8.4, near), right: lerp(0.95, 0.5, near), up: 0.5 },
            getLevel
          ),
          at: getPoint(
            state,
            {
              front: lerp(5.4, 1.5, near),
              right: lerp(0.3, 0.2, near),
              up: lerp(1.1, 1, near)
            },
            getLevel
          ),
          lens: 40,
          aperture: 4,
          focus: lerp(5, 7, near),
          roll: lerp(0.05, -0.04, near),
          shake: 0.3
        };
      },
      paint(context, time) {
        // Once the bike is out of the way, the lamps look straight into the camera.
        const share = easeBetween(1.15, 1.35, time) * 0.72;
        const drowned = easeBetween(1.35, 1.72, time);
        const lamps = findLamps(stage.camera, actors.getHero());
        paintGlare(context, lamps, lerp(share, 1, drowned), {
          drowned,
          veil: lerp(0.1, 1, drowned)
        });
      }
    };
  }
};
