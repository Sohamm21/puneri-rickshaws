import * as THREE from 'three';
import { createPaintedWheel, createTyre } from '../street/carWheels.js';
import { markWheel } from './rollingWheels.js';
import { AXLES, RIM, TEMPO, WHEEL_RADIUS, WHEEL_X } from './tempoShape.js';

const SIDES = [-1, 1];
// The tyres are narrower than those of a car.
const TYRE_WIDTH = 0.8;
// Pieces round a wheel: some for each hole and each gap.
const SEGMENTS = { near: 32, middle: 16 };
// How the steel bends in towards the hub, as [share of its radius, metres out].
const DISH = {
  near: [
    [1, 0.078],
    [0.95, 0.08],
    [0.88, 0.05],
    [0.76, 0.034],
    [0.5, 0.046],
    [0.3, 0.05],
    [0.25, 0.074],
    [0, 0.078]
  ],
  middle: [
    [1, 0.078],
    [0.86, 0.04],
    [0, 0.055]
  ]
};

// One wheel facing +z: a tyre with round shoulders and a steel rim whose holes are in the picture.
function createWheel(detail) {
  if (detail === 'far') {
    return { tyre: [new THREE.CircleGeometry(WHEEL_RADIUS, 8).translate(0, 0, 0.078)] };
  }
  const isNear = detail === 'near';
  return {
    tyre: [createTyre(WHEEL_RADIUS, isNear, RIM.share).scale(1, 1, TYRE_WIDTH)],
    rim: [
      createPaintedWheel(WHEEL_RADIUS * RIM.share, {
        rings: DISH[detail],
        segments: SEGMENTS[detail],
        repeats: RIM.holes,
        picture: RIM,
        atlas: TEMPO.atlas
      })
    ]
  };
}

// All four wheels, as parts by the name of their finish.
export function createTempoWheels(detail) {
  return SIDES.flatMap((side) =>
    AXLES.map((z) => {
      const wheel = createWheel(detail);
      for (const geometry of Object.values(wheel).flat()) {
        geometry.rotateY((side * Math.PI) / 2).translate(side * WHEEL_X, WHEEL_RADIUS, z);
        markWheel(geometry, WHEEL_RADIUS, z);
      }
      return wheel;
    })
  );
}
