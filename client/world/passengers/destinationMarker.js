import * as THREE from 'three';
import { createCanvasTexture } from '../../canvasTexture.js';

const COLOUR = 0x5cf08a;
// The column starts below the ground, so that it never floats above a sloping road.
const COLUMN = { radius: 1.5, height: 26, below: 0.3, opacity: 0.55 };
const RING = { inner: 1.6, outer: 2, opacity: 0.85 };
// Metres from the kerb to where the rickshaw should stop, and the height above the tar.
const FROM_KERB = 2.3;
const LIFT = 0.05;
// Far away the column gets wider, so that it is never thinner than this share of the distance.
const LEAST_WIDTH = 0.006;

// Light that gets weaker towards the top.
function createGlowMaterial(opacity, map = null) {
  return new THREE.MeshBasicMaterial({
    color: COLOUR,
    map,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false
  });
}

// A column of light and a ring on the road, where the passenger on board wants to get off.
export function createDestinationMarker({ surfaceHeightAt }) {
  const fade = createCanvasTexture(4, 128, (context) => {
    const gradient = context.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 1)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 4, 128);
  });
  const { radius, height, below } = COLUMN;
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, 20, 1, true).translate(
      0,
      height / 2 - below,
      0
    ),
    createGlowMaterial(COLUMN.opacity, fade)
  );
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(RING.inner, RING.outer, 48).rotateX(-Math.PI / 2),
    createGlowMaterial(RING.opacity)
  );
  const group = new THREE.Group().add(column, ring);
  group.visible = false;

  // Lets the ring follow the road, which is higher in the middle and would hide a part of a flat one.
  function drapeRing() {
    const { position } = ring.geometry.attributes;
    const { x, y, z } = group.position;
    for (let i = 0; i < position.count; i++) {
      const ground = surfaceHeightAt(x + position.getX(i), z + position.getZ(i));
      position.setY(i, ground + LIFT - y);
    }
    position.needsUpdate = true;
    ring.geometry.computeBoundingSphere();
  }

  // Puts it on the road in front of a spot of kerbSpots.js, or takes it away for null.
  function show(spot) {
    group.visible = spot !== null;
    if (!spot) return;
    const x = spot.x - Math.sin(spot.yaw) * FROM_KERB;
    const z = spot.z - Math.cos(spot.yaw) * FROM_KERB;
    group.position.set(x, surfaceHeightAt(x, z) + LIFT, z);
    drapeRing();
  }

  // Call once per frame.
  function update(camera) {
    if (!group.visible) return;
    const distance = camera.position.distanceTo(group.position);
    const width = Math.max(1, (distance * LEAST_WIDTH) / radius);
    column.scale.set(width, 1, width);
  }

  return { group, show, update };
}
