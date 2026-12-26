import * as THREE from 'three';
import { createCanvasTexture } from '../canvasTexture.js';

const SIZE = 128;

// Soft dark patch under a vehicle, which grounds it below its real sun shadow.
export function createContactShadow(width, length, { y = 0.02, strength = 0.35 } = {}) {
  const map = createCanvasTexture(SIZE, SIZE, (context) => {
    const middle = SIZE / 2;
    const gradient = context.createRadialGradient(
      middle,
      middle,
      SIZE * 0.16,
      middle,
      middle,
      middle
    );
    gradient.addColorStop(0, `rgba(0,0,0,${strength})`);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, SIZE, SIZE);
  });
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2).translate(0, y, 0),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  );
}
