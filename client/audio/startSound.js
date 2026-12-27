// "City Rickshaw Ignition" from Pixabay:
// https://pixabay.com/sound-effects/city-rickshaw-ignition-84548/
const START_SOUND = '/sounds/rickshaw-start.mp3';
// The recording peaks at a fifth of full loudness, so this still does not distort.
const BOOST = 3.5;

// The engine being started, heard as the driver sets off.
export function createStartSound() {
  const audio = new Audio(START_SOUND);
  audio.preload = 'auto';
  let context = null;

  // An audio element cannot go above its own loudness, so the sound is sent through a booster.
  // Browsers only allow that after a click or a key press.
  function connectBooster() {
    context = new AudioContext();
    const booster = context.createGain();
    booster.gain.value = BOOST;
    context.createMediaElementSource(audio).connect(booster).connect(context.destination);
  }

  // Plays from the beginning. The game goes on without it if the browser refuses.
  function play() {
    if (!context) connectBooster();
    if (context.state === 'suspended') context.resume();
    audio.currentTime = 0;
    audio.play().catch((error) => {
      // Leaving before it has loaded also ends up here, and is not a problem.
      if (error.name !== 'AbortError') console.warn('No start sound:', error.message);
    });
  }

  return { play, stop: () => audio.pause() };
}
