import { describe, expect, it } from 'vitest';
import { createRivalColours } from '../client/rivalColours.js';

describe('the colours of the other players', () => {
  it('differ, and stay the same when somebody leaves', () => {
    const addColours = createRivalColours();
    const [first, second] = addColours([{ id: 'a', name: 'Raju' }, { id: 'b' }]);
    expect(first.name).toBe('Raju');
    expect(first.colour).not.toBe(second.colour);
    expect(addColours([{ id: 'b' }])[0].colour).toBe(second.colour);
    const [, newcomer] = addColours([{ id: 'b' }, { id: 'c' }]);
    expect(newcomer.colour).toBe(first.colour);
  });
});
