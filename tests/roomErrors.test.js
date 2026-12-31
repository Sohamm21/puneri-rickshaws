import { describe, expect, it } from 'vitest';
import { describeLostRoom } from '../client/network/roomErrors.js';

describe('the message after a lost connection', () => {
  it('says in a match that the room has closed', () => {
    expect(describeLostRoom({ code: 'ABCD', isDriving: true })).toBe(
      'Room ABCD has closed because of a network problem. Create a new room.'
    );
  });

  it('sends everybody else back into the room', () => {
    expect(describeLostRoom({ code: 'ABCD', isDriving: false })).toMatch(
      /Press Join room/
    );
  });
});
