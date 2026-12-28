import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GRIP, JOINTS } from '../client/world/street/bodyShape.js';
import { createCloseHand } from '../client/world/street/closeHand.js';

const BAR_RADIUS = 0.0215;

// All points of a hand.
function getPoints({ attributes: { position } }) {
  return Array.from({ length: position.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(position, i)
  );
}

describe('hands seen from close by', () => {
  it('close round the bar without going into it', () => {
    for (const side of [-1, 1]) {
      const nearest = Math.min(
        ...getPoints(createCloseHand(side)).map(({ y, z }) =>
          Math.hypot(y - JOINTS.wrist.y + GRIP.down, z - JOINTS.wrist.z - GRIP.back)
        )
      );
      expect(nearest).toBeGreaterThan(BAR_RADIUS - 0.002);
      expect(nearest).toBeLessThan(BAR_RADIUS + 0.004);
    }
  });

  it('have their skin facing outwards on both sides', () => {
    for (const side of [-1, 1]) {
      const { attributes, index } = createCloseHand(side);
      const corner = new THREE.Vector3();
      const [first, second, third] = [0, 1, 2].map(() => new THREE.Vector3());
      const middle = new THREE.Vector3(side * JOINTS.wrist.x, 0.78, 0);
      let volume = 0;
      for (let i = 0; i < index.count; i += 3) {
        [first, second, third].forEach((point, offset) =>
          point
            .fromBufferAttribute(attributes.position, index.getX(i + offset))
            .sub(middle)
        );
        volume += corner.crossVectors(second, third).dot(first) / 6;
      }
      expect(volume).toBeGreaterThan(0.0001);
    }
  });

  it('only move the thumb to press something', () => {
    const tip = new THREE.Vector3(-0.11, 0.78, 0);
    const resting = createCloseHand(-1);
    const pressing = createCloseHand(-1, tip.toArray());
    expect(pressing.index.array).toEqual(resting.index.array);
    const pressed = getPoints(pressing);
    expect(Math.min(...pressed.map((point) => point.distanceTo(tip)))).toBeLessThan(0.01);
    const moved = getPoints(resting).filter(
      (point, i) => point.distanceTo(pressed[i]) > 0.001
    );
    expect(moved.length).toBeGreaterThan(100);
    // Fingers are on the other side of the bar.
    const barY = JOINTS.wrist.y - GRIP.down;
    expect(moved.every(({ y }) => y > barY - 0.005)).toBe(true);
  });
});
