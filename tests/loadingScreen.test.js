import { describe, expect, it } from 'vitest';
import { pickLoadingLine } from '../client/ui/loadingLines.js';
import { describeLoading } from '../client/ui/loadingScreen.js';

describe('loading screen', () => {
  const room = {
    myId: 'a',
    players: [
      { id: 'a', name: 'Raju', isReady: false },
      { id: 'b', name: 'Asha', isReady: false },
      { id: 'c', name: 'Mina', isReady: true }
    ]
  };

  it('says what everybody waits for', () => {
    expect(describeLoading(0.4, room)).toMatch(/street/);
    expect(describeLoading(1, room)).toBe('Waiting for Asha…');
    expect(describeLoading(1, null)).toMatch(/Almost/);
  });

  it('always has something to say', () => {
    for (const share of [0, 0.5, 0.999])
      expect(pickLoadingLine(() => share)).toBeTruthy();
  });
});
