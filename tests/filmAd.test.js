import { expect, test } from 'vitest';
import { planAd } from '../tools/film/adPlan.js';

test('the cuts of the advertisement follow each other without a gap', () => {
  const plan = planAd();
  expect(plan[0].start).toBe(0);
  for (let i = 1; i < plan.length; i++)
    expect(plan[i].start).toBeCloseTo(plan[i - 1].end, 9);
  expect(plan.at(-1).end).toBeGreaterThan(20);
  expect(plan.at(-1).end).toBeLessThanOrEqual(25);
});

test('every hit and every caption falls into its own cut', () => {
  for (const { start, end, hits, phrases } of planAd()) {
    for (const { at } of hits) {
      expect(at).toBeGreaterThanOrEqual(start);
      expect(at).toBeLessThan(end);
    }
    for (const { lines, until = end - start } of phrases)
      for (const { at } of lines) expect(at).toBeLessThan(until - 0.4);
  }
});
