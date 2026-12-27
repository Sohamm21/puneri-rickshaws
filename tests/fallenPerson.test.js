import { describe, expect, it } from 'vitest';
import {
  getAirHeight,
  getLooseness,
  getVisibility,
  startFall,
  updateFall
} from '../client/world/street/fallenPerson.js';
import { PEOPLE } from '../shared/config.js';
import { angleDifference } from '../shared/math.js';

const FRAME = 1 / 60;
const { lyingTime, fadeTime } = PEOPLE.accident;

function run(fall, seconds) {
  let travelled = 0;
  let highest = 0;
  for (let time = 0; time < seconds; time += FRAME) {
    const { x, z } = updateFall(fall, FRAME);
    travelled += Math.hypot(x, z);
    highest = Math.max(highest, fall.height);
  }
  return { travelled, highest };
}

describe('a person being thrown by a rickshaw', () => {
  const start = (speed, pose = 0.8) =>
    startFall({ velocity: { x: 0, z: -speed }, yaw: Math.PI / 2, pose });

  it('leaves the ground, then ends up flat and still on the road', () => {
    const fall = start(8);
    const { highest } = run(fall, 4);
    expect(highest).toBeGreaterThan(0.92);
    expect(fall.lean).toBeCloseTo(Math.PI / 2);
    expect(fall.height).toBeLessThan(0.2);
    expect(fall.speed).toBe(0);
  });

  it('is heavy: soon after landing nothing moves any more', () => {
    for (const speed of [1.4, 3, 6.3]) {
      const fall = start(speed);
      run(fall, 1.2);
      expect(run(fall, 1).travelled).toBe(0);
      expect(Math.abs(angleDifference(fall.yaw, fall.finalYaw))).toBeLessThan(0.01);
      expect(Math.abs(getLooseness(fall).flail)).toBeLessThan(0.01);
    }
  });

  it('never glides through the air lying flat, like a sheet of paper', () => {
    for (const speed of [1.4, 3, 6.3]) {
      const fall = start(speed);
      for (let time = 0; time < 2; time += FRAME) {
        updateFall(fall, FRAME);
        if (fall.lean > 1.3) expect(getAirHeight(fall)).toBeLessThan(0.12);
      }
    }
  });

  it('slides further the harder they are hit', () => {
    expect(run(start(9), 4).travelled).toBeGreaterThan(run(start(3), 4).travelled + 1);
  });

  it('rolls onto their front or back, never staying on their side', () => {
    const faceDown = start(6, 0.8);
    const onBack = start(6, 0.2);
    run(faceDown, 4);
    run(onBack, 4);
    expect(angleDifference(faceDown.yaw, 0)).toBeCloseTo(0, 2);
    expect(Math.abs(angleDifference(onBack.yaw, 0))).toBeCloseTo(Math.PI, 2);
  });

  it('fades away only after lying still for a while', () => {
    const fall = start(6);
    run(fall, lyingTime - 0.5);
    expect(getVisibility(fall)).toBe(1);
    run(fall, fadeTime + 4);
    expect(getVisibility(fall)).toBe(0);
  });
});
