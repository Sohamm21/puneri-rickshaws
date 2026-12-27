// Outlines of the ordinary cars seen on Indian streets, in metres, nose towards -z. None copies a
// real model. `plan` is the half width and `deck` the height below the windows, both along z.
export const CAR_SHAPES = {
  hatchback: {
    front: -1.84,
    rear: 1.84,
    axles: [-1.18, 1.2],
    wheelRadius: 0.29,
    tailLean: 0.12,
    plan: [
      [-1.84, 0.7],
      [-1.4, 0.8],
      [-0.9, 0.82],
      [1.1, 0.82],
      [1.5, 0.8],
      [1.84, 0.74]
    ],
    deck: [
      [-1.84, 0.74],
      [-1.5, 0.85],
      [-1.02, 0.94],
      [0, 0.95],
      [1.84, 0.94]
    ],
    windows: { front: -1.02, rear: 1.72, y: 0.94 },
    roof: { front: -0.34, rear: 1.4, y: 1.5 },
    grille: { halfWidth: 0.34, y: [0.56, 0.63] },
    headlamp: { x: [0.42, 0.7], y: [0.57, 0.71] },
    tailLamp: { x: [0.52, 0.72], y: [0.66, 0.92] },
    bumperTop: 0.52
  },
  sedan: {
    front: -1.92,
    rear: 1.92,
    axles: [-1.24, 1.2],
    wheelRadius: 0.29,
    tailLean: 0.3,
    plan: [
      [-1.92, 0.7],
      [-1.45, 0.8],
      [-0.9, 0.82],
      [1.1, 0.82],
      [1.55, 0.79],
      [1.92, 0.73]
    ],
    deck: [
      [-1.92, 0.72],
      [-1.55, 0.83],
      [-1.06, 0.92],
      [0, 0.93],
      [1.45, 1.0],
      [1.92, 0.98]
    ],
    windows: { front: -1.06, rear: 1.4, y: 0.92 },
    roof: { front: -0.36, rear: 0.82, y: 1.46 },
    grille: { halfWidth: 0.38, y: [0.52, 0.62] },
    headlamp: { x: [0.44, 0.7], y: [0.56, 0.69] },
    tailLamp: { x: [0.4, 0.72], y: [0.72, 0.87] },
    bumperTop: 0.52
  },
  // The small white saloon that most city taxis are: tall and round, with a stubby boot. Its nose
  // and tail are in taxiDetails.js.
  taxi: {
    front: -1.9,
    rear: 1.88,
    axles: [-1.2, 1.2],
    wheelRadius: 0.29,
    tailLean: 0.2,
    plan: [
      [-1.9, 0.7],
      [-1.45, 0.8],
      [-0.9, 0.82],
      [1.1, 0.82],
      [1.5, 0.8],
      [1.88, 0.74]
    ],
    deck: [
      [-1.9, 0.77],
      [-1.55, 0.88],
      [-1.08, 0.96],
      [0, 0.96],
      [1.35, 1.03],
      [1.88, 1.0]
    ],
    windows: { front: -1.08, rear: 1.42, y: 0.95 },
    roof: { front: -0.38, rear: 0.86, y: 1.52 },
    isTaxi: true
  },
  suv: {
    front: -1.9,
    rear: 1.9,
    axles: [-1.2, 1.22],
    wheelRadius: 0.33,
    tailLean: 0.08,
    plan: [
      [-1.9, 0.74],
      [-1.45, 0.82],
      [-0.9, 0.83],
      [1.1, 0.83],
      [1.5, 0.82],
      [1.9, 0.77]
    ],
    deck: [
      [-1.9, 0.88],
      [-1.55, 0.99],
      [-1.02, 1.06],
      [0, 1.07],
      [1.9, 1.06]
    ],
    windows: { front: -1.02, rear: 1.82, y: 1.06 },
    roof: { front: -0.4, rear: 1.6, y: 1.64 },
    grille: { halfWidth: 0.38, y: [0.62, 0.78] },
    headlamp: { x: [0.46, 0.73], y: [0.66, 0.79] },
    tailLamp: { x: [0.54, 0.74], y: [0.76, 1.02] },
    bumperTop: 0.56,
    hasRoofRails: true
  }
};
