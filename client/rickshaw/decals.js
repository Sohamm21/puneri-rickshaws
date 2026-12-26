import * as THREE from 'three';
import { createCanvasTexture } from '../canvasTexture.js';

export function createNumberPlate(number) {
  const map = createCanvasTexture(256, 64, (context) => {
    context.fillStyle = '#f5c400';
    context.fillRect(0, 0, 256, 64);
    context.strokeRect(3, 3, 250, 58);
    context.fillStyle = '#111';
    context.font = 'bold 36px Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(number, 128, 34, 236);
  });
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.44, 0.11),
    new THREE.MeshStandardMaterial({ map, roughness: 0.6 })
  );
  plate.position.set(0, 0.72, 1.315);
  return plate;
}
