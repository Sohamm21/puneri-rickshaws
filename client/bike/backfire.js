import * as THREE from 'three';
import { BACKFIRE } from '../../shared/config.js';
import { createCanvasTexture } from '../canvasTexture.js';
import { createGlowPoints } from '../world/glowPoints.js';
import { createSilencerSleeve } from './engine.js';
import { SILENCER_END } from './measures.js';

// Metres, and seconds that the flame is to be seen.
const FLAME = { length: 0.95, width: 0.42, time: 0.2 };
const FLASH = { size: 1.1, colour: 0xffa040 };
const HOT_COLOUR = 0xff3a10;
const HOTTEST = 0.9;
const PICTURE = { width: 128, height: 64 };
// The fire as seen from behind, metres across.
const BURST = { size: 0.62, picture: 128, spikes: 11 };
// After the smoke, which would cover it.
const DRAWING_ORDER = 2;

// A tongue of fire that starts on the left, white inside and orange at its tip.
function drawFlame(context) {
  const { width, height } = PICTURE;
  const middle = height / 2;
  const tongues = [
    { reach: 1, half: 0.46, colour: 'rgba(255, 84, 16, 0.9)' },
    { reach: 0.74, half: 0.32, colour: 'rgba(255, 168, 48, 1)' },
    { reach: 0.45, half: 0.18, colour: 'rgba(255, 246, 214, 1)' }
  ];
  context.filter = 'blur(3px)';
  for (const { reach, half, colour } of tongues) {
    const tip = 6 + (width - 14) * reach;
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(6, middle);
    context.bezierCurveTo(
      tip * 0.2,
      middle - height * half,
      tip * 0.6,
      middle - 6,
      tip,
      middle
    );
    context.bezierCurveTo(
      tip * 0.6,
      middle + 6,
      tip * 0.2,
      middle + height * half,
      6,
      middle
    );
    context.fill();
  }
}

// The same fire from behind: a ragged star, white in the middle.
function drawBurst(context) {
  const middle = BURST.picture / 2;
  const layers = [
    { reach: 0.94, colour: 'rgba(255, 84, 16, 0.85)' },
    { reach: 0.68, colour: 'rgba(255, 168, 48, 1)' },
    { reach: 0.4, colour: 'rgba(255, 246, 214, 1)' }
  ];
  context.filter = 'blur(5px)';
  for (const { reach, colour } of layers) {
    context.fillStyle = colour;
    context.beginPath();
    for (let i = 0; i < BURST.spikes * 2; i++) {
      const angle = (i / BURST.spikes) * Math.PI;
      // Every second point lies further in, and no two spikes are as long.
      const share = i % 2 === 0 ? 0.72 + 0.28 * Math.sin(i * 2.7) ** 2 : 0.52;
      const radius = middle * reach * share;
      context.lineTo(
        middle + Math.cos(angle) * radius,
        middle + Math.sin(angle) * radius
      );
    }
    context.fill();
  }
}

// Something burning with the `picture`, which nothing lights.
function createFireMaterial(picture) {
  return new THREE.MeshBasicMaterial({
    map: picture,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false
  });
}

// Two crossed pictures of the flame that point backwards from the end of the pipe, and one across them.
function createFlame() {
  const material = createFireMaterial(
    createCanvasTexture(PICTURE.width, PICTURE.height, drawFlame)
  );
  const burst = new THREE.Mesh(
    new THREE.PlaneGeometry(BURST.size, BURST.size).translate(0, 0, 0.12),
    createFireMaterial(createCanvasTexture(BURST.picture, BURST.picture, drawBurst))
  );
  const plane = new THREE.PlaneGeometry(FLAME.length, FLAME.width)
    .translate(FLAME.length / 2, 0, 0)
    .rotateY(-Math.PI / 2);
  const flame = new THREE.Group().add(
    new THREE.Mesh(plane, material),
    new THREE.Mesh(plane.clone().rotateZ(Math.PI / 2), material),
    burst
  );
  for (const mesh of flame.children) mesh.renderOrder = DRAWING_ORDER;
  flame.rotation.x = -SILENCER_END.rise;
  return flame;
}

// What a bang looks like at the silencer: the flame, and the metal that glows while it is hot. Add `group` to
// what the silencer is fixed to.
export function createBackfire() {
  const flame = createFlame();
  const flash = createGlowPoints({
    count: 1,
    colour: FLASH.colour,
    size: FLASH.size,
    isAdded: true
  });
  flash.show([{ x: 0, y: 0, z: 0.05 }]);
  const fire = new THREE.Group().add(flame, flash.points);
  const { x, y, z } = SILENCER_END;
  fire.position.set(x, y, z);
  const glowing = new THREE.MeshBasicMaterial({
    color: HOT_COLOUR,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    fog: false
  });
  const sleeve = new THREE.Mesh(createSilencerSleeve(), glowing);
  const group = new THREE.Group().add(fire, sleeve);
  group.name = 'backfire';
  let left = 0;

  function bang() {
    left = FLAME.time;
    // No two flames are alike.
    flame.rotation.z = Math.random() * Math.PI;
    flame.scale.setScalar(0.8 + Math.random() * 0.4);
  }

  // `heat` is that of silencer.js.
  function update(heat, dt) {
    fire.visible = left > 0;
    if (left > 0) {
      const share = left / FLAME.time;
      flame.scale.z = 0.5 + 0.7 * Math.sin(share * Math.PI);
      flash.setStrength(share);
    }
    left -= dt;
    // Metal only glows once it is really hot.
    const glow = Math.max(0, heat - BACKFIRE.glowsFrom) / (1 - BACKFIRE.glowsFrom);
    sleeve.visible = glow > 0;
    glowing.opacity = glow * HOTTEST;
  }

  update(0, 0);
  return { group, bang, update };
}
