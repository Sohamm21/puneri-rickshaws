import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { box, createInstances, mergeColoured } from '../../geometry.js';
import { createGlowPoints } from '../glowPoints.js';
import { LAMP_HEIGHT, placeLampLight, setLampLight } from '../lampLight.js';
import { pole } from './pole.js';
import { drawText } from './signAtlas.js';
import { createVariants } from './variants.js';

const BANNER_COLOURS = ['#d9601a', '#4b2a7c'];
// How far the head of a lamp stands out from its post.
const HEAD_REACH = 2.1;
// Height of the head above the footpath. It hangs below the crowns of the trees.
const HEAD_Y = LAMP_HEIGHT - STREET.footpathHeight;
const GLOWS = [
  { colour: 0xffc070, size: 1.3, opacity: 1 },
  { colour: 0xff9a3c, size: 6, opacity: 0.8, isHalo: true, isAdded: true },
  { colour: 0xff9a3c, size: 16, opacity: 0.4, isHalo: true, isAdded: true }
];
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
    streetLight: 0xffb05a
  };
  const lamp = mergeColoured(colours, [
    {
      silver: [pole([0, 1.5, 0], [0, HEAD_Y - 0.8, 0], 0.08, 0.06)],
      blue: [
        pole([0, 0, 0], [0, 1.5, 0], 0.11),
        pole([0, HEAD_Y - 0.9, 0], [0.7, HEAD_Y - 0.2, 0], 0.045),
        pole([0.7, HEAD_Y - 0.2, 0], [1.9, HEAD_Y, 0], 0.045),
        ...[-1, 1].map((side) =>
          pole(
            [0.05, BANNER.y + (side * BANNER.height) / 2, 0],
            [0.95, BANNER.y + (side * BANNER.height) / 2, 0],
            0.02
          )
        )
      ],
      streetLight: [box(0.7, 0.1, 0.24, HEAD_REACH, HEAD_Y, 0)]
    }
  ]);
  lamp.add(createBanner(bannerColour));
  return lamp;
}

// Where the head of a lamp is in the world.
function findHead({ x, z, yaw }) {
  return {
    x: x + Math.cos(yaw) * HEAD_REACH,
    y: LAMP_HEIGHT - 0.1,
    z: z - Math.sin(yaw) * HEAD_REACH
  };
}

// All street lamps, with the light they give when it is dark. `heads` are the places that it comes
// from.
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
  const heads = placements.map(findHead);
  placeLampLight(heads);
  const glows = GLOWS.map(({ opacity, ...look }) => {
    const { points, show, setStrength } = createGlowPoints({
      count: heads.length,
      ...look
    });
    show(heads);
    group.add(points);
    return { points, setStrength, opacity };
  });

  function setNightfall(amount) {
    const level = setLampLight(amount);
    for (const { points, setStrength, opacity } of glows) {
      points.visible = level > 0;
      setStrength(level * opacity);
    }
  }

  setNightfall(0);
  return { group, heads, setNightfall };
}
