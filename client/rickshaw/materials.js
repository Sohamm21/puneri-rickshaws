import * as THREE from 'three';
import { glowAtNight } from '../world/nightfall.js';

function surface(color, roughness, options) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...options });
}

export function createRickshawMaterials() {
  const doubleSided = { side: THREE.DoubleSide };
  return {
    paint: surface(0x15171a, 0.3, doubleSided),
    hood: surface(0xe69500, 0.8, doubleSided),
    trim: surface(0x24262a, 0.7, doubleSided),
    seat: surface(0x6d1f1f, 0.6),
    chrome: surface(0xd0d3d6, 0.14, { metalness: 1 }),
    headlight: glowAtNight(surface(0xfff6d8, 0.2, { emissive: 0x6b5f3a }), 20),
    tailLight: glowAtNight(surface(0xc01818, 0.3, { emissive: 0x3a0000 }), 14),
    indicator: surface(0xff8a00, 0.3, { emissive: 0x3a1c00 }),
    glass: surface(0xbfd9e3, 0.05, {
      ...doubleSided,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    })
  };
}

export function createDriverMaterials() {
  return {
    shirt: surface(0xb08d57, 0.9),
    trousers: surface(0x5f4c30, 0.9),
    skin: surface(0x8d5a3a, 0.9),
    dark: surface(0x17120f, 0.9)
  };
}
