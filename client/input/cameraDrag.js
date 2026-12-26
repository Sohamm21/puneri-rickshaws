// Collects mouse and touch dragging and wheel zoom on the game view.
export function createCameraDrag(element) {
  let activePointer = null;
  let last = { x: 0, y: 0 };
  let moved = { x: 0, y: 0 };
  let scrolled = 0;

  element.addEventListener('pointerdown', (event) => {
    if (activePointer !== null) return;
    activePointer = event.pointerId;
    last = { x: event.clientX, y: event.clientY };
    // Keeps the drag going when the pointer leaves the window.
    element.setPointerCapture(event.pointerId);
  });

  element.addEventListener('pointermove', (event) => {
    if (event.pointerId !== activePointer) return;
    moved.x += event.clientX - last.x;
    moved.y += event.clientY - last.y;
    last = { x: event.clientX, y: event.clientY };
  });

  // Fires after a release, a cancelled touch or lost focus.
  element.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId === activePointer) activePointer = null;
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
      isDragging: activePointer !== null,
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
