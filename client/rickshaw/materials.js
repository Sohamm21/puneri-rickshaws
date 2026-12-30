import * as THREE from 'three';
import { glowAtNight } from '../world/nightfall.js';
import { weatherMaterial } from '../world/weathering.js';
import { wearPaint } from '../wornPaint.js';
import { dustNearRoad } from './roadDust.js';

// A little dirt on the black body only. The hood stays plain.
const PAINT_WEAR = { grime: 0.18, splash: 0.2, bump: 0.003, movesWithObject: true };

function surface(color, roughness, options) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...options });
}

// Materials by the names that the parts of the rickshaw use.
export function createRickshawMaterials() {
  const doubleSided = { side: THREE.DoubleSide };
  return {
    paint: wearPaint(
      dustNearRoad(weatherMaterial(surface(0x101114, 0.17, doubleSided), PAINT_WEAR)),
      { isWhole: true }
    ),
    yellow: wearPaint(surface(0xf2a100, 0.32, doubleSided), { isWhole: true }),
    hood: surface(0x2b2d2f, 0.7, doubleSided),
    trim: surface(0x24262a, 0.7, doubleSided),
    seat: surface(0x6d1f1f, 0.6),
    chrome: surface(0xd0d3d6, 0.14, { metalness: 1 }),
    headlight: glowAtNight(surface(0xe4e6e2, 0.1, { emissive: 0x6b5f3a }), 20, 0.2),
    tailLight: glowAtNight(surface(0x8c0f10, 0.2, { emissive: 0x3a0000 }), 8),
    indicator: surface(0xff8a00, 0.3, { emissive: 0x3a1c00 }),
    glass: surface(0xbfd9e3, 0.05, {
      ...doubleSided,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    })
  };
}
