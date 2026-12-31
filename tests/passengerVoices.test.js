import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPassengerVoiceSound,
  findVoiceLine,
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
    voices.tell({ type: 'cancelled', reason: 'crash' });
    voices.tell({ type: 'paid', amount: 40, tip: 20 });
    expect(getMoments()).toEqual([
      ['crash', true],
      ['cough', true],
      ['disgust', true],
      ['crash', true],
      ['happy', true]
    ]);
  });

  it('stays quiet about smoke and gutka without a passenger, and about a fare without a tip', () => {
    voices.tell({ type: 'smoked', mood: null });
    voices.tell({ type: 'spatOn', mood: null });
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
    now = VOICES.bumpRepeat;
    voices.tell({ type: 'cancelled', reason: 'potholes' });
    expect(shouts).toHaveLength(2);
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
    'happy'
  ];

  it('have a line for every moment, in a file that exists', () => {
    for (const isWoman of [true, false]) {
      for (const isOnBike of [true, false]) {
        for (const moment of moments) {
          const { file, from, to } =
            VOICE_LINES[findVoiceLine({ moment, isWoman, isOnBike })];
          expect(existsSync(`public/sounds/voices/${file}.mp3`)).toBe(true);
          expect(to).toBeGreaterThan(from);
        }
      }
    }
  });

  it('say nothing about an auto on a bike', () => {
    const shout = { moment: 'runOver', isWoman: false };
    const inAuto = VOICE_LINES[findVoiceLine({ ...shout, isOnBike: false })];
    const onBike = VOICE_LINES[findVoiceLine({ ...shout, isOnBike: true })];
    expect(onBike.from).toBe(inAuto.from);
    expect(onBike.to).toBeLessThan(inAuto.to);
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
