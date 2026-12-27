// Seconds in which the volume changes. A sudden step would click.
const VOLUME_CHANGE = 0.02;

let context = null;
let output = null;
let loudness = 1;

// The browser's audio engine. Browsers only allow sound after a click or a key press, so call
// this no earlier than that. It goes quiet while the tab is hidden, because the game stands
// still then.
export function getAudioContext() {
  if (!context) {
    context = new AudioContext();
    output = context.createGain();
    output.gain.value = loudness;
    output.connect(context.destination);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) context.suspend();
      else context.resume();
    });
  }
  if (context.state === 'suspended' && !document.hidden) context.resume();
  return context;
}

// Where every sound has to be connected to, so that the player's volume applies to it.
export function getAudioOutput() {
  getAudioContext();
  return output;
}

// Makes everything louder or quieter, from 0 for silent to 1. Works before there is any sound.
export function setLoudness(value) {
  loudness = value;
  output?.gain.setTargetAtTime(value, context.currentTime, VOLUME_CHANGE);
}
