import { findPad, getPadControls } from './drivingPads.js';

// Pixels around each button that still belong to it.
const TOUCH_MARGIN = 4;

// The buttons in `box` with a `data-pad`, for one thumb that holds them and slides between them. `onEnter` is called
// with the name of a pad when a thumb comes onto it.
function createPads(box, onEnter = () => {}) {
  const pads = [...box.querySelectorAll('[data-pad]')];
  // The name of the pad under each finger.
  const held = new Map();

  function show() {
    const names = [...held.values()];
    for (const pad of pads)
      pad.classList.toggle('is-held', names.includes(pad.dataset.pad));
  }

  // Finds the pad for a finger that went down or moved.
  function follow({ pointerId, clientX, clientY }) {
    const places = pads.map((pad) => {
      const { left, top, width, height } = pad.getBoundingClientRect();
      return {
        name: pad.dataset.pad,
        x: left + width / 2,
        y: top + height / 2,
        radius: width / 2 + TOUCH_MARGIN
      };
    });
    const before = held.get(pointerId);
    const name = findPad({ x: clientX, y: clientY }, places, before);
    if (name === before) return;
    held.set(pointerId, name);
    show();
    onEnter(name);
  }

  box.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    box.setPointerCapture(event.pointerId);
    follow(event);
  });
  box.addEventListener('pointermove', (event) => {
    if (held.has(event.pointerId)) follow(event);
  });

  // Lets go of the pad under a finger.
  function letGo({ pointerId }) {
    held.delete(pointerId);
    show();
  }
  // A touch can also end without being lifted, for example by a phone call.
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    box.addEventListener(type, letGo);
  }

  // Lets go of all pads.
  function release() {
    held.clear();
    show();
  }
  // Not every phone says that the touch ended when a call or another app comes in front.
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);

  return {
    getHeld: () => [...held.values()],
    release
  };
}

// A button that acts once when it is touched, and not when it is let go, as the keys do. It is lit while a thumb is
// on it: `:active` does not work here, because the touch is kept from the browser, see createTouchControls.
function createTouchButton(id, onPress) {
  const button = document.getElementById(id);
  const letGo = () => button.classList.remove('is-held');
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.classList.add('is-held');
    onPress();
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(name, letGo);
  }
  window.addEventListener('blur', letGo);
}

// Driving with two thumbs: forward and back on the left, and the steering with the horn on the right. `onHorn`,
// `onTrick`, `onFlash` and `onView` are called once per touch. The rest of the screen turns the camera, as in cameraDrag.js.
export function createTouchControls({ onHorn, onTrick, onFlash, onView }) {
  const box = document.getElementById('touch');
  const thumbs = [
    createPads(document.getElementById('touch-steer'), (name) => {
      if (name === 'horn') onHorn();
    }),
    createPads(document.getElementById('touch-drive'))
  ];
  createTouchButton('touch-trick', onTrick);
  createTouchButton('touch-beam', onFlash);
  createTouchButton('touch-view', onView);
  // A long touch would open a menu of the browser.
  box.addEventListener('contextmenu', (event) => event.preventDefault());
  // An iPhone would select words and zoom in, whatever is done with the pointer events.
  box.addEventListener('touchstart', (event) => event.preventDefault(), {
    passive: false
  });

  return {
    // `canSlide` is that of getPadControls.
    read: (canSlide) =>
      getPadControls(
        thumbs.flatMap((thumb) => thumb.getHeld()),
        canSlide
      ),
    setEnabled(isOn) {
      box.hidden = !isOn;
      for (const thumb of thumbs) thumb.release();
    }
  };
}
