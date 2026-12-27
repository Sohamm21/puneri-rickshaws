import { describe, expect, it } from 'vitest';
import {
  cleanSound,
  getLoudness,
  isSilent,
  toggleMute
} from '../client/soundSettings.js';

describe('the volume', () => {
  it('comes back at the same level after muting', () => {
    const sound = { level: 0.3, isMuted: false };
    const muted = toggleMute(sound);
    expect(getLoudness(muted)).toBe(0);
    expect(toggleMute(muted)).toEqual(sound);
  });

  it('can be heard again after sliding all the way down', () => {
    const sound = { level: 0, isMuted: false };
    expect(isSilent(sound)).toBe(true);
    expect(getLoudness(toggleMute(sound))).toBeGreaterThan(0);
  });

  it('never gets louder than the sounds were made', () => {
    expect(getLoudness({ level: 1, isMuted: false })).toBe(1);
    expect(cleanSound({ level: 40 }).level).toBe(1);
  });

  it('survives nothing or nonsense being stored', () => {
    for (const saved of [null, 'loud', { level: 'x', isMuted: 1 }]) {
      const sound = cleanSound(saved);
      expect(sound.isMuted).toBe(false);
      expect(sound.level).toBeGreaterThan(0);
    }
  });
});
