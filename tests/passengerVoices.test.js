import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPassengerVoiceSound,
  findVoiceLines,
  VOICE_LINES
} from '../client/audio/passengerVoiceSound.js';
import { createPassengerVoices } from '../client/match/passengerVoices.js';
import { isWomanKind } from '../client/world/passengers/looks.js';
import { VOICES } from '../shared/config.js';

describe('what passengers shout', () => {
  let passenger;
  let shouts;
  let voices;
  let now;
  const getMoments = () => shouts.map(({ moment, isWoman }) => [moment, isWoman]);

  beforeEach(() => {
    passenger = null;
    now = 0;
    shouts = [];
    voices = createPassengerVoices({
      getPassenger: () => passenger,
      isWoman: isWomanKind,
      isOnBike: () => false,
      getNow: () => now,
      play: (shout) => shouts.push(shout)
    });
  });

  it('comes from whoever refuses a price', () => {
    voices.tell({ type: 'tooHigh', kind: 'office' });
    voices.tell({ type: 'walkedOff', kind: 'kaku' });
    expect(getMoments()).toEqual([
      ['tooMuch', false],
      ['decline', true]
    ]);
  });

  it('comes from whoever was on board, also when the match has let them go already', () => {
    voices.tell({ type: 'pickedUp', kind: 'kaku', amount: 40 });
    voices.tell({ type: 'crashed', mood: 60 });
    voices.tell({ type: 'smoked', mood: 30 });
    voices.tell({ type: 'spatOn', mood: 30 });
    voices.tell({ type: 'blinded', mood: 30 });
    voices.tell({ type: 'cancelled', reason: 'crash' });
    voices.tell({ type: 'paid', amount: 40, tip: 20 });
    expect(getMoments()).toEqual([
      ['crash', true],
      ['cough', true],
      ['disgust', true],
      ['dazzled', true],
      ['crash', true],
      ['happy', true]
    ]);
  });

  it('stays quiet about smoke and gutka without a passenger, and about a fare without a tip', () => {
    voices.tell({ type: 'smoked', mood: null });
    voices.tell({ type: 'spatOn', mood: null });
    voices.tell({ type: 'blinded', mood: null });
    voices.tell({ type: 'paid', amount: 40, tip: 0 });
    voices.tell({ type: 'rushHour' });
    expect(shouts).toEqual([]);
  });

  it('comes from the rider if he falls alone, and cuts off anything else', () => {
    voices.fall();
    passenger = 'tourist';
    voices.fall();
    voices.runOver();
    expect(getMoments()).toEqual([
      ['fall', false],
      ['fall', true],
      ['runOver', true]
    ]);
    expect(shouts.every(({ isInterrupting }) => isInterrupting)).toBe(true);
  });

  it('complains about a speed breaker only when it was hit hard with somebody on board', () => {
    voices.hitBreaker(1);
    passenger = 'office';
    voices.hitBreaker(VOICES.breakerHardness / 2);
    expect(shouts).toEqual([]);
    voices.hitBreaker(1);
    expect(getMoments()).toEqual([['bump', false]]);
  });

  it('complains about potholes too, but not about every bump', () => {
    passenger = 'kaku';
    voices.tell({ type: 'pothole', mood: 70 });
    now = 3;
    voices.tell({ type: 'pothole', mood: 50 });
    voices.hitBreaker(1);
    expect(getMoments()).toEqual([['bump', true]]);
    now = VOICES.repeat.bump;
    voices.tell({ type: 'cancelled', reason: 'potholes' });
    expect(shouts).toHaveLength(2);
  });
});

describe('a passenger who hears horns', () => {
  it('complains now and then, and gets off with a last word', () => {
    let now = 0;
    const shouts = [];
    const voices = createPassengerVoices({
      getPassenger: () => 'kaku',
      isWoman: isWomanKind,
      isOnBike: () => false,
      getNow: () => now,
      play: ({ moment, isInterrupting }) => shouts.push([moment, isInterrupting])
    });
    voices.tell({ type: 'ownHorn', mood: 90 });
    now = 4;
    voices.tell({ type: 'honkedAt', name: 'Asha', mood: 84 });
    now = VOICES.repeat.horn;
    voices.tell({ type: 'honkedAt', name: 'Asha', mood: 78 });
    voices.tell({ type: 'cancelled', reason: 'rivalHorn', name: 'Asha' });
    expect(shouts).toEqual([
      ['ownHorn', false],
      ['rivalHorn', false],
      ['getOff', true]
    ]);
  });
});

describe('the voices', () => {
  const moments = [
    'fall',
    'crash',
    'bump',
    'runOver',
    'cough',
    'disgust',
    'tooMuch',
    'decline',
    'happy',
    'ownHorn',
    'rivalHorn',
    'getOff',
    'dazzled'
  ];

  it('have a line for every moment, in a file that exists', () => {
    for (const isWoman of [true, false]) {
      for (const isOnBike of [true, false]) {
        for (const moment of moments) {
          const names = findVoiceLines({ moment, isWoman, isOnBike });
          expect(names.length).toBeGreaterThan(0);
          for (const { file, from, to } of names.map((name) => VOICE_LINES[name])) {
            expect(existsSync(`public/sounds/voices/${file}.mp3`)).toBe(true);
            expect(to).toBeGreaterThan(from);
          }
        }
      }
    }
  });

  it('say nothing about an auto on a bike', () => {
    const shout = { moment: 'runOver', isWoman: false };
    const inAuto = VOICE_LINES[findVoiceLines({ ...shout, isOnBike: false })[0]];
    const onBike = VOICE_LINES[findVoiceLines({ ...shout, isOnBike: true })[0]];
    expect(onBike.from).toBe(inAuto.from);
    expect(onBike.to).toBeLessThan(inAuto.to);
  });

  it('say any of their lines about horns, but never the same twice in a row', async () => {
    let now = 0;
    const recordings = { play: vi.fn(async () => () => {}) };
    const { play } = createPassengerVoiceSound(recordings, () => now);
    for (let i = 0; i < 200; i++) {
      await play({ moment: 'ownHorn', isWoman: i % 3 > 0 });
      now += 10;
    }
    const numbers = recordings.play.mock.calls.map(([name]) => name.at(-1));
    expect([...new Set(numbers)].sort()).toEqual(['1', '2', '3', '4']);
    expect(numbers.some((number, i) => number === numbers[i - 1])).toBe(false);
  });

  it('speak one at a time, unless something worse happens', async () => {
    let now = 0;
    const cut = vi.fn();
    const recordings = { play: vi.fn(async () => cut) };
    const { play } = createPassengerVoiceSound(recordings, () => now);
    await play({ moment: 'crash', isWoman: true });
    await play({ moment: 'cough', isWoman: true });
    expect(recordings.play).toHaveBeenCalledTimes(1);
    await play({ moment: 'fall', isWoman: true, isInterrupting: true });
    expect(cut).toHaveBeenCalledTimes(1);
    expect(recordings.play).toHaveBeenLastCalledWith('woman-fall');
    now = 10;
    await play({ moment: 'cough', isWoman: true });
    expect(recordings.play).toHaveBeenCalledTimes(3);
  });
});
