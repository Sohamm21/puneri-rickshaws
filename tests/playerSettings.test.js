import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPlayer, savePlayer } from '../client/playerSettings.js';
import { cleanLook } from '../shared/looks.js';

const KEY = 'puneri-rickshaws-player';

describe('the choices of the last visit', () => {
  let stored;

  beforeEach(() => {
    stored = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value)
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('all come back', () => {
    const player = {
      name: 'Raju',
      plate: 'BHAU 7',
      horn: 'chicken',
      vehicle: 'bike',
      look: {
        auto: 'night',
        bike: 'college',
        text: 'आई चा आशीर्वाद',
        textStyle: 'arch',
        bottomText: 'Fukat salla nako'
      }
    };
    savePlayer(player);
    expect(loadPlayer()).toEqual(player);
  });

  it('of somebody from before there were looks are kept, with the usual look', () => {
    stored.set(KEY, JSON.stringify({ name: 'Raju', plate: 'BHAU 7', horn: 'chicken' }));
    expect(loadPlayer()).toMatchObject({
      name: 'Raju',
      plate: 'BHAU 7',
      horn: 'chicken',
      look: cleanLook()
    });
  });

  it('survive nonsense, and a browser that stores nothing', () => {
    stored.set(KEY, JSON.stringify({ look: { auto: 'tank', text: 5 } }));
    expect(loadPlayer().look).toEqual(cleanLook());
    stored.set(KEY, 'broken');
    expect(loadPlayer().look).toEqual(cleanLook());
    vi.stubGlobal('localStorage', undefined);
    expect(() => savePlayer(loadPlayer())).not.toThrow();
  });
});
