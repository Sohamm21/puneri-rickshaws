import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createDriver } from '../client/rickshaw/driver.js';
import { createPersonModel, PERSON_KINDS } from '../client/world/street/personModel.js';
import { createLap } from '../client/world/street/kurti.js';
import { getArmShares, poseArm } from '../client/world/street/personPose.js';
import { getRowAt, getSkinPoint } from '../client/world/street/faceShape.js';
import { createRiders } from '../client/world/traffic/riderModel.js';
import {
  BIKE_TAXIS,
  DELIVERIES,
  SCOOTERS
} from '../client/world/traffic/twoWheelerLooks.js';
import { getHoodPoint, getVeilPoint } from '../client/world/traffic/scarf.js';

// Whether every position and normal of a shape is a real number.
function isSound({ attributes: { position, normal } }) {
  return [...position.array, ...normal.array].every(Number.isFinite);
}

describe('person models', () => {
  it('stand on the ground at the height of an adult', () => {
    for (const kind of PERSON_KINDS) {
      const { geometry } = createPersonModel(kind, { isDetailed: true });
      expect(isSound(geometry)).toBe(true);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      expect(min.y).toBeCloseTo(0, 1);
      expect(max.y).toBeGreaterThan(1.7);
      expect(max.y).toBeLessThan(1.8);
    }
  });

  it('stay cheap for people far away', () => {
    for (const kind of PERSON_KINDS) {
      const { geometry } = createPersonModel(kind, { isDetailed: false });
      expect(geometry.index.count / 3).toBeLessThan(1000);
    }
  });
});

describe('people who sit', () => {
  it('are sound shapes on every two-wheeler', () => {
    for (const { model, riders } of [...SCOOTERS, ...DELIVERIES, ...BIKE_TAXIS]) {
      expect(isSound(createRiders(riders, true, model).geometry)).toBe(true);
      expect(isSound(createRiders(riders, false, model).geometry)).toBe(true);
    }
  });

  it('share every point of an arm out between its bones', () => {
    for (let y = 0.6; y < 1.5; y += 0.01) {
      const shares = Object.values(getArmShares(y));
      expect(Math.min(...shares)).toBeGreaterThanOrEqual(0);
      expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
    }
  });

  it('bend their elbows instead of stretching an arm that can reach', () => {
    const shoulder = new THREE.Vector3(0.18, 1.2, -0.2);
    const hand = new THREE.Vector3(0.25, 1, -0.6);
    const { upper, forearm } = poseArm(1, shoulder, hand, new THREE.Vector3(0.4, 0.9, 0));
    expect(upper.stretch).toBeCloseTo(1);
    expect(forearm.stretch).toBeCloseTo(1);
  });
});

describe('the driver', () => {
  // Where a bone or his mouth is, next to the rickshaw.
  function getPlace(driver, object) {
    driver.root.updateMatrixWorld(true);
    return object.getWorldPosition(new THREE.Vector3());
  }

  it('puts his head out of the right side to spit, and comes back', () => {
    const driver = createDriver();
    const before = getPlace(driver, driver.mouth);
    expect(before.x).toBeCloseTo(0);
    driver.setLean(1);
    expect(getPlace(driver, driver.mouth).x).toBeGreaterThan(0.62);
    driver.setLean(0);
    expect(getPlace(driver, driver.mouth).distanceTo(before)).toBeCloseTo(0);
  });

  it('keeps his right hand on the throttle while he leans', () => {
    const driver = createDriver();
    const hand = driver.root.children[0].skeleton.bones.at(-1);
    const before = getPlace(driver, hand);
    driver.setLean(1);
    expect(getPlace(driver, hand).distanceTo(before)).toBeCloseTo(0);
  });
});

describe('women with a scarf on a scooter', () => {
  const women = SCOOTERS.flatMap(({ riders }) => riders).filter(({ scarf }) => scarf);
  const ANGLES = Array.from({ length: 72 }, (_, i) => ((i - 36) * Math.PI) / 36);
  const getReach = ([x, , z]) => Math.hypot(x, z - 0.008);

  it('differ in what is printed on it', () => {
    expect(new Set(women.map(({ scarf }) => scarf.print)).size).toBe(women.length);
  });

  it('have no skin or hair coming through it', () => {
    for (const angle of ANGLES) {
      for (let share = 0; share <= 1; share += 0.1) {
        for (const getPoint of [getVeilPoint, getHoodPoint]) {
          const point = getPoint(angle, share);
          if (point[1] > 1.73) continue;
          const skin = getSkinPoint(angle, getRowAt(angle, point[1]));
          expect(getReach(point)).toBeGreaterThan(getReach(skin) + 0.002);
        }
      }
    }
  });

  it('see through a slit that closes at the temples', () => {
    const getOpening = (angle) => getHoodPoint(angle, 0)[1] - getVeilPoint(angle, 1)[1];
    expect(getOpening(0)).toBeGreaterThan(0.035);
    for (const angle of ANGLES) {
      if (Math.abs(angle) > 1.3) expect(getOpening(angle)).toBeLessThan(0);
    }
  });

  it('stay as cheap as the other riders, near and far', () => {
    const count = (look, isNear) => createRiders([look], isNear).geometry.index.count / 3;
    for (const look of women) {
      expect(count(look, true)).toBeLessThanOrEqual(4050);
      expect(count(look, false)).toBeLessThanOrEqual(900);
    }
  });
});

describe('a kurti on a seat', () => {
  const hip = new THREE.Vector3(0.085, 0.86, 0.19);
  const knee = new THREE.Vector3(0.086, 0.81, -0.21);
  const toSeat = (point) => point.clone().add(new THREE.Vector3(0, hip.y - 0.92, hip.z));
  const place = createLap({ thighs: { hip, knee }, toSeat, seatHeight: 0.81 });
  const lay = (...standing) => {
    const point = new THREE.Vector3(...standing);
    expect(place(point)).toBe(true);
    return point;
  };

  it('covers the thighs down to just above the knees', () => {
    const hem = lay(0, 0.68, -0.158);
    expect(hem.y).toBeGreaterThan(knee.y + 0.06);
    expect(hem.z).toBeGreaterThan(knee.z);
    expect(hem.z).toBeLessThan(knee.z + 0.12);
  });

  it('hangs down a little at the outside of the legs', () => {
    const edge = lay(0.2, 0.68, -0.01);
    expect(edge.x).toBeGreaterThan(knee.x + 0.06);
    expect(edge.y).toBeLessThan(knee.y);
    expect(edge.y).toBeGreaterThan(knee.y - 0.1);
  });

  it('lies on the seat behind her', () => {
    const hem = lay(0, 0.68, 0.162);
    expect(hem.y).toBeCloseTo(0.822);
    expect(hem.z).toBeGreaterThan(hip.z + 0.2);
  });
});
