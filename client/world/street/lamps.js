import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { box, createInstances, mergeColoured } from '../../geometry.js';
import { pole } from './pole.js';
import { drawText } from './signAtlas.js';
import { createVariants } from './variants.js';

const BANNER_COLOURS = ['#d9601a', '#4b2a7c'];
const BANNER = { width: 0.8, height: 2.1, y: 4.5 };

function createBanner(colour) {
  const map = createCanvasTexture(128, 336, (context) => {
    context.fillStyle = colour;
    context.fillRect(0, 0, 128, 336);
    context.translate(64, 168);
    context.rotate(-Math.PI / 2);
    drawText(context, 'पुणे', { x: 0, y: 0, size: 92, maxWidth: 300, colour: '#ffffff' });
  });
  const { width, height, y } = BANNER;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height).translate(0.1 + width / 2, y, 0),
    new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide })
  );
}

// Silver post with the blue base and blue arm used along the road.
function createLamp(bannerColour) {
  const colours = {
    silver: 0xaab0b4,
    blue: 0x2468a8,
    light: 0xf3efe0
  };
  const lamp = mergeColoured(colours, [
    {
      silver: [pole([0, 1.5, 0], [0, 7.6, 0], 0.08, 0.06)],
      blue: [
        pole([0, 0, 0], [0, 1.5, 0], 0.11),
        pole([0, 7.5, 0], [0.7, 8.2, 0], 0.045),
        pole([0.7, 8.2, 0], [1.9, 8.4, 0], 0.045),
        ...[-1, 1].map((side) =>
          pole(
            [0.05, BANNER.y + (side * BANNER.height) / 2, 0],
            [0.95, BANNER.y + (side * BANNER.height) / 2, 0],
            0.02
          )
        )
      ],
      light: [box(0.7, 0.1, 0.24, 2.1, 8.4, 0)]
    }
  ]);
  lamp.add(createBanner(bannerColour));
  return lamp;
}

export function createLamps(lamps) {
  const placements = lamps.map(({ x, z, yaw, side, variant }) => ({
    x,
    y: STREET.footpathHeight,
    z,
    yaw: side === 'east' ? yaw + Math.PI : yaw,
    variant
  }));
  const group = new THREE.Group();
  group.add(
    ...createVariants(BANNER_COLOURS, placements, (colour, chosen) =>
      createInstances(createLamp(colour), chosen)
    )
  );
  return group;
}
