import { describe, expect, it } from 'vitest';
import { ROOM } from '../shared/config.js';
import { cleanHorn, DEFAULT_HORN } from '../shared/horns.js';
import {
  canPlayAgain,
  canStart,
  chooseHost,
  cleanCode,
  cleanName,
  countConnected,
  getSeatTime,
  createCode,
  makeNameUnique,
  PHASES
} from '../shared/room.js';
import { releaseCode, reserveCode } from '../server/roomCodes.js';

describe('playing again', () => {
  it('is up to the host, once the match is over', () => {
    const room = { hostId: 'a', phase: PHASES.results };
    expect(canPlayAgain(room, 'a')).toBe(true);
    expect(canPlayAgain(room, 'b')).toBe(false);
    expect(canPlayAgain({ ...room, phase: PHASES.driving }, 'a')).toBe(false);
  });
});

describe('names and codes', () => {
  it('tidies names but keeps Marathi ones whole', () => {
    expect(cleanName('  Raju \n  Bhai ')).toBe('Raju Bhai');
    expect(cleanName('राजू दादा')).toBe('राजू दादा');
    expect(cleanName('x'.repeat(50))).toHaveLength(ROOM.maxNameLength);
    expect(cleanName(' \u200b ')).toBe('');
    expect(cleanName(undefined)).toBe('');
    expect(cleanName({ bad: true })).toBe('');
    expect(cleanName('\u200d\u3164')).toBe('');
  });

  it('keeps players with the same name apart', () => {
    expect(makeNameUnique('Raju', ['Asha'])).toBe('Raju');
    expect(makeNameUnique('raju', ['Raju', 'Raju 2'])).toBe('raju 3');
    const long = 'x'.repeat(ROOM.maxNameLength);
    expect(makeNameUnique(long, [long])).toBe(`${'x'.repeat(ROOM.maxNameLength - 2)} 2`);
  });

  it('reads codes however they are typed', () => {
    expect(cleanCode(' kd-hp ')).toBe('KDHP');
    expect(cleanCode('KDHPXX')).toBe('KDHP');
    expect(cleanCode('12')).toBe('');
    expect(cleanCode(null)).toBe('');
  });

  it('finds the code in a pasted invite', () => {
    expect(cleanCode('https://example.com/?room=KDHP')).toBe('KDHP');
    expect(cleanCode('Come: http://localhost:5173/?a=1&room=kdhp#x now')).toBe('KDHP');
    expect(cleanCode('https://example.com/')).toBe('');
  });

  it('makes codes that survive being typed back in', () => {
    for (let i = 0; i < 200; i++) {
      const code = createCode();
      expect(code).toHaveLength(ROOM.codeLength);
      expect(cleanCode(code)).toBe(code);
    }
  });

  it('replaces unknown horns', () => {
    expect(cleanHorn('chicken')).toBe('chicken');
    expect(cleanHorn('nuclear')).toBe(DEFAULT_HORN);
  });
});

describe('starting a match', () => {
  const lobby = { hostId: 'a', phase: PHASES.lobby, connectedCount: 2 };

  it('is up to the host, with at least two players, and only once', () => {
    expect(canStart(lobby, 'a')).toBe(true);
    expect(canStart(lobby, 'b')).toBe(false);
    expect(canStart({ ...lobby, connectedCount: 1 }, 'a')).toBe(false);
    expect(canStart({ ...lobby, phase: PHASES.driving }, 'a')).toBe(false);
  });
});

describe('the host', () => {
  const here = { isConnected: true };
  const away = { isConnected: false };

  it('stays while connected, and is followed by the next connected player', () => {
    const choose = (seats, hostId) => chooseHost(Object.entries(seats), hostId);
    expect(choose({ a: here, b: here }, 'b')).toBe('b');
    expect(choose({ a: away, b: away, c: here }, 'a')).toBe('c');
    expect(choose({ b: here }, 'a')).toBe('b');
    expect(choose({ a: away, b: away }, 'b')).toBe('b');
    expect(choose({ b: away }, 'a')).toBe('b');
    expect(choose({}, 'a')).toBe('');
    expect(countConnected([here, away, here])).toBe(2);
  });
});

describe('the seat of somebody who lost the connection', () => {
  it('is kept until the end of a match that others still drive in, and else for a while', () => {
    expect(getSeatTime(PHASES.driving, 1)).toBe(Infinity);
    expect(getSeatTime(PHASES.driving, 0)).toBe(ROOM.reconnectTime);
    for (const phase of [PHASES.lobby, PHASES.loading, PHASES.results])
      expect(getSeatTime(phase, 3)).toBe(ROOM.reconnectTime);
  });
});

describe('reserving a code', () => {
  const isFree = async () => false;

  it('never gives two rooms the same code, also at the same moment', async () => {
    const pickInTurn = () => {
      const codes = ['AAAA', 'CCCC'];
      return () => codes.shift();
    };
    const codes = await Promise.all([
      reserveCode(isFree, pickInTurn()),
      reserveCode(isFree, pickInTurn())
    ]);
    expect(codes).toEqual(['AAAA', 'CCCC']);
    codes.forEach(releaseCode);
    expect(await reserveCode(isFree, pickInTurn())).toBe('AAAA');
    releaseCode('AAAA');
  });

  it('gives up when every code is taken, and keeps none after an error', async () => {
    const pick = () => 'AAAA';
    expect(await reserveCode(async () => true, pick)).toBe(null);
    const failing = reserveCode(() => Promise.reject(new Error('no answer')), pick);
    await expect(failing).rejects.toThrow('no answer');
    expect(await reserveCode(isFree, pick)).toBe('AAAA');
    releaseCode('AAAA');
  });
});
