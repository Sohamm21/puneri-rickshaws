import * as THREE from 'three';
import { createCanvasTexture } from '../canvasTexture.js';

const SIZE = 128;
// Into how many parts a shadow is divided, so that it can bend over the edge of the tar.
const PARTS = { across: 10, along: 4 };
// Metres above the ground, higher than the paint on the road.
export const DRAPED_LIFT = 0.045;

// The material of a soft dark patch on the ground, `strength` from 0 to 1 dark in the middle.
export function createPatchMaterial(strength) {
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
  return new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    // Or the grain and the curve of the road would cut pieces out of it.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8
  });
}

// Soft dark patch under a vehicle, which grounds it below its real sun shadow.
export function createContactShadow(width, length, { y = 0.02, strength = 0.35 } = {}) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, length, PARTS.across, PARTS.along)
      .rotateX(-Math.PI / 2)
      .translate(0, y, 0),
    createPatchMaterial(strength)
  );
}

// Lays a shadow over the ground below a vehicle that is drawn at `state` { x, y, z, yaw, crossfall }.
// Without `surfaceHeightAt` in it, as for the other players, the shadow stays flat.
export function drapeShadow(shadow, { x, y, z, yaw, crossfall = 0, surfaceHeightAt }) {
  if (!surfaceHeightAt) return;
  // The ground does not lean with the vehicle.
  shadow.rotation.z = -crossfall;
  const { position } = shadow.geometry.attributes;
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  for (let i = 0; i < position.count; i++) {
    const [right, back] = [position.getX(i), position.getZ(i)];
    const ground = surfaceHeightAt(
      x + cos * right + sin * back,
      z - sin * right + cos * back
    );
    position.setY(i, ground - y + DRAPED_LIFT);
  }
  position.needsUpdate = true;
}
