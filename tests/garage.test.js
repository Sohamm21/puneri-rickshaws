import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACK_TEXT_LENGTH, AUTO_LOOKS, BIKE_LOOKS } from '../shared/looks.js';
import { countLeft, limitText } from '../client/ui/backText.js';
import { createPreviewSlot } from '../client/ui/garagePreview.js';
import { drawLook } from '../client/ui/lookPicture.js';

describe('the text on the back', () => {
  it('counts what is left', () => {
    expect(countLeft('', BACK_TEXT_LENGTH)).toBe(BACK_TEXT_LENGTH);
    expect(countLeft('आई', BACK_TEXT_LENGTH)).toBe(BACK_TEXT_LENGTH - 2);
    expect(countLeft('😀', BACK_TEXT_LENGTH)).toBe(BACK_TEXT_LENGTH - 1);
    expect(countLeft('a'.repeat(BACK_TEXT_LENGTH + 5), BACK_TEXT_LENGTH)).toBe(0);
  });

  it('cuts off only what does not fit', () => {
    expect(limitText('Horn OK ', BACK_TEXT_LENGTH)).toBe('Horn OK ');
    expect(limitText('a'.repeat(BACK_TEXT_LENGTH + 5), BACK_TEXT_LENGTH)).toBe(
      'a'.repeat(BACK_TEXT_LENGTH)
    );
    // Never half a sign.
    expect(limitText('😀'.repeat(30), BACK_TEXT_LENGTH)).toBe(
      '😀'.repeat(BACK_TEXT_LENGTH)
    );
  });
});

it('has a picture of its own for every look', () => {
  for (const [vehicle, looks] of Object.entries({ auto: AUTO_LOOKS, bike: BIKE_LOOKS })) {
    const pictures = looks.map(({ id }) => drawLook(vehicle, id));
    expect(new Set(pictures).size).toBe(looks.length);
  }
});

describe('the preview', () => {
  const view = {
    vehicle: 'auto',
    look: { auto: 'classic' },
    plate: 'KA 1',
    side: 'front'
  };
  let preview;
  let canvases;
  let onState;
  const createSlot = (load) =>
    createPreviewSlot({
      load,
      waitForPaint: async () => {},
      createCanvas() {
        const canvas = { remove: vi.fn() };
        canvases.push(canvas);
        return canvas;
      },
      onState
    });
  const loadGood = async () => ({ createGaragePreview: () => preview });

  beforeEach(() => {
    canvases = [];
    onState = vi.fn();
    preview = { show: vi.fn(), lookAt: vi.fn(), resize: vi.fn(), dispose: vi.fn() };
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the last choice once it is loaded', async () => {
    const slot = createSlot(loadGood);
    const opening = slot.open(view);
    expect(onState).toHaveBeenLastCalledWith('loading');
    slot.show({ ...view, plate: 'KA 2', side: 'back' });
    await opening;
    expect(onState).toHaveBeenLastCalledWith('ready');
    expect(preview.show).toHaveBeenCalledWith({
      vehicle: 'auto',
      look: view.look,
      plate: 'KA 2'
    });
    expect(preview.lookAt).toHaveBeenCalledWith('back');
  });

  it('turns only when another side matters', async () => {
    const slot = createSlot(loadGood);
    await slot.open(view);
    slot.show({ ...view, plate: 'KA 2' });
    expect(preview.lookAt).toHaveBeenCalledTimes(1);
    slot.show({ ...view, side: 'back' });
    expect(preview.lookAt).toHaveBeenLastCalledWith('back');
    slot.show({ ...view, side: 'back' }, { mustTurn: true });
    expect(preview.lookAt).toHaveBeenCalledTimes(3);
  });

  it('draws nothing for a garage that was closed while it loaded', async () => {
    const slot = createSlot(loadGood);
    const opening = slot.open(view);
    slot.close();
    await opening;
    expect(preview.show).not.toHaveBeenCalled();
    expect(canvases[0].remove).toHaveBeenCalled();
  });

  it('gives everything back when it closes, and opens again', async () => {
    const slot = createSlot(loadGood);
    await slot.open(view);
    slot.close();
    expect(preview.dispose).toHaveBeenCalledTimes(1);
    await slot.open(view);
    expect(canvases).toHaveLength(2);
    expect(onState).toHaveBeenLastCalledWith('ready');
  });

  it('leaves the garage working when the 3D fails', async () => {
    const slot = createSlot(() => Promise.reject(new Error('No connection')));
    await slot.open(view);
    expect(onState).toHaveBeenLastCalledWith('failed');
    expect(() => slot.show(view)).not.toThrow();
    expect(() => slot.close()).not.toThrow();
  });
});
