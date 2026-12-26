import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { createRandom } from '../../../shared/random.js';

const SEED = 64;
const SEGMENTS = 10;
const OFFSET = 10.5;

function addWire(points, from, to, sag) {
  const pointAt = (i) => {
    const along = i / SEGMENTS;
    const position = from.clone().lerp(to, along);
    position.y -= 4 * along * (1 - along) * sag;
    return position;
  };
  for (let i = 0; i < SEGMENTS; i++) points.push(pointAt(i), pointAt(i + 1));
}

// Cable TV and internet wires slung over the road from roof to roof.
export function createWires(road) {
  const random = createRandom(SEED);
  const points = [];
  const anchor = (distance, offset) => {
    const { x, z } = road.at(distance, offset);
    return new THREE.Vector3(x, 8.5 + random() * 2.5, z);
  };
  for (
    let distance = STREET.startDistance;
    distance < STREET.endDistance;
    distance += 12 + random() * 16
  ) {
    const from = anchor(distance, -OFFSET);
    const slant = (random() - 0.5) * 30;
    addWire(points, from, anchor(distance + slant, OFFSET), 0.8 + random());
    addWire(points, from, anchor(distance + slant + 2, OFFSET), 0.8 + random());
  }
  return new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0x2a2c2e, transparent: true, opacity: 0.55 })
  );
}
