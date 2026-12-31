import * as THREE from 'three';
import { useFinishes } from '../finishes.js';
import { glowAtNight } from '../world/nightfall.js';
import { weatherMaterial } from '../world/weathering.js';
import { wearPaint } from '../wornPaint.js';
import { dustNearRoad } from './roadDust.js';

// A little dirt on the black body only. The hood stays plain.
const PAINT_WEAR = { grime: 0.18, splash: 0.2, bump: 0.003, movesWithObject: true };

// Everything that is one mesh with its paint baked in, by the names that the parts of the rickshaw use. A `finish` is
// [roughness, metalness, glow] as in finishes.js.
export const FITTINGS = {
  yellow: { colour: 0xf2a100, finish: [0.32, 0] },
  hood: { colour: 0x2b2d2f, finish: [0.7, 0] },
  trim: { colour: 0x24262a, finish: [0.7, 0] },
  seat: { colour: 0x6d1f1f, finish: [0.6, 0] },
  chrome: { colour: 0xd0d3d6, finish: [0.14, 1] },
  // It glows so little that it is the same by day.
  indicator: { colour: 0xff8a00, finish: [0.3, 0, 0.042] }
};

function surface(color, roughness, options) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...options });
}

// The material of everything that has its paint baked in. With `isDusty` it has road dust near the ground. Both kinds
// share a shader.
export function createBakedMaterial({ isDusty = true } = {}) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide
  });
  return wearPaint(dustNearRoad(useFinishes(material), isDusty ? undefined : 0));
}

// The material of the FITTINGS.
export const createFittingsMaterial = () => createBakedMaterial({ isDusty: false });

// Materials by the names that the parts of the rickshaw use, and `fittings` for all of the FITTINGS.
export function createRickshawMaterials() {
  return {
    paint: wearPaint(
      dustNearRoad(
        weatherMaterial(surface(0x101114, 0.17, { side: THREE.DoubleSide }), PAINT_WEAR)
      ),
      { isWhole: true }
    ),
    fittings: createFittingsMaterial(),
    headlight: glowAtNight(surface(0xe4e6e2, 0.1, { emissive: 0x6b5f3a }), 20, 0.2),
    tailLight: glowAtNight(surface(0x8c0f10, 0.2, { emissive: 0x3a0000 }), 8),
    // The panes have both of their sides in the shape, see pieces.js.
    glass: surface(0xbfd9e3, 0.05, {
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    })
  };
}
