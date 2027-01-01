import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paintPlain } from './cloth.js';

// How high the ankle is above the sole.
const HEIGHT = 0.085;

// A foot with the sole and the strap of a sandal, below the `ankle` [x, y, z] of a `side`. `skin` and `sandal` are colours.
export function createFoot(side, ankle, { skin, sandal }) {
  const [x, y, z] = [ankle[0] * side, ankle[1] - HEIGHT, ankle[2] - 0.05];
  const sole = new THREE.SphereGeometry(1, 24, 12)
    .scale(0.044, 0.012, 0.115)
    .translate(x, y + 0.012, z - 0.005);
  const foot = new THREE.SphereGeometry(1, 24, 16)
    .scale(0.036, 0.03, 0.1)
    .translate(x, y + 0.036, z);
  const strap = new THREE.TorusGeometry(0.034, 0.006, 8, 24, Math.PI)
    .scale(1.12, 1, 2.6)
    .translate(x, y + 0.031, z - 0.03);
  return mergeGeometries([
    paintPlain(sole, sandal),
    paintPlain(foot, skin),
    paintPlain(strap, sandal)
  ]);
}
