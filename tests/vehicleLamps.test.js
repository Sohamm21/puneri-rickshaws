import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createCar } from '../client/world/street/carModel.js';
import { createScooter } from '../client/world/street/scooterModel.js';
import { createMotorbike } from '../client/world/street/motorbikeModel.js';
import { TEMPO_LOOKS } from '../client/world/traffic/tempoLooks.js';
import { createTempo } from '../client/world/traffic/tempoModel.js';
import { TRAFFIC } from '../shared/config.js';

// Node has no canvas, so drawing calls on textures are ignored.
function createFakeCanvas() {
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get: () => () => gradient, set: () => true });
  return { getContext: () => context };
}

describe('vehicle lamps', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: createFakeCanvas }));
  afterAll(() => vi.unstubAllGlobals());

  it.each([
    ['scooter', () => createScooter({ colour: 0, steering: 0 })],
    ['delivery', () => createMotorbike({ colour: 0, steering: 0 })],
    ['car', () => createCar({ shape: 'hatchback', colour: 0, steering: 0 })],
    ['car', () => createCar({ shape: 'suv', colour: 0, steering: 0 })],
    ['car', () => createCar({ shape: 'sedan', colour: 0, steering: 0 })],
    ['car', () => createCar({ shape: 'sharpHatchback', colour: 0, steering: 0 })],
    ['car', () => createCar({ shape: 'tallHatchback', colour: 0, steering: 0 })],
    [
      'car',
      () => createCar({ shape: 'compactSedan', isTaxi: true, colour: 0, steering: 0 })
    ],
    ['tempo', () => createTempo(TEMPO_LOOKS[0], 'middle')]
  ])('blink at all four corners of a %s', (kind, create) => {
    const { halfWidth, halfLength } = TRAFFIC.kinds[kind];
    const lamps = create().userData.indicators;
    const corners = lamps.map(([x, , z]) => `${Math.sign(x)},${Math.sign(z)}`);
    expect(new Set(corners).size).toBe(4);
    expect(lamps).toHaveLength(4);
    for (const [x, y, z] of lamps) {
      expect(Math.abs(x)).toBeLessThan(halfWidth);
      expect(y).toBeGreaterThan(0.3);
      expect(Math.abs(z)).toBeGreaterThan(halfLength * 0.5);
      expect(Math.abs(z)).toBeLessThan(halfLength + 0.1);
    }
  });

  it.each([
    ['scooter', () => createScooter({ colour: 0, steering: 0 })],
    ['delivery', () => createMotorbike({ colour: 0, steering: 0 })],
    ['car', () => createCar({ shape: 'hatchback', colour: 0, steering: 0 })],
    [
      'taxi',
      () => createCar({ shape: 'compactSedan', isTaxi: true, colour: 0, steering: 0 })
    ],
    ['tempo', () => createTempo(TEMPO_LOOKS[0], 'middle')]
  ])('are white ahead and red behind on a %s, two at most', (kind, create) => {
    const { front, rear } = create().userData.lights;
    for (const [lamps, end] of [
      [front, -1],
      [rear, 1]
    ]) {
      expect(lamps.length).toBeGreaterThan(0);
      expect(lamps.length).toBeLessThanOrEqual(2);
      for (const [, , z] of lamps) expect(Math.sign(z)).toBe(end);
      if (!TRAFFIC.kinds[kind]?.isTwoWheeler)
        expect(lamps[0][0]).toBeCloseTo(-lamps[1][0]);
    }
  });
});
