// The place in the garage where the vehicle is seen. The 3D is only loaded once the garage opens, and given back when it
// closes. `load` brings the module that draws, `createCanvas` puts a new canvas on the page, and `onState` gets
// 'loading', 'ready' or 'failed'. `waitForPaint` resolves once the page has been painted. Returns { open, show, resize,
// close }.
export function createPreviewSlot({ load, createCanvas, onState, waitForPaint }) {
  let canvas = null;
  let preview = null;
  // What to show, also before the 3D is there: { vehicle, look, plate, side }.
  let wanted = null;
  let shownSide = null;

  // Without 3D the garage still works, so trouble in it must not reach the menu.
  function fail(error) {
    console.error('The preview in the garage does not work.', error);
    close();
    onState('failed');
  }

  function draw() {
    const { side, ...vehicle } = wanted;
    preview.show(vehicle);
    // Only when it changes, so that a player can turn the vehicle and go on choosing.
    if (side !== shownSide) preview.lookAt(side);
    shownSide = side;
  }

  // `mustTurn` also turns it back after the player has turned it away from that side.
  function show(next, { mustTurn = false } = {}) {
    wanted = next;
    if (mustTurn) shownSide = null;
    if (!preview) return;
    try {
      draw();
    } catch (error) {
      fail(error);
    }
  }

  async function open(first) {
    wanted = first;
    onState('loading');
    const myCanvas = createCanvas();
    canvas = myCanvas;
    try {
      const { createGaragePreview } = await load();
      // Building the vehicle takes a moment, and the garage must be seen before that.
      await waitForPaint();
      // Closed in the meantime, and maybe opened again.
      if (canvas !== myCanvas) return;
      preview = createGaragePreview(myCanvas);
      draw();
      // Until the first picture is really there.
      await preview.ready;
      if (canvas === myCanvas) onState('ready');
    } catch (error) {
      if (canvas === myCanvas) fail(error);
    }
  }

  function close() {
    preview?.dispose();
    canvas?.remove();
    canvas = null;
    preview = null;
    shownSide = null;
  }

  return { open, show, resize: () => preview?.resize(), close };
}
