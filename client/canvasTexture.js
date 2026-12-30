import * as THREE from 'three';

// A picture that is painted once, by `draw`.
export function createCanvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

let blank = null;

// Stands in for a picture that comes later. A material without any would need another shader then, which stops the page.
export function getBlankTexture() {
  if (!blank) {
    blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    blank.colorSpace = THREE.SRGBColorSpace;
    blank.needsUpdate = true;
  }
  return blank;
}

// A picture that can be painted again when what it shows changes. `draw` gets the context and `content`, and
// so does each later `repaint(content)`, which does nothing if it is the same as before.
export function createRepaintable(width, height, draw, content) {
  let context = null;
  let shown = content;
  const texture = createCanvasTexture(width, height, (created) => {
    context = created;
    draw(context, content);
  });
  return {
    texture,
    repaint(next) {
      if (next === shown) return;
      shown = next;
      draw(context, next);
      texture.needsUpdate = true;
    }
  };
}
