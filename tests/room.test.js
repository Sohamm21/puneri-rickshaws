import { describe, expect, it } from 'vitest';
import { ROOM } from '../shared/config.js';
import { cleanHorn, DEFAULT_HORN } from '../shared/horns.js';
import { canStart, cleanCode, cleanName, createCode, PHASES } from '../shared/room.js';

describe('names and codes', () => {
  it('tidies names but keeps Marathi ones whole', () => {
    expect(cleanName('  Raju \n  Bhai ')).toBe('Raju Bhai');
    expect(cleanName('राजू दादा')).toBe('राजू दादा');
    expect(cleanName('x'.repeat(50))).toHaveLength(ROOM.maxNameLength);
    expect(cleanName(' \u200b ')).toBe('');
    expect(cleanName(undefined)).toBe('');
  });

  it('reads codes however they are typed', () => {
    expect(cleanCode(' kd-hp ')).toBe('KDHP');
    expect(cleanCode('KDHPXX')).toBe('KDHP');
    expect(cleanCode('12')).toBe('');
  });

  it('makes codes that survive being typed back in', () => {
    for (let i = 0; i < 200; i++) {
      const code = createCode();
      expect(code).toHaveLength(ROOM.codeLength);
      expect(cleanCode(code)).toBe(code);
    }
  });

  it('replaces unknown horns', () => {
    expect(cleanHorn('truck')).toBe('truck');
    expect(cleanHorn('nuclear')).toBe(DEFAULT_HORN);
  });
});

describe('starting a match', () => {
  const lobby = { hostId: 'a', phase: PHASES.lobby, playerCount: 2 };

  it('is up to the host, with at least two players, and only once', () => {
    expect(canStart(lobby, 'a')).toBe(true);
    expect(canStart(lobby, 'b')).toBe(false);
    expect(canStart({ ...lobby, playerCount: 1 }, 'a')).toBe(false);
    expect(canStart({ ...lobby, phase: PHASES.driving }, 'a')).toBe(false);
  });
});
