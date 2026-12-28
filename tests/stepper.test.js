import { expect, it } from 'vitest';
import { stepRound } from '../client/ui/stepper.js';

it('goes round and round through the choices', () => {
  expect(stepRound(0, 1, 3)).toBe(1);
  expect(stepRound(2, 1, 3)).toBe(0);
  expect(stepRound(0, -1, 3)).toBe(2);
});
