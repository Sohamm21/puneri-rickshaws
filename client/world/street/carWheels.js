import * as THREE from 'three';
import { connectRows, createMesh } from './carBuild.js';
import { WHEEL_PICTURE, WHEEL_SPOKES } from './carWheelPaint.js';
import { markWheel } from '../traffic/rollingWheels.js';

const SIDES = [-1, 1];
const TRACK_HALF_WIDTH = 0.7;
const HOLES = 8;
// Share of the wheel that is metal, inside the tyre.
const RIM = 0.7;
// Pieces round a wheel. Every half spoke needs the same number of them.
const SEGMENTS = { near: 30, middle: 20 };
// How an alloy wheel bends in towards its middle, as [share of its radius, metres out].
const DISH = {
  near: [
    [1, 0.1],
    [0.93, 0.084],
    [0.6, 0.074],
    [0.24, 0.088],
    [0, 0.09]
  ],
  middle: [
    [1, 0.1],
    [0, 0.088]
  ]
};

// Shape turned around the axle from [radius, distance out] points, facing +z.
function turn(points, segments) {
  return new THREE.LatheGeometry(
    points.map(([radius, out]) => new THREE.Vector2(radius, out)),
    segments
  ).rotateX(Math.PI / 2);
}

// The metal of a wheel, `radius` metres wide and facing +z. `rings` are how it bends towards its middle, like DISH.
// Its picture holds a slice of it, half as wide as the part that repeats `repeats` times round the wheel.
export function createPaintedWheel(radius, { rings, segments, repeats, picture, atlas }) {
  const { slice, radius: painted } = picture;
  const points = [];
  const uvs = [];
  for (const [size, out] of rings) {
    for (let i = 0; i <= segments; i++) {
      const parts = (i / segments) * repeats;
      const angle = (i / segments) * Math.PI * 2;
      const share = size * radius;
      points.push([Math.sin(angle) * share, Math.cos(angle) * share, out]);
      // From one end of the slice to the other, and back again.
      const across = 1 - Math.abs(1 - (parts % 1) * 2);
      uvs.push(atlas.getUv('wheel', across * slice, size * painted));
    }
  }
  return createMesh(points, connectRows(rings.length, segments + 1), uvs);
}

// Alloy wheel, facing +z. Its spokes are in the picture of the car, which `atlas` finds places in.
function createAlloyWheel(radius, isNear, atlas) {
  const wheel = createPaintedWheel(radius * RIM, {
    rings: isNear ? DISH.near : DISH.middle,
    segments: isNear ? SEGMENTS.near : SEGMENTS.middle,
    repeats: WHEEL_SPOKES,
    picture: WHEEL_PICTURE,
    atlas
  });
  return { rim: [wheel] };
}

// Silver cover with a ring of holes over a plain steel wheel, facing +z.
function createSteelWheel(radius, isNear) {
  const cover = new THREE.CircleGeometry(radius * RIM, isNear ? 24 : 12);
  const holes = Array.from({ length: isNear ? HOLES : 0 }, (_, i) => {
    const angle = (i / HOLES) * Math.PI * 2;
    return new THREE.CircleGeometry(radius * 0.085, 8).translate(
      Math.cos(angle) * radius * 0.48,
      Math.sin(angle) * radius * 0.48,
      0.094
    );
  });
  return {
    rim: [
      cover.translate(0, 0, 0.088),
      new THREE.CircleGeometry(radius * 0.2, 10).translate(0, 0, 0.1)
    ],
    dark: [
      new THREE.RingGeometry(radius * 0.2, radius * 0.25, 12).translate(0, 0, 0.094),
      ...holes
    ]
  };
}

// Rubber around the wheel, with rounded shoulders. `rim` is the share of the wheel that is metal.
export function createTyre(radius, isNear, rim = RIM) {
  const inner = [radius * rim, 0.092];
  const shoulder = [radius * 0.94, 0.1];
  const tread = [radius, isNear ? 0.075 : 0.085];
  const half = isNear ? [inner, shoulder, tread] : [inner, tread];
  // The side towards the middle of the car is never seen.
  return turn(
    [[radius, -0.1], ...half.toReversed()],
    isNear ? SEGMENTS.near : SEGMENTS.middle
  );
}

// All four wheels, with the front ones turned by `steering` radians. `atlas` is that of the car's picture.
export function createWheels(
  { axles, wheelRadius },
  { steering, isSteel, isNear, atlas }
) {
  return SIDES.flatMap((side) =>
    axles.map((z, i) => {
      const create = isSteel ? createSteelWheel : createAlloyWheel;
      const wheel = {
        tyre: [createTyre(wheelRadius, isNear)],
        ...create(wheelRadius, isNear, atlas)
      };
      for (const geometry of Object.values(wheel).flat()) {
        geometry
          .rotateY((side * Math.PI) / 2 + (i === 0 ? steering : 0))
          .translate(side * TRACK_HALF_WIDTH, wheelRadius, z);
        markWheel(geometry, wheelRadius, z);
      }
      return wheel;
    })
  );
}

// Dark drums that pass for both wheels of an axle from far away.
export function createDistantWheels({ axles, wheelRadius }) {
  return axles.map((z) =>
    new THREE.CylinderGeometry(wheelRadius, wheelRadius, 1.66, 7)
      .rotateZ(Math.PI / 2)
      .translate(0, wheelRadius, z)
  );
}
