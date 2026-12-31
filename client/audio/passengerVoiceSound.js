import { VOICES } from '../../shared/config.js';
import { getAudioContext } from './audioContext.js';
import { createRecordings } from './recordings.js';

// Each speaker has one recording with all their lines, one after the other.
const WOMAN = 'passenger-woman';
const MAN = 'passenger-man';

// The lines by speaker and moment.
export const VOICE_LINES = {
  'man-fall': { file: MAN, from: 0, to: 5.2, volume: 1.2 },
  'man-crash': { file: MAN, from: 6.55, to: 9.4, volume: 1.2 },
  'man-bump': { file: MAN, from: 12.25, to: 15.2, volume: 1.5 },
  'man-runOver': { file: MAN, from: 16.45, to: 19.3, volume: 1.3 },
  'man-cough': { file: MAN, from: 19.75, to: 21.85, volume: 2 },
  'man-disgust': { file: MAN, from: 22.2, to: 23.65, volume: 1.2 },
  'man-tooMuch': { file: MAN, from: 24.05, to: 27.4, volume: 2.2 },
  'man-decline': { file: MAN, from: 27.9, to: 29.45, volume: 1.4 },
  'man-happy': { file: MAN, from: 30.05, to: 33.15, volume: 1.6 },
  // The first words only, because the rest is about an auto.
  'man-runOver-bike': { file: MAN, from: 16.45, to: 17.65, volume: 1.3 },
  'man-tooMuch-bike': { file: MAN, from: 24.05, to: 26.15, volume: 2.2 },
  'woman-fall': { file: WOMAN, from: 0, to: 4.3, volume: 1.2 },
  'woman-crash': { file: WOMAN, from: 5.3, to: 7.95, volume: 1.3 },
  'woman-bump': { file: WOMAN, from: 11.15, to: 13.85, volume: 1.3 },
  'woman-runOver': { file: WOMAN, from: 14.9, to: 17.9, volume: 1.2 },
  'woman-cough': { file: WOMAN, from: 19.05, to: 21.5, volume: 1.6 },
  'woman-disgust': { file: WOMAN, from: 22.55, to: 24.6, volume: 1.1 },
  'woman-tooMuch': { file: WOMAN, from: 25.5, to: 28.5, volume: 1.6 },
  'woman-decline': { file: WOMAN, from: 29.55, to: 31.9, volume: 1.5 },
  'woman-happy': { file: WOMAN, from: 32.85, to: 36.05, volume: 1.7 }
};

// The name of the line for a moment of passengerVoices.js. Some of the man are about an auto, so a bike has its own.
export function findVoiceLine({ moment, isWoman, isOnBike }) {
  const line = `${isWoman ? 'woman' : 'man'}-${moment}`;
  const onBike = `${line}-bike`;
  return isOnBike && onBike in VOICE_LINES ? onBike : line;
}

// What passengers shout. One at a time, and only something worse cuts another one off.
export function createPassengerVoiceSound(
  recordings = createRecordings('/sounds/voices', VOICE_LINES),
  getTime = () => getAudioContext().currentTime
) {
  let busyUntil = -Infinity;
  let latest = 0;
  let stop = null;

  // Shouts what belongs to a { moment, isWoman, isOnBike }, as in passengerVoices.js.
  async function play({ isInterrupting = false, ...spoken }) {
    const name = findVoiceLine(spoken);
    const line = VOICE_LINES[name];
    const now = getTime();
    if (!line || (!isInterrupting && now < busyUntil)) return;
    busyUntil = now + line.to - line.from + VOICES.pause;
    stop?.();
    stop = null;
    const turn = ++latest;
    try {
      const cut = await recordings.play(name);
      // Another one may have begun while this one was still loading.
      if (turn === latest) stop = cut;
      else cut();
    } catch (error) {
      console.warn('No voice:', error.message);
    }
  }

  // Fetches the voices ahead of time. A failure is reported by `play`.
  function prepare() {
    for (const line of Object.keys(VOICE_LINES)) recordings.load(line).catch(() => {});
  }

  return { play, prepare };
}
