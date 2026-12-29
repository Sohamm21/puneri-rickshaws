import * as THREE from 'three';
import { RIVALS } from '../../../shared/config.js';
import { clamp } from '../../../shared/math.js';
import { createCanvasTexture } from '../../canvasTexture.js';

// Metres above the road and behind the middle, just over the hood or the helmet, by what somebody drives.
const PLACES = { auto: { up: 1.92, back: 0.55 }, bike: { up: 1.85, back: 0.2 } };
// Pixels of the picture. Names have at most 14 letters.
const PICTURE = { width: 640, height: 96 };
const FONT =
  '600 43px "Nirmala UI", "Noto Sans", "Kohinoor Devanagari", system-ui, sans-serif';
const TAG = { top: 6, height: 68, corner: 20, side: 26 };
// The pointer below the tag, as wide to either side as it is high.
const POINTER = 11;
// Laid over the bright colours of the map, so that white letters are easy to read on them.
const SHADE = 'rgba(10, 13, 20, 0.48)';
const SHADOW = { colour: 'rgba(0, 0, 0, 0.45)', blur: 8, down: 2 };

// The outline of a tag of this length, with the pointer to whoever drives below it.
function outlineTag(context, left, length) {
  const { top, height, corner } = TAG;
  const right = left + length;
  const bottom = top + height;
  const middle = left + length / 2;
  context.beginPath();
  context.moveTo(left + corner, top);
  context.arcTo(right, top, right, bottom, corner);
  context.arcTo(right, bottom, middle, bottom, corner);
  context.lineTo(middle + POINTER, bottom);
  context.lineTo(middle, bottom + POINTER);
  context.lineTo(middle - POINTER, bottom);
  context.arcTo(left, bottom, left, top, corner);
  context.arcTo(left, top, right, top, corner);
  context.closePath();
}

// The name in white on a plain tag in a deeper shade of `colour`.
function drawName(context, name, colour) {
  const { width } = PICTURE;
  const { top, height, side } = TAG;
  context.font = FONT;
  const mostText = width - 2 * (side + SHADOW.blur);
  const length = Math.min(context.measureText(name).width, mostText) + 2 * side;

  outlineTag(context, (width - length) / 2, length);
  context.shadowColor = SHADOW.colour;
  context.shadowBlur = SHADOW.blur;
  context.shadowOffsetY = SHADOW.down;
  context.fillStyle = colour;
  context.fill();
  context.shadowColor = 'transparent';
  context.fillStyle = SHADE;
  context.fill();

  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(name, width / 2, top + height / 2 + 3, mostText);
}

// The name that floats above a rival in a `vehicle` of vehicles.js, with the `colour` they have on the map. It is equally small on the screen from near and far, and
// fades away in the distance.
export function createNameLabel({ name, colour, vehicle }) {
  const material = new THREE.SpriteMaterial({
    map: createCanvasTexture(PICTURE.width, PICTURE.height, (context) =>
      drawName(context, name, colour)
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
  function update({ x, y, z, yaw }, camera, screenHeight) {
    const { height, fadeFrom, fadeTo } = RIVALS.name;
    const { up, back } = PLACES[vehicle];
    sprite.position.set(x + Math.sin(yaw) * back, y + up, z + Math.cos(yaw) * back);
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
