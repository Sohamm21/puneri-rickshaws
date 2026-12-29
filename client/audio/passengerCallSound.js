import { createRandom } from '../../shared/random.js';
import { getAudioContext, getAudioOutput } from './audioContext.js';
import { createRecordings } from './recordings.js';

// How passengers call an auto. Like the shouts of victimSound.js these files are not in git, and without them
// everybody stays silent.
const CALLS = {
  'rickshaw-woman': { from: 0, to: 1.3, volume: 1.4 },
  'rickshaw-man': { from: 0, to: 0.95, volume: 1.2 }
};
// Everybody has a slightly higher or lower voice than the recording, which also makes it faster or slower.
const RATE = { least: 0.93, spread: 0.13 };
// What comes back from the houses across the road, in seconds and shares, without its high tones.
const ECHO = { delay: 0.14, share: 0.25, again: 0.3, highest: 1800 };

// The voices of passengers at the kerb.
export function createPassengerCallSound() {
  const recordings = createRecordings('/sounds/voices', CALLS);
  let street = null;

  // Where a voice goes to be heard from its side and with an echo. Built once, for all calls.
  function getStreet() {
    if (street) return street;
    const context = getAudioContext();
    street = context.createStereoPanner();
    const delay = new DelayNode(context, { delayTime: ECHO.delay });
    const dull = new BiquadFilterNode(context, {
      type: 'lowpass',
      frequency: ECHO.highest
    });
    const share = new GainNode(context, { gain: ECHO.share });
    const again = new GainNode(context, { gain: ECHO.again });
    street.connect(getAudioOutput());
    street.connect(delay).connect(dull).connect(share).connect(getAudioOutput());
    dull.connect(again).connect(delay);
    return street;
  }

  // Calls as the passenger numbered `id`, with `share` and `pan` as from passengers/calls.js.
  function play({ id, isWoman, share, pan }) {
    const output = getStreet();
    output.pan.value = pan;
    const rate = RATE.least + RATE.spread * createRandom(id)();
    recordings
      .play(isWoman ? 'rickshaw-woman' : 'rickshaw-man', share, { rate, output })
      .catch((error) => console.warn('No calling:', error.message));
  }

  // Fetches the calls ahead of time. A failure is reported by `play`.
  function prepare() {
    for (const call of Object.keys(CALLS)) recordings.load(call).catch(() => {});
  }

  return { play, prepare };
}
