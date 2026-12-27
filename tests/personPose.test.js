import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createDriver } from '../client/rickshaw/driver.js';
import { createPersonModel, PERSON_KINDS } from '../client/world/street/personModel.js';
import { getArmShares, poseArm } from '../client/world/street/personPose.js';
import { createRiders } from '../client/world/traffic/riderModel.js';
import { SCOOTERS } from '../client/world/traffic/scooterLooks.js';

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
  it('are sound shapes on every scooter', () => {
    for (const { riders } of SCOOTERS) {
      const shapes = createRiders(riders, true).flatMap((rider) => Object.values(rider));
      expect(shapes.flat().every(isSound)).toBe(true);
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
