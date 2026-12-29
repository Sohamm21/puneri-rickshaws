import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { box, createInstances, mergeColoured } from '../../geometry.js';
import { createGlowPoints } from '../glowPoints.js';
import { LAMP_HEIGHT, placeLampLight, setLampLight } from '../lampLight.js';
import { pole } from './pole.js';

// How far the head of a lamp stands out from its post.
const HEAD_REACH = 2.1;
// Height of the head above the footpath. It hangs below the crowns of the trees.
const HEAD_Y = LAMP_HEIGHT - STREET.footpathHeight;
const GLOWS = [
  { colour: 0xffc070, size: 1.3, opacity: 1 },
  { colour: 0xff9a3c, size: 6, opacity: 0.8, isHalo: true, isAdded: true },
  { colour: 0xff9a3c, size: 16, opacity: 0.4, isHalo: true, isAdded: true }
];

// Silver post with the blue base and blue arm used along the road.
function createLamp() {
  const colours = {
    silver: 0xaab0b4,
    blue: 0x2468a8,
    streetLight: 0xffb05a
  };
  return mergeColoured(colours, [
    {
      silver: [pole([0, 1.5, 0], [0, HEAD_Y - 0.8, 0], 0.08, 0.06)],
      blue: [
        pole([0, 0, 0], [0, 1.5, 0], 0.11),
        pole([0, HEAD_Y - 0.9, 0], [0.7, HEAD_Y - 0.2, 0], 0.045),
        pole([0.7, HEAD_Y - 0.2, 0], [1.9, HEAD_Y, 0], 0.045)
      ],
      streetLight: [box(0.7, 0.1, 0.24, HEAD_REACH, HEAD_Y, 0)]
    }
  ]);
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
  const placements = lamps.map(({ x, z, yaw, side }) => ({
    x,
    y: STREET.footpathHeight,
    z,
    yaw: side === 'east' ? yaw + Math.PI : yaw
  }));
  const group = new THREE.Group();
  group.add(createInstances(createLamp(), placements));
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
