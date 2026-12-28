import * as THREE from 'three';
import { box, mergeColoured } from '../../geometry.js';
import { createLanePatiTexture } from './lanePatiPicture.js';
import { pole } from '../../world/street/pole.js';

const BOARD = { width: 3.2, height: 2.1, depth: 0.03, bottom: 1.7 };
const POLE_ABOVE = 0.16;

// A banner on a rusty pipe that asks drivers to slow down. `place` is from shared/maps/fcRoad/lanePati.js.
export function createLanePati({ x, z, yaw }) {
  const { width, height, depth, bottom } = BOARD;
  const middle = bottom + height / 2;
  const group = mergeColoured({ pipe: 0x6b4a38, back: 0xbdb9b0 }, [
    {
      pipe: [pole([0, 0, -0.05], [0, bottom + height + POLE_ABOVE, -0.05], 0.035)],
      back: [box(width, height, depth, 0, middle, 0)]
    }
  ]);
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height).translate(0, middle, depth / 2 + 0.006),
    new THREE.MeshStandardMaterial({
      map: createLanePatiTexture(width / height),
      roughness: 0.7
    })
  );
  group.add(banner);
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  return group;
}
