import * as THREE from 'three';

// Words that lie over the finished picture, drawn on a canvas of the same size. `paint` gets its 2D context and the
// second of the shot. Returns the picture of it, with the colours already multiplied by how solid they are.
export function createOverlay({ width, height }) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  Object.assign(texture, { generateMipmaps: false, premultiplyAlpha: true });
  texture.minFilter = THREE.LinearFilter;

  function draw(paint, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    // Shots count in the pixels of the full size.
    context.scale(width / 1080, height / 1920);
    paint(context, time);
    texture.needsUpdate = true;
    return texture;
  }

  return { draw };
}
