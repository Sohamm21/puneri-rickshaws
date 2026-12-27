import * as THREE from 'three';
import { getPlacementMatrix } from '../../geometry.js';
import { createGlowPoints } from '../glowPoints.js';

const MAX_LAMPS = 2;
const FRONT = { colour: 0xfff0cc, size: 1.7 };
const REAR = { colour: 0xff2a1c, size: 0.9 };

// The glow around the head and tail lamps of up to `count` vehicles, when it gets dark.
export function createDrivingLights(count) {
  const group = new THREE.Group();
  const ends = Object.entries({ front: FRONT, rear: REAR }).map(([end, look]) => {
    const places = Array.from({ length: count * MAX_LAMPS }, () => new THREE.Vector3());
    const glow = createGlowPoints({ count: places.length, ...look });
    group.add(glow.points);
    return { end, places, glow };
  });
  let isOn = false;

  function setNightfall(amount) {
    isOn = amount > 0;
    group.visible = isOn;
    for (const { glow } of ends) glow.setStrength(amount);
  }

  // `driving` lists the vehicles on the road as { place, lights }, where `place` is how the
  // vehicle is drawn and `lights` are the { front, rear } lamps of its model.
  function update(driving) {
    if (!isOn) return;
    for (const { end, places, glow } of ends) {
      let drawn = 0;
      for (const { place, lights } of driving) {
        const matrix = getPlacementMatrix(place);
        for (const lamp of lights[end])
          places[drawn++].fromArray(lamp).applyMatrix4(matrix);
      }
      glow.show(places, drawn);
    }
  }

  setNightfall(0);
  return { group, update, setNightfall };
}
