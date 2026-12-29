import { drawSoot } from '../sootPicture.js';

// Drawn small, because soot has no sharp edges.
const SIZE = { width: 640, height: 360 };

// Black soot over the whole picture of the street, below everything that a driver has to read.
export function createSoot() {
  const canvas = document.getElementById('soot');
  let shown = 0;
  let isDrawn = false;

  // Shows `share` of it, from 0 for none to 1. Can be called every frame.
  function show(share) {
    if (share === shown) return;
    if (!isDrawn) {
      Object.assign(canvas, SIZE);
      drawSoot(canvas.getContext('2d'), SIZE.width, SIZE.height);
      isDrawn = true;
    }
    shown = share;
    canvas.hidden = share === 0;
    canvas.style.opacity = share;
  }

  return { show };
}
