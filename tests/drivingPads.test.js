import { describe, expect, it } from 'vitest';
import {
  addControls,
  findNearestPad,
  getPadControls
} from '../client/input/drivingPads.js';

describe('the buttons for driving with the thumbs', () => {
  it('do nothing while no thumb is on them', () => {
    expect(getPadControls([])).toEqual({ throttle: 0, brake: 0, steer: 0 });
  });

  it('drive and steer as the keys do, with 1 for left', () => {
    expect(getPadControls(['forward', 'left'])).toEqual({
      throttle: 1,
      brake: 0,
      steer: 1
    });
    expect(getPadControls(['right', 'back'])).toEqual({
      throttle: -1,
      brake: 0,
      steer: -1
    });
  });

  it('slide when braking in a turn at speed, and only then', () => {
    expect(getPadControls(['back', 'right'], true).brake).toBe(1);
    expect(getPadControls(['back', 'right'], false).brake).toBe(0);
    expect(getPadControls(['back'], true).brake).toBe(0);
    expect(getPadControls(['forward', 'right'], true).brake).toBe(0);
  });

  it('go straight with left and right at once', () => {
    expect(getPadControls(['left', 'right']).steer).toBe(0);
  });

  it('give a finger between two of them the nearest one', () => {
    const middles = [
      { x: 50, y: 300 },
      { x: 130, y: 300 }
    ];
    expect(findNearestPad({ x: 85, y: 340 }, middles)).toBe(0);
    expect(findNearestPad({ x: 95, y: 280 }, middles)).toBe(1);
  });

  it('count together with the keys, and never more than full', () => {
    const keys = { throttle: 1, brake: 0, steer: 1 };
    expect(addControls(keys, getPadControls(['back', 'left'], true))).toEqual({
      throttle: 0,
      brake: 1,
      steer: 1
    });
  });
});
