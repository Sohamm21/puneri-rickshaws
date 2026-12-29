import * as THREE from 'three';
import { RIVALS } from '../../../shared/config.js';
import { clamp } from '../../../shared/math.js';
import { createCanvasTexture } from '../../canvasTexture.js';

// Metres above the road, just over the hood or the helmet, by what somebody drives.
const HEIGHTS = { auto: 2.15, bike: 1.95 };
// Pixels of the picture. Names have at most 14 letters.
const PICTURE = { width: 512, height: 64 };
const FONT = '600 40px system-ui, sans-serif';
const PADDING = 18;

// White name on a dark strip that is only as long as the name.
function drawName(context, name) {
  const { width, height } = PICTURE;
  context.font = FONT;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const mostText = width - PADDING * 2;
  const strip = Math.min(context.measureText(name).width, mostText) + PADDING * 2;
  context.fillStyle = 'rgba(16, 17, 20, 0.72)';
  context.fillRect((width - strip) / 2, 0, strip, height);
  context.fillStyle = '#fff';
  context.fillText(name, width / 2, height / 2 + 2, mostText);
}

// The name that floats above a rival in a `vehicle` of vehicles.js. It is equally small on the screen from near and far, and
// fades away in the distance.
export function createNameLabel(name, vehicle) {
  const material = new THREE.SpriteMaterial({
    map: createCanvasTexture(PICTURE.width, PICTURE.height, (context) =>
      drawName(context, name)
    ),
    transparent: true,
    depthWrite: false,
    sizeAttenuation: false,
    toneMapped: false,
    fog: false
  });
  const sprite = new THREE.Sprite(material);
  // Grows upwards from there.
  sprite.center.set(0.5, 0);
  sprite.visible = false;

  // Call once per frame. `screenHeight` is in the pixels of the page.
  function update({ x, y, z }, camera, screenHeight) {
    const { height, fadeFrom, fadeTo } = RIVALS.name;
    sprite.position.set(x, y + HEIGHTS[vehicle], z);
    const distance = camera.position.distanceTo(sprite.position);
    material.opacity = clamp((fadeTo - distance) / (fadeTo - fadeFrom), 0, 1);
    sprite.visible = material.opacity > 0;
    // The size that comes out as `height` pixels with the lens of this camera.
    const size = (2 * height) / (camera.projectionMatrix.elements[5] * screenHeight);
    sprite.scale.set((size * PICTURE.width) / PICTURE.height, size, 1);
  }

  function dispose() {
    material.map.dispose();
    material.dispose();
  }

  return { sprite, update, dispose };
}
