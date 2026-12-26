import * as THREE from 'three';
import { box, createInstances, mergeColoured, sideProfile } from '../../geometry.js';
import { pole } from './pole.js';
import { createVariants } from './variants.js';

const SCOOTER_COLOURS = [0x24272b, 0x8a8d90, 0x1f3557, 0x6e1c1c, 0xd5d4ce, 0x303236];
const CAR_COLOURS = [0xe4e4e0, 0xe4e4e0, 0x9a9da0, 0x33363a, 0x6d1f20, 0x2a3f5e];
// Riders leave them slanted, not square to the kerb.
const SCOOTER_SLANT = 0.45;

function createWheel(radius, width, x, z, segments) {
  return new THREE.CylinderGeometry(radius, radius, width, segments)
    .rotateZ(Math.PI / 2)
    .translate(x, radius, z);
}

function createScooter(colour) {
  const tail = [
    [-0.12, 0.36],
    [-0.1, 0.68],
    [0.3, 0.76],
    [0.82, 0.8],
    [0.86, 0.64],
    [0.5, 0.36]
  ];
  const apron = [
    [-0.36, 0.28],
    [-0.46, 0.32],
    [-0.5, 0.98],
    [-0.4, 1.02],
    [-0.28, 0.34]
  ];
  const colours = {
    body: colour,
    dark: 0x18181a,
    lamp: 0xb9babb,
    tailLamp: 0x9c1a14
  };
  return mergeColoured(colours, [
    {
      body: [
        sideProfile(tail, 0.3),
        sideProfile(apron, 0.36),
        box(0.26, 0.06, 0.4, 0, 0.32, -0.16),
        box(0.14, 0.06, 0.4, 0, 0.48, -0.6)
      ],
      dark: [
        createWheel(0.23, 0.1, 0, -0.62, 7),
        createWheel(0.23, 0.1, 0, 0.56, 7),
        box(0.27, 0.11, 0.74, 0, 0.84, 0.32),
        pole([-0.33, 1.05, -0.38], [0.33, 1.05, -0.38], 0.022),
        box(0.12, 0.08, 0.02, -0.31, 1.16, -0.4),
        box(0.12, 0.08, 0.02, 0.31, 1.16, -0.4)
      ],
      lamp: [box(0.18, 0.12, 0.05, 0, 1.0, -0.51), box(0.2, 0.1, 0.02, 0, 0.5, 0.82)],
      tailLamp: [box(0.18, 0.07, 0.04, 0, 0.7, 0.86)]
    }
  ]);
}

// An ordinary hatchback, nose towards -z.
function createCar(colour) {
  const body = [
    [-1.82, 0.3],
    [-1.86, 0.62],
    [-1.72, 0.8],
    [-0.98, 0.95],
    [1.72, 0.98],
    [1.82, 0.78],
    [1.8, 0.3]
  ];
  const windows = [
    [-1.02, 0.92],
    [-0.38, 1.42],
    [1.3, 1.44],
    [1.7, 0.95]
  ];
  const roof = [
    [-0.42, 1.4],
    [-0.3, 1.49],
    [1.2, 1.51],
    [1.38, 1.4]
  ];
  const colours = {
    body: colour,
    glass: 0x1c2327,
    dark: 0x18181a,
    lamp: 0xd8dadb,
    tailLamp: 0x9c1a14
  };
  return mergeColoured(colours, [
    {
      body: [
        sideProfile(body, 1.62, 0.05),
        sideProfile(roof, 1.32, 0.03),
        ...[-0.66, 0.66].map((x) => box(0.05, 0.5, 0.09, x, 1.2, 0.42))
      ],
      glass: [sideProfile(windows, 1.36)],
      dark: [
        ...[-0.74, 0.74].flatMap((x) => [
          createWheel(0.29, 0.18, x, -1.15, 12),
          createWheel(0.29, 0.18, x, 1.15, 12)
        ]),
        box(1.5, 0.16, 0.08, 0, 0.42, -1.88),
        box(1.5, 0.16, 0.08, 0, 0.42, 1.87)
      ],
      lamp: [
        ...[-0.6, 0.6].map((x) => box(0.32, 0.15, 0.08, x, 0.68, -1.87)),
        box(0.5, 0.13, 0.02, 0, 0.6, 1.88)
      ],
      tailLamp: [-0.66, 0.66].map((x) => box(0.2, 0.26, 0.08, x, 0.78, 1.84))
    }
  ]);
}

export function createParkedVehicles({ parkedScooters, parkedCars }) {
  const scooters = parkedScooters.map((scooter) => {
    const noseToKerb = scooter.side === 'east' ? -1 : 1;
    const slant = SCOOTER_SLANT + (scooter.size - 0.5) * 0.25;
    return { ...scooter, yaw: scooter.yaw + noseToKerb * (Math.PI / 2 - slant) };
  });
  const cars = parkedCars.map((car) => ({
    ...car,
    yaw: car.yaw + (car.size - 0.5) * 0.08
  }));
  const group = new THREE.Group();
  group.add(
    ...createVariants(SCOOTER_COLOURS, scooters, (colour, placements) =>
      createInstances(createScooter(colour), placements)
    ),
    ...createVariants(CAR_COLOURS, cars, (colour, placements) =>
      createInstances(createCar(colour), placements)
    )
  );
  return group;
}
