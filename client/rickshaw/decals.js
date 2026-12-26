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

// Soft contact shadow that grounds the rickshaw under its real sun shadow.
export function createGroundShadow() {
  const map = createCanvasTexture(128, 128, (context) => {
    const gradient = context.createRadialGradient(64, 64, 20, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(0,0,0,0.35)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 3.5).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  );
  shadow.position.y = 0.02;
  return shadow;
}
