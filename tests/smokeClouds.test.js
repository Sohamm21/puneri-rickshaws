import { describe, expect, it } from 'vitest';
import { createSmother } from '../client/rickshaw/smother.js';
import { createBlackSmoke } from '../client/world/blackSmoke.js';
import { RICKSHAW, SMOKE } from '../shared/config.js';
import { createRandom } from '../shared/random.js';
import { createSmokeClouds, getCloudPlace, isInCloud } from '../shared/smokeClouds.js';

const { victim: VICTIM } = SMOKE;
const { halfWidth, halfLength } = RICKSHAW;
// Both drive north, which is -z.
const BIKE = { x: 0, y: 0, z: 0, yaw: 0, speed: 10 };
const createAuto = (id, x, z, speed = 8) => ({
  id,
  x,
  z,
  yaw: 0,
  speed,
  halfWidth,
  halfLength
});
const inside = createAuto('a', 0, SMOKE.back + 0.5);

describe('the clouds that slow autos down', () => {
  it('stand behind the bike, whichever way it goes', () => {
    expect(getCloudPlace(BIKE).z).toBeCloseTo(SMOKE.back);
    const { x, z } = getCloudPlace({ x: 5, z: 5, yaw: Math.PI / 2 });
    expect([x, z]).toEqual([5 + SMOKE.back, expect.closeTo(5)]);
  });

  it('catch an auto that touches them, but not one that steers round', () => {
    const cloud = getCloudPlace(BIKE);
    expect(isInCloud(cloud, inside)).toBe(true);
    const aside = SMOKE.radius + halfWidth;
    expect(isInCloud(cloud, createAuto('a', aside - 0.1, cloud.z))).toBe(true);
    expect(isInCloud(cloud, createAuto('a', aside + 0.1, cloud.z))).toBe(false);
    expect(isInCloud(cloud, createAuto('a', 0, cloud.z + 5))).toBe(false);
  });

  it('come a moment after the bang and are gone after a few seconds', () => {
    const clouds = createSmokeClouds();
    clouds.add('b', BIKE, 10);
    expect(clouds.update([inside], 10)).toEqual([]);
    expect(clouds.update([inside], 10.5)).toEqual([{ id: 'a', by: 'b' }]);
    const late = 10 + SMOKE.thickensIn + SMOKE.lasts;
    expect(clouds.update([{ ...inside, id: 'c' }], late)).toEqual([]);
  });

  it('do nothing to an auto that stands still, nor again to the same one too soon', () => {
    const clouds = createSmokeClouds();
    const drive = (now) => {
      clouds.add('b', BIKE, now - 1);
      return clouds.update([inside], now).length;
    };
    clouds.add('b', BIKE, 0);
    expect(clouds.update([{ ...inside, speed: 0 }], 1)).toEqual([]);
    expect(drive(2)).toBe(1);
    expect(drive(2 + VICTIM.time)).toBe(0);
    expect(drive(2 + VICTIM.time + VICTIM.safeTime - 0.1)).toBe(0);
    expect(drive(2 + VICTIM.time + VICTIM.safeTime)).toBe(1);
  });
});

describe('an auto in the smoke', () => {
  it('loses a third of its speed little by little, and gets it back', () => {
    const smother = createSmother();
    expect(smother.getTopSpeed()).toBe(Infinity);
    smother.start(12);
    let before = 12;
    for (let time = 0; time < VICTIM.time - 0.05; time += 0.05) {
      const now = smother.getTopSpeed();
      expect(before - now).toBeLessThan(0.05 * 8);
      expect(now).toBeLessThanOrEqual(before);
      before = now;
      smother.update(0.05);
    }
    expect(before).toBeCloseTo(8);
    smother.update(0.1);
    expect(smother.getTopSpeed()).toBe(Infinity);
  });

  it('still gets along if it was slow, and its glass clears without a jump', () => {
    const smother = createSmother();
    smother.start(2);
    expect(smother.getTopSpeed()).toBe(VICTIM.leastTopSpeed);
    let before = 0;
    let most = 0;
    for (let time = 0; time < VICTIM.time + 1; time += 1 / 60) {
      const soot = smother.getSoot();
      expect(Math.abs(soot - before)).toBeLessThan(0.1);
      before = soot;
      most = Math.max(most, soot);
      smother.update(1 / 60);
    }
    expect(most).toBe(1);
    expect(before).toBe(0);
  });
});

describe('the black smoke as it is drawn', () => {
  const pipeEnd = { x: 0.2, y: 0.4, z: 1 };

  it('fills the cloud of the server for as long as that counts', () => {
    const smoke = createBlackSmoke(createRandom(4));
    smoke.addCloud(BIKE, pipeEnd);
    expect(smoke.puffs[0]).toMatchObject(pipeEnd);
    const middle = getCloudPlace(BIKE);
    for (let time = 0; time < 1; time += 1 / 60) smoke.update(1 / 60);
    for (const { x, y, z, opacity } of smoke.puffs) {
      expect(Math.hypot(x - middle.x, z - middle.z)).toBeLessThan(SMOKE.radius);
      expect(y).toBeGreaterThan(0.3);
      expect(opacity).toBeGreaterThan(0.7);
    }
    for (let time = 0; time < SMOKE.lasts; time += 1 / 60) smoke.update(1 / 60);
    expect(smoke.puffs).toHaveLength(0);
  });

  it('never makes more puffs than can be drawn, and keeps the newest', () => {
    const smoke = createBlackSmoke(createRandom(4));
    for (let i = 0; i < 20; i++) smoke.addCloud({ ...BIKE, z: i * 20 }, pipeEnd);
    smoke.addWisps(BIKE, 1);
    expect(smoke.puffs).toHaveLength(SMOKE.puffs.most);
    expect(smoke.puffs[0].end.z).toBeGreaterThan(200);
  });
});
