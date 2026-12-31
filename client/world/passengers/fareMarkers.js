import * as THREE from 'three';
import { createCanvasTexture } from '../../canvasTexture.js';

const DRAWING_ORDER = 1;
const PICTURE_SIZE = 128;
// Metres above the ground, over a raised arm.
const HEIGHT = 2.1;
// How big a sign is in metres near by, and the least in pixels from far away.
const SIZE = { metres: 0.75, leastPixels: 26 };
const FURTHEST = 320;
// Only what is closer to the eye than this hides a sign: the cabin around the driver, in metres.
const CABIN_DEPTH = 1.5;
const PROJECTION = 'gl_Position = projectionMatrix * mvPosition;';

// A rupee sign on a yellow disc, with a point below it.
function drawSign(context) {
  const middle = PICTURE_SIZE / 2;
  const radius = 50;
  context.fillStyle = '#16140f';
  context.beginPath();
  context.moveTo(middle - 22, 96);
  context.lineTo(middle + 22, 96);
  context.lineTo(middle, PICTURE_SIZE);
  context.fill();
  context.beginPath();
  context.arc(middle, 54, radius + 4, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#f4b31a';
  context.beginPath();
  context.arc(middle, 54, radius - 4, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#16140f';
  context.font = '700 70px "Nirmala UI", "Noto Sans", system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('₹', middle, 58);
}

// Gives every sign the depth of something just outside the cabin, wherever it stands.
function placeBehindCabin(shader) {
  shader.vertexShader = shader.vertexShader.replace(
    PROJECTION,
    `${PROJECTION}
    vec4 outsideCabin = projectionMatrix * vec4(0.0, 0.0, -${CABIN_DEPTH.toFixed(2)}, 1.0);
    gl_Position.z = outsideCabin.z / outsideCabin.w * gl_Position.w;`
  );
}

// Signs above up to `count` waiting passengers. They show through trees and vehicles, because a driver
// has to find passengers from far away, but not through the driver's own cabin.
export function createFareMarkers(count) {
  const material = new THREE.SpriteMaterial({
    map: createCanvasTexture(PICTURE_SIZE, PICTURE_SIZE, drawSign),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    fog: false
  });
  material.onBeforeCompile = placeBehindCabin;
  const group = new THREE.Group();
  const sprites = Array.from({ length: count }, () => {
    const sprite = new THREE.Sprite(material);
    sprite.center.set(0.5, 0);
    sprite.visible = false;
    // After the overhead wires, which would be drawn across the sign.
    sprite.renderOrder = DRAWING_ORDER;
    group.add(sprite);
    return sprite;
  });

  // Call once per frame with the places { x, y, z } of those who wait.
  function update(places, camera, screenHeight) {
    const metresPerPixel = 2 / (camera.projectionMatrix.elements[5] * screenHeight);
    sprites.forEach((sprite, i) => {
      const place = places[i];
      sprite.visible = Boolean(place);
      if (!place) return;
      sprite.position.set(place.x, place.y + HEIGHT, place.z);
      const distance = camera.position.distanceTo(sprite.position);
      sprite.visible = distance < FURTHEST;
      // They have a depth of their own, but the renderer leaves out whatever is beyond the end of the view.
      sprite.frustumCulled = distance < camera.far;
      const least = SIZE.leastPixels * metresPerPixel * distance;
      sprite.scale.setScalar(Math.max(SIZE.metres, least));
    });
  }

  return { group, update, setVisible: (isVisible) => (group.visible = isVisible) };
}
