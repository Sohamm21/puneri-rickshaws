import * as THREE from 'three';
import { easeBetween } from '../../../../shared/math.js';
import { getDirections } from '../../../../shared/traffic/impact.js';
import { createWheelEffects, getPoint, hangDust } from '../effects/driving.js';
import { createTrack } from '../track.js';
import { RIVAL_BIKE } from './cast.js';
import { createSpray, spit } from './spit.js';
import { chooseTraffic, createWay, slowDown } from './tools.js';

const PACE = 12;
const START = 372;
// In seconds of the street, which goes at half speed while the gutka flies.
const SPITS = 1.315;
const LANDS = 1.585;
// For how long it comes, still a little after the cut, and in how many drops.
const POUR = 0.2;
const DROPS = 3600;
// How the game turns the head of a driver who leans all the way out, in client/rickshaw/driver.js.
const LEANT = { turn: -1.25, roll: -1.05 };
// How far out he leans, where 1 is what the game does, and where he looks as he spits instead of at the road: ahead to the
// biker beside him, with the head bent to that side, from his own seat.
const OUT = 1.18;
const LOOKS = { x: 0.6, y: 0.24, z: -0.76 };
const HEAD_UP = { x: 0.78, y: 0.62, z: 0 };
// How far his head jerks forward as he spits, in metres, and how far his chin goes down just before, in radians.
const JERK = 0.035;
const DIP = 0.3;
// The visor of the biker, from the middle of his bike.
const VISOR = { front: -0.12, right: -0.08, up: 1.56 };

// Shot 7: the auto draws level with a bike, the driver leans out and spits, and the gutka crosses to the visor of the biker
// in slow motion. visor.js goes on where it lands.
export const spitLong = {
  timeOfDay: 'golden',
  daylight: spit.daylight,
  // More while it flies, so that every drop is one soft line.
  looks: (time) => (time > 1.25 ? 144 : 48),
  // Short, so that the drops do not become long lines.
  shutter: 0.3,
  finish: spit.finish,
  direct(kit) {
    const { onRoad, effects, actors, stage, over, getLevel } = kit;
    const { random } = effects;
    // Points as [time, how far ahead of the pace, offset].
    const createLane = (points, more) =>
      createTrack({
        ...more,
        points: onRoad(
          points.map(([t, ahead, offset]) => ({
            t,
            along: START + ahead + PACE * t,
            offset
          }))
        )
      });
    const hero = createLane([
      [-1, -9.5, -1.8],
      [0, -4.1, -1.5],
      [0.5, -1.9, -1.2],
      [1, -0.25, -1],
      [1.3, 0.25, -0.98],
      [1.7, 0.5, -0.98],
      [2.2, 0.6, -1.3],
      [3, 0.4, -1.6]
    ]);
    const bike = createLane(
      [
        [-1, 0.75, 0.75],
        [0, 0.75, 0.64],
        [0.8, 0.75, 0.55],
        [1.7, 0.75, 0.55],
        [2.1, 0.75, 0.8],
        [3, 0.75, 0.7]
      ],
      { vehicle: 'bike' }
    );
    const wheels = createWheelEffects(effects, { index: 0, dust: 1.4 });
    const spray = createSpray(random, { most: DROPS, colour: 0x4a2a11 });
    stage.scene.add(spray.mesh);
    const scatter = (reach) => (random() + random() + random() - 1.5) * reach;

    const lean = (time) =>
      OUT * easeBetween(0.92, SPITS - 0.03, time) * (1 - easeBetween(1.65, 2.05, time));

    const inGame = new THREE.Euler();
    const [turn, wanted] = [new THREE.Matrix4(), new THREE.Quaternion()];
    const [ahead, top, middle] = [1, 2, 3].map(() => new THREE.Vector3());
    let driver = null;

    // The parts of the driver's model that carry his head and his mouth.
    function findDriver() {
      stage.getRide().model.root.traverse((body) => {
        if (!body.isSkinnedMesh || body.skeleton.bones.length !== 9) return;
        const face = body.children.find(
          (part) => !part.isBone && part.children.length === 2
        );
        if (face) driver = { neck: body.skeleton.bones[2], face };
      });
    }

    // Lifts his face from the road, where the game lets him look, to the biker, chin up.
    function lookAtBiker(time) {
      if (!driver) findDriver();
      const { neck, face } = driver;
      const out = lean(time);
      inGame.set(0, LEANT.turn * out, LEANT.roll * out, 'ZYX');
      neck.quaternion.setFromEuler(inGame);
      const share =
        easeBetween(1.12, SPITS - 0.05, time) * (1 - easeBetween(1.65, 1.95, time));
      if (share === 0) return;
      // First back and down, then forward with the spit.
      const [back, forth] = [SPITS - 0.05, SPITS + 0.03];
      const dip =
        easeBetween(back - 0.11, back, time) * (1 - easeBetween(back, forth, time));
      const jerk =
        easeBetween(back, forth, time) * (1 - easeBetween(forth, forth + 0.25, time));
      ahead.copy(LOOKS);
      ahead.y -= DIP * dip;
      ahead.normalize();
      turn.lookAt(middle, ahead, top.copy(HEAD_UP));
      wanted.setFromRotationMatrix(turn);
      neck.quaternion.slerp(wanted, share);
      face.position.copy(neck.position).addScaledVector(ahead, JERK * (jerk - 0.5 * dip));
      face.quaternion.copy(neck.quaternion);
    }

    // The velocity with which a drop that leaves the mouth at a time gets to the visor.
    function aim(mouth, time) {
      const flight = LANDS - SPITS;
      const visor = getPoint(bike(time + flight), VISOR, getLevel);
      return {
        x: (visor.x - mouth.x) / flight,
        y: (visor.y - mouth.y) / flight + (9.81 * flight) / 2,
        z: (visor.z - mouth.z) / flight
      };
    }

    // He spits it out in one go: close together at the mouth, and opening into fine drops and mist on the way.
    function pour(time, dt) {
      const since = time - SPITS;
      if (since > 0 && since < POUR) {
        const mouth = stage.getRide().model.getMouth();
        const way = aim(mouth, time);
        const due = Math.ceil(DROPS * (1 - (1 - since / POUR) ** 2));
        while (spray.count() < due) {
          // The core stays together, and the finest fly apart.
          const fine = random();
          const reach = 0.32 + 1.3 * fine ** 2;
          const velocity = {
            x: way.x + scatter(reach),
            y: way.y + scatter(reach),
            z: way.z + scatter(reach)
          };
          const size = 0.0008 + 0.0038 * (1 - fine) * random() ** 4;
          spray.add(mouth, velocity, size);
        }
      }
      const biker = actors.getRival('bike');
      const { forward, right } = getDirections(biker.yaw);
      spray.update(dt, { x: forward.x * PACE, z: forward.z * PACE }, ({ x, y, z }) => {
        const beside = (x - biker.x) * right.x + (z - biker.z) * right.z;
        return beside > (y > 1.4 ? -0.13 : -0.21) || y < 0.12;
      });
    }

    // How far ahead of the pace the camera and what it looks at are, their offset and height, by the seconds of the film: from
    // behind along the auto, and with the gutka to the helmet.
    const readCamera = createWay([
      [-0.2, -5.6, 0.05, 1.2],
      [0.45, -3.8, -0.02, 1.32],
      [1, -2.2, -0.08, 1.45],
      [1.45, -1.3, -0.05, 1.52],
      [1.85, -0.98, -0.02, 1.54],
      [2.2, -0.85, 0, 1.55]
    ]);
    const readAim = createWay([
      [-0.2, 0.3, -0.05, 1.2],
      [0.45, 0.5, -0.03, 1.3],
      [1, 0.7, 0.05, 1.42],
      [1.45, 0.75, 0.2, 1.48],
      [1.85, 0.78, 0.33, 1.52],
      [2.2, 0.78, 0.36, 1.53]
    ]);
    const place = (time, [ahead, offset, up]) =>
      over(START + PACE * time + ahead, offset, up);

    return {
      cast: {
        hero,
        lean,
        others: [{ id: 'bike', vehicle: 'bike', ...RIVAL_BIKE, track: bike }],
        keepsTraffic: chooseTraffic(kit, ({ along }) => along > 425)
      },
      rate: slowDown({ from: 1.2, to: 1.68, slow: 0.5, soft: 0.12, back: 0.15 }),
      prepare: () => hangDust(effects, over(START + 10), { count: 300, reach: 12 }),
      act(time, dt) {
        wheels.update(actors.getHero(), dt);
        lookAtBiker(time);
        pour(time, dt);
      },
      view: (time, filmTime) => ({
        from: place(time, readCamera(filmTime)),
        at: place(time, readAim(filmTime)),
        lens: 30,
        aperture: 2.8
      })
    };
  }
};
