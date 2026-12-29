import { describe, expect, it } from 'vitest';
import { createBackfireSamples } from '../client/audio/backfireSound.js';
import { createSilencer } from '../client/bike/silencer.js';
import { createExhaustSmoke } from '../client/rickshaw/exhaustSmoke.js';
import { createStartle } from '../client/world/street/startle.js';
import { BACKFIRE, EXHAUST } from '../shared/config.js';
import { createRandom } from '../shared/random.js';

const { bangs, coolingTime, startle: STARTLE } = BACKFIRE;

describe('the silencer of the bike', () => {
  it('is too hot after a few bangs, and works again once it is cold', () => {
    const silencer = createSilencer();
    let count = 0;
    // As fast as anybody can press.
    for (let time = 0; time < coolingTime * 0.7; time += 0.01) {
      if (silencer.bang()) count++;
      silencer.update(0.01);
    }
    expect(count).toBe(bangs);
    silencer.update(coolingTime);
    expect(silencer.getHeat()).toBe(0);
    expect(silencer.bang()).toBe(true);
  });

  it('is loud at once and has died away at the end', () => {
    const samples = createBackfireSamples(22050, createRandom(1));
    const loudest = (from, to) =>
      samples
        .slice(from, to)
        .reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
    expect(loudest(0, 600)).toBeGreaterThan(0.8);
    expect(loudest(samples.length - 1000)).toBeLessThan(0.05);
  });

  it('blows black smoke out of its own pipe, and never too much', () => {
    const smoke = createExhaustSmoke();
    const state = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
    smoke.burst(state, { x: 5, y: 1, z: 2 });
    expect(smoke.puffs).toHaveLength(BACKFIRE.smoke.puffs);
    expect(smoke.puffs[0]).toMatchObject({ x: 5, y: 1, z: 2 });
    expect(smoke.puffs[0].shade).toBeLessThan(0.5);
    for (let i = 0; i < 20; i++) smoke.burst(state, { x: 5, y: 1, z: 2 });
    expect(smoke.puffs).toHaveLength(EXHAUST.maxPuffs);
  });
});

describe('people who hear a bang', () => {
  it('cover their ears, look at it and take their hands down again', () => {
    const startle = createStartle(() => 0);
    const person = {};
    const usual = [0, 0, 0, 0];
    // They look north, and it bangs in the east, on their right.
    startle.scare(person, { x: 0, z: 0, yaw: 0 }, { x: 5, z: 0 });
    startle.update(STARTLE.up + 0.01);
    const { pose, hand } = startle.getPose(person, usual, 1);
    expect(pose[1]).toBeCloseTo(3);
    expect(pose[2]).toBeCloseTo(3);
    expect(pose[3]).toBeGreaterThan(0.2);
    expect(hand).toBeCloseTo(0);
    startle.update(STARTLE.longest);
    expect(startle.getPose(person, usual, 1)).toBeNull();
  });
});
