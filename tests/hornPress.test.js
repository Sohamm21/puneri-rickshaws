import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getHornTouch, HANDLEBAR } from '../client/rickshaw/handlebar.js';
import { createDriver } from '../client/rickshaw/driver.js';
import { createHornPress } from '../client/rickshaw/hornPress.js';

const FRAME = 1 / 60;

// How near the driver's body comes to the place where the horn button is pressed, in metres.
function getGap(thumb, turn) {
  const driver = createDriver();
  driver.setHold(HANDLEBAR, turn);
  driver.setThumb(thumb);
  driver.root.updateMatrixWorld(true);
  const body = driver.root.children[0];
  body.skeleton.update();
  const button = getHornTouch()
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), turn)
    .add(new THREE.Vector3(0, HANDLEBAR.y, HANDLEBAR.z));
  const point = new THREE.Vector3();
  let nearest = Infinity;
  for (let i = 0; i < body.geometry.attributes.position.count; i++) {
    body.getVertexPosition(i, point).applyMatrix4(body.matrixWorld);
    nearest = Math.min(nearest, point.distanceTo(button));
  }
  return nearest;
}

describe('horn button', () => {
  it('is touched by the thumb, also in a turn', () => {
    expect(getGap(0, 0)).toBeGreaterThan(0.03);
    expect(getGap(1, 0)).toBeLessThan(0.012);
    expect(getGap(1, HANDLEBAR.turn)).toBeLessThan(0.012);
    expect(getGap(1, -HANDLEBAR.turn)).toBeLessThan(0.012);
  });

  it('goes in after the thumb is there, and comes out again', () => {
    const horn = createHornPress();
    expect(horn.update(FRAME)).toEqual({ reach: 0, press: 0 });
    horn.start();
    const first = horn.update(FRAME);
    expect(first.reach).toBeGreaterThan(0);
    expect(first.press).toBe(0);
    for (let i = 0; i < 9; i++) horn.update(FRAME);
    expect(horn.update(FRAME)).toEqual({ reach: 1, press: 1 });
    for (let i = 0; i < 30; i++) horn.update(FRAME);
    expect(horn.update(FRAME)).toEqual({ reach: 0, press: 0 });
  });
});
