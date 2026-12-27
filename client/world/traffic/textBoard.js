import * as THREE from 'three';
import { createCanvasTexture } from '../../canvasTexture.js';
import { drawText } from '../street/signAtlas.js';

const HEIGHT = 96;

// Painted words on a vehicle, facing the way it goes or the traffic behind it.
export function createTextBoard({
  text,
  width,
  height,
  colour,
  background,
  place,
  isFacingBack
}) {
  const canvasWidth = Math.round((HEIGHT * width) / height);
  const map = createCanvasTexture(canvasWidth, HEIGHT, (context) => {
    context.fillStyle = background;
    context.fillRect(0, 0, canvasWidth, HEIGHT);
    drawText(context, text, {
      x: canvasWidth / 2,
      y: HEIGHT / 2,
      size: HEIGHT * 0.62,
      maxWidth: canvasWidth * 0.92,
      colour
    });
  });
  map.anisotropy = 4;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height)
      .rotateY(isFacingBack ? 0 : Math.PI)
      .translate(...place),
    new THREE.MeshStandardMaterial({ map, roughness: 0.8 })
  );
}
