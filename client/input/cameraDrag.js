// Collects mouse and touch dragging and wheel zoom on the game view. An iPhone does not always tell when a
// finger is gone, so nothing here waits for that: every new finger can turn the view.
export function createCameraDrag(element) {
  // Where each finger, or the mouse, was last. One whose end was never told stays in here and does nothing.
  const fingers = new Map();
  // The finger that went down or moved last, which holds the view, or null.
  let holder = null;
  let moved = { x: 0, y: 0 };
  let scrolled = 0;

  // Remembers where a finger is, and that it holds the view.
  function hold({ pointerId, clientX, clientY }) {
    fingers.set(pointerId, { x: clientX, y: clientY });
    holder = pointerId;
  }

  // Forgets a finger that is gone.
  function letGo({ pointerId }) {
    fingers.delete(pointerId);
    if (holder === pointerId) holder = null;
  }

  // Forgets all fingers, when the player leaves the page or a call comes in.
  function letGoOfAll() {
    fingers.clear();
    holder = null;
  }

  element.addEventListener('pointerdown', (event) => {
    hold(event);
    try {
      // Keeps the drag going when the pointer leaves the window.
      element.setPointerCapture(event.pointerId);
    } catch {
      // The finger is already gone again, or the browser refuses. Dragging on the view works without it.
    }
  });

  element.addEventListener('pointermove', (event) => {
    const last = fingers.get(event.pointerId);
    if (!last) return;
    // The button of the mouse was let go where nobody saw it, for example over a menu of the browser.
    if (event.buttons === 0) {
      letGo(event);
      return;
    }
    // Each finger only adds its own way, so the view never jumps from one to another.
    moved.x += event.clientX - last.x;
    moved.y += event.clientY - last.y;
    hold(event);
  });

  element.addEventListener('lostpointercapture', letGo);
  // Without a capture the end may come from anywhere on the page.
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, letGo, true);
  }
  window.addEventListener('blur', letGoOfAll);
  document.addEventListener('visibilitychange', letGoOfAll);

  // An iPhone could take the touch for a gesture of its own, whatever is done with the pointer events.
  element.addEventListener('touchstart', (event) => event.preventDefault(), {
    passive: false
  });

  element.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      scrolled += event.deltaY;
    },
    { passive: false }
  );

  // Returns the movement since the last call, in pixels.
  function read() {
    const input = {
      isDragging: holder !== null,
      dragX: moved.x,
      dragY: moved.y,
      scroll: scrolled
    };
    moved = { x: 0, y: 0 };
    scrolled = 0;
    return input;
  }

  return { read };
}
