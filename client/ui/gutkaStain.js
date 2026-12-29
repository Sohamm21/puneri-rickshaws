import { GUTKA } from '../../shared/config.js';
import { createStainedView } from '../bike/stainedView.js';
import { drawGutka, runDrips, wipeGlass } from './gutkaPicture.js';

// The picture is this wide in pixels, and as high as the shape of the window asks for.
const WIDTH = 640;

// The gutka on the view of a biker and the button that wipes it, which R does as well. `onWipe` is called for each wipe.
export function createGutkaStain({ onWipe }) {
  const canvas = document.getElementById('gutka-stain');
  const button = document.getElementById('gutka-wipe');
  const context = canvas.getContext('2d');
  const view = createStainedView();
  let drips = [];
  // The wipes that are still going over the glass, as { turn, share }.
  let strokes = [];
  let turn = 0;
  let isShown = false;

  function show(isOn) {
    isShown = isOn;
    canvas.hidden = !isOn;
    button.hidden = !isOn;
  }

  // Gutka lands on the player. It is dark `inEvening`, like everything around it.
  function start(inEvening) {
    canvas.classList.toggle('is-dark', inEvening);
    canvas.width = WIDTH;
    canvas.height = Math.round((WIDTH * window.innerHeight) / window.innerWidth);
    drips = drawGutka(context, canvas.width, canvas.height);
    strokes = [];
    turn = 0;
    view.start();
    canvas.style.opacity = 1;
    show(true);
  }

  function wipe() {
    if (!view.wipe()) return;
    strokes.push({ turn, share: 0 });
    turn++;
    // What runs down from there has been wiped off too.
    drips = drips.filter((_, i) => i % 2 === 0);
    onWipe();
  }

  // Call every frame with the seconds since the last one.
  function update(dt) {
    if (!isShown) return;
    view.update(dt);
    if (!view.isOn()) {
      show(false);
      return;
    }
    runDrips(context, drips, dt);
    for (const stroke of strokes) {
      const to = Math.min(1, stroke.share + dt / GUTKA.stain.wipeTime);
      const part = { turn: stroke.turn, from: stroke.share, to };
      wipeGlass(context, canvas.width, canvas.height, part);
      stroke.share = to;
    }
    strokes = strokes.filter(({ share }) => share < 1);
    canvas.style.opacity = view.getShare();
  }

  function reset() {
    view.reset();
    show(false);
  }

  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    wipe();
  });

  return { start, wipe, update, reset };
}
