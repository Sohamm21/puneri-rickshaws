import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCameraDrag } from '../client/input/cameraDrag.js';

describe('dragging the view', () => {
  let view;
  let page;
  let tab;
  let drag;

  // Sends an event of a finger, or of the mouse, at a place on the screen.
  function send(target, type, pointerId, x = 0, y = 0, buttons = 1) {
    const place = { pointerId, clientX: x, clientY: y, buttons };
    target.dispatchEvent(Object.assign(new Event(type), place));
  }

  beforeEach(() => {
    page = new EventTarget();
    vi.stubGlobal('window', page);
    tab = new EventTarget();
    vi.stubGlobal('document', tab);
    view = Object.assign(new EventTarget(), { setPointerCapture: vi.fn() });
    drag = createCameraDrag(view);
  });
  afterEach(() => vi.unstubAllGlobals());

  // Expects that a finger that was not there before turns the view and lets go of it.
  function expectNewDragToWork() {
    drag.read();
    send(view, 'pointerdown', 99, 500, 200);
    send(view, 'pointermove', 99, 530, 190);
    expect(drag.read()).toEqual({ isDragging: true, dragX: 30, dragY: -10, scroll: 0 });
    send(page, 'pointerup', 99, 530, 190, 0);
    expect(drag.read()).toEqual({ isDragging: false, dragX: 0, dragY: 0, scroll: 0 });
  }

  it('gives the way of the finger once, and holds the view until it is lifted', () => {
    send(view, 'pointerdown', 1, 10, 10);
    send(view, 'pointermove', 1, 15, 30);
    expect(drag.read()).toEqual({ isDragging: true, dragX: 5, dragY: 20, scroll: 0 });
    expect(drag.read()).toEqual({ isDragging: true, dragX: 0, dragY: 0, scroll: 0 });
    send(view, 'lostpointercapture', 1);
    expect(drag.read().isDragging).toBe(false);
  });

  it('works again after a finger whose end was never told', () => {
    send(view, 'pointerdown', 1, 10, 10);
    expectNewDragToWork();
  });

  it('works without a capture', () => {
    view.setPointerCapture.mockImplementation(() => {
      throw new Error('NotFoundError');
    });
    expectNewDragToWork();
  });

  it.each(['pointerup', 'pointercancel'])('ends with a %s alone', (type) => {
    send(view, 'pointerdown', 1);
    send(page, type, 1, 0, 0, 0);
    expect(drag.read().isDragging).toBe(false);
  });

  it('lets go when the player leaves the page', () => {
    send(view, 'pointerdown', 1);
    page.dispatchEvent(new Event('blur'));
    expect(drag.read().isDragging).toBe(false);
    send(view, 'pointerdown', 2);
    tab.dispatchEvent(new Event('visibilitychange'));
    expect(drag.read().isDragging).toBe(false);
  });

  it('does not jump between two fingers, and goes on with the one that stays', () => {
    send(view, 'pointerdown', 1, 100, 100);
    send(view, 'pointerdown', 2, 700, 300);
    expect(drag.read()).toMatchObject({ dragX: 0, dragY: 0 });
    send(view, 'pointermove', 2, 704, 300);
    send(page, 'pointerup', 2, 704, 300, 0);
    send(view, 'pointermove', 1, 103, 100);
    expect(drag.read()).toMatchObject({ isDragging: true, dragX: 7, dragY: 0 });
  });

  it('leaves fingers alone that went down on a button', () => {
    send(page, 'pointerdown', 1, 10, 10);
    send(view, 'pointermove', 1, 90, 10);
    expect(drag.read()).toMatchObject({ isDragging: false, dragX: 0 });
  });

  it('ends when the mouse comes back without its button', () => {
    send(view, 'pointerdown', 1, 10, 10);
    send(view, 'pointermove', 1, 200, 10, 0);
    expect(drag.read()).toMatchObject({ isDragging: false, dragX: 0 });
  });

  it('zooms with the wheel, without scrolling the page', () => {
    const event = Object.assign(new Event('wheel', { cancelable: true }), { deltaY: 40 });
    view.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(drag.read().scroll).toBe(40);
  });
});
