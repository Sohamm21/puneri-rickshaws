import * as THREE from 'three';
import { createCanvasTexture } from '../../canvasTexture.js';

const DRAWING_ORDER = 1;
const PICTURE_SIZE = 128;
// Metres above the ground, over a raised arm.
const HEIGHT = 2.1;
// How big a sign is in metres near by, and the least in pixels from far away.
const SIZE = { metres: 0.75, leastPixels: 26 };
const FURTHEST = 320;
// Just in front of the end of the view, as a share of the depth.
const LAST_DEPTH = 0.9999;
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

// Keeps signs that stand beyond the end of the view in the picture.
function keepInView(shader) {
  shader.vertexShader = shader.vertexShader.replace(
    PROJECTION,
    `${PROJECTION}
    gl_Position.z = min(gl_Position.z, gl_Position.w * ${LAST_DEPTH});`
  );
}

// Signs above up to `count` waiting passengers. Trees, buildings and vehicles hide them (Soham's
// decision, 31 December 2026); the mini map shows where everybody waits.
export function createFareMarkers(count) {
  const material = new THREE.SpriteMaterial({
    map: createCanvasTexture(PICTURE_SIZE, PICTURE_SIZE, drawSign),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    fog: false
  });
  material.onBeforeCompile = keepInView;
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
      // The shader keeps them in the picture, but the renderer leaves out whatever is beyond the end of the view.
      sprite.frustumCulled = distance < camera.far;
      const least = SIZE.leastPixels * metresPerPixel * distance;
      sprite.scale.setScalar(Math.max(SIZE.metres, least));
    });
  }

  return { group, update, setVisible: (isVisible) => (group.visible = isVisible) };
}
