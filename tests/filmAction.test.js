import { expect, test } from 'vitest';
import { EXPLOSION, planAction } from '../tools/film/actionPlan.js';

test('the cuts of the action reel follow each other without a gap', () => {
  const plan = planAction();
  expect(plan[0].start).toBe(0);
  for (let i = 1; i < plan.length; i++)
    expect(plan[i].start).toBeCloseTo(plan[i - 1].end, 9);
  expect(plan.at(-1).end).toBeCloseTo(25.26, 2);
});

test('the explosion of each new shot is seen', () => {
  const shots = planAction().filter(({ film }) => film !== 'reel');
  expect(shots).toHaveLength(2);
  for (const { hits } of shots) expect(hits[0].force).toBeGreaterThan(EXPLOSION);
});
