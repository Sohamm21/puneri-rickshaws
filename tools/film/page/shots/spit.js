import * as THREE from 'three';
import { easeBetween } from '../../../../shared/math.js';
import { getDirections } from '../../../../shared/traffic/impact.js';
import { createWheelEffects, hangDust } from '../effects/driving.js';
import { createTrack } from '../track.js';
import { RIVAL_BIKE } from './cast.js';
import { chooseTraffic, pointAtSun, slowDown } from './tools.js';

const PACE = 12;
const START = 372;
// In seconds of the street, which goes slower while it flies.
const SPITS = 0.04;
const LANDS = 0.2;

// How many drops there are, and for how many seconds they come.
const DROPS = 420;
const POUR = 0.11;

// Up to `most` drops of gutka in the air, drawn out along their way as seen from the vehicles. `add` lets one go from a `place` with a
// `velocity`, both { x, y, z }. `update` takes the velocity of the vehicles, and drops for which `isGone` says so vanish.
export function createSpray(random, { most = DROPS, colour = 0x7a4518 } = {}) {
  const material = new THREE.MeshStandardMaterial({
    color: colour,
    emissive: 0x6a3a14,
    emissiveIntensity: 0.12,
    roughness: 0.5
  });
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), material, most);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const drops = [];
  const shown = new THREE.Object3D();
  const ahead = new THREE.Vector3();
  const alongZ = new THREE.Vector3(0, 0, 1);

  function add(place, velocity, size) {
    // Somewhere on its way since the last step, or drops would stand in rows.
    const since = random() * 0.004;
    const at = { x: place.x, y: place.y, z: place.z };
    for (const axis of ['x', 'y', 'z']) at[axis] += velocity[axis] * since;
    drops.push({ at, velocity, size, isGone: false });
  }

  function update(dt, along, isGone) {
    drops.forEach((drop, i) => {
      const { at, velocity, size } = drop;
      velocity.y -= 9.81 * dt;
      for (const axis of ['x', 'y', 'z']) at[axis] += velocity[axis] * dt;
      drop.isGone ||= isGone(at);
      ahead.set(velocity.x - along.x, velocity.y, velocity.z - along.z).normalize();
      shown.position.set(at.x, at.y, at.z);
      shown.quaternion.setFromUnitVectors(alongZ, ahead);
      if (drop.isGone) shown.scale.setScalar(0);
      else shown.scale.set(size, size, size * (size > 0.01 ? 1.7 : 2));
      shown.updateMatrix();
      mesh.setMatrixAt(i, shown.matrix);
    });
    mesh.count = drops.length;
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh, add, update, count: () => drops.length };
}

// Shot 7: the driver leans out and spits gutka at the biker beside him.
export const spit = {
  timeOfDay: 'golden',
  daylight: {
    sky: { sun: pointAtSun(9, 28) },
    clouds: [255, 215, 170],
    light: { from: pointAtSun(22, 30), strength: 6.5, colour: [1, 0.66, 0.38] }
  },
  looks: 40,
  finish: { exposure: 1.2, saturation: 1.08, tint: [1.08, 1, 0.88] },
  direct(kit) {
    const { onRoad, effects, actors, stage, over } = kit;
    const { random } = effects;
    const createLane = (offsets, ahead, vehicle = 'auto', lean = null) =>
      createTrack({
        vehicle,
        lean,
        points: onRoad(
          offsets.map(([t, offset]) => ({ t, along: START + ahead + PACE * t, offset }))
        )
      });
    const hero = createLane(
      [
        [-1.5, -1.9],
        [0, -1.2],
        [0.4, -0.98],
        [0.9, -1.05],
        [1.4, -1.5],
        [2.4, -1.6]
      ],
      0.4
    );
    const bike = createLane(
      [
        [-1.5, 1],
        [0, 0.6],
        [LANDS, 0.52],
        [LANDS + 0.3, 0.85],
        [LANDS + 0.7, 0.6],
        [1.7, 0.9],
        [2.4, 0.8]
      ],
      0.75,
      'bike',
      [
        [LANDS, 0],
        [LANDS + 0.2, 0.13],
        [LANDS + 0.45, -0.1],
        [LANDS + 0.7, 0]
      ]
    );
    const wheels = createWheelEffects(effects, { index: 0, dust: 1.4 });
    const spray = createSpray(random);
    stage.scene.add(spray.mesh);

    // He spits it out in one go, and a little dribbles after.
    function pour(time, dt) {
      const since = time - SPITS;
      const { forward, right } = getDirections(actors.getHero().yaw);
      if (since > 0 && since < POUR) {
        const mouth = stage.getRide().model.getMouth();
        const due = Math.ceil(DROPS * (1 - (1 - since / POUR) ** 2.5));
        while (spray.count() < due) {
          const isBig = spray.count() < 7;
          const aside = (reach) => (random() + random() - 1) * reach * (isBig ? 0.12 : 1);
          const across = (isBig ? 4.9 : 4.6 - 1.7 * (since / POUR)) + aside(1.1);
          const onwards = PACE + 1.7 + aside(1.3);
          const velocity = {
            x: right.x * across + forward.x * onwards,
            y: 1.9 + aside(1.5),
            z: right.z * across + forward.z * onwards
          };
          const size = isBig ? 0.011 + 0.007 * random() : 0.0025 + 0.0075 * random() ** 3;
          spray.add(mouth, velocity, size);
        }
      }
      const biker = actors.getRival('bike');
      spray.update(dt, { x: forward.x * PACE, z: forward.z * PACE }, ({ x, y, z }) => {
        const beside = (x - biker.x) * right.x + (z - biker.z) * right.z;
        return beside > (y > 1.5 ? -0.13 : -0.21) || y < 0.12;
      });
    }

    // From behind, between the two, so that the gutka crosses the bright end of the street.
    function watch(time) {
      const along = START + PACE * time;
      return {
        from: over(along - 2.7 + 0.5 * time, 0.12, 1.5),
        at: over(along + 0.6, 0.1, 1.5),
        lens: 32,
        aperture: 3.2
      };
    }

    return {
      cast: {
        hero,
        lean: (time) =>
          easeBetween(-0.4, SPITS - 0.02, time) * (1 - easeBetween(0.35, 0.75, time)),
        others: [{ id: 'bike', vehicle: 'bike', ...RIVAL_BIKE, track: bike }],
        keepsTraffic: chooseTraffic(kit, ({ along }) => along > 425)
      },
      rate: slowDown({ from: -0.12, to: 0.44, slow: 0.45, soft: 0.1, back: 0.15 }),
      prepare: () => hangDust(effects, over(START + 8), { count: 300, reach: 12 }),
      act(time, dt) {
        wheels.update(actors.getHero(), dt);
        pour(time, dt);
      },
      view: watch
    };
  }
};
