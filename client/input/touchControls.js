import { findNearestPad, getPadControls } from './drivingPads.js';

// The buttons in `box` with a `data-pad`, for one thumb that holds them and slides between them.
function createPads(box) {
  const pads = [...box.querySelectorAll('[data-pad]')];
  // The pad under each finger.
  const held = new Map();

  function show() {
    const names = [...held.values()];
    for (const pad of pads) pad.classList.toggle('is-held', names.includes(pad));
  }

  // Finds the pad for a finger that went down or moved.
  function follow({ pointerId, clientX, clientY }) {
    const middles = pads.map((pad) => {
      const { left, top, width, height } = pad.getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    });
    const pad = pads[findNearestPad({ x: clientX, y: clientY }, middles)];
    if (held.get(pointerId) === pad) return;
    held.set(pointerId, pad);
    show();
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
    getHeld: () => [...held.values()].map((pad) => pad.dataset.pad),
    release
  };
}

// A button that acts once when it is touched, and not when it is let go, as the keys do.
function createTouchButton(id, onPress) {
  const button = document.getElementById(id);
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    onPress();
  });
}

// Driving with two thumbs: forward and back on the left, and the steering on the right. `onHorn`,
// `onTrick` and `onView` are called once per touch. The rest of the screen turns the camera, as in cameraDrag.js.
export function createTouchControls({ onHorn, onTrick, onView }) {
  const box = document.getElementById('touch');
  const thumbs = ['touch-steer', 'touch-drive'].map((id) =>
    createPads(document.getElementById(id))
  );
  createTouchButton('touch-horn', onHorn);
  createTouchButton('touch-trick', onTrick);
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
