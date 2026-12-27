import * as THREE from 'three';
import { arch, box, loft, mergeColoured } from '../../geometry.js';
import { findLamps, setIndicators } from '../traffic/indicatorLamps.js';
import { markWheel } from '../traffic/rollingWheels.js';
import { pole } from './pole.js';

const SIDES = [-1, 1];
const FRONT_AXLE = { y: 0.225, z: -0.64 };
const REAR_AXLE = { y: 0.225, z: 0.6 };
const TYRE_RADIUS = 0.225;
// The front wheel, mudguard and handlebars turn together around this line.
const STEERING_Z = -0.5;
const COLOURS = {
  black: 0x18181a,
  seat: 0x211d1c,
  tyre: 0x1b1b1c,
  engine: 0x44474a,
  silencer: 0x55585b,
  metal: 0x8d9194,
  lamp: 0xdfe3e4,
  tailLamp: 0x8f1410,
  indicator: 0xc8660f,
  plate: 0xe4e4de
};

// Bodywork through closed-topped slices of { z, bottom, belly, top, hem, waist, crown }:
// three heights, then the half width at each of them.
function createBodywork(slices) {
  return loft(
    slices.map(({ z, bottom, belly, top, hem, waist, crown }) => [
      [-hem, bottom, z],
      [-waist, belly, z],
      [-crown, top, z],
      [0, top + 0.012, z],
      [crown, top, z],
      [waist, belly, z],
      [hem, bottom, z]
    ])
  );
}

// Rounded shape through arch-shaped slices of [z, halfWidth, bottom, top].
function createShell(slices, segments = 6) {
  const profile = arch(0.6, segments);
  return loft(
    slices.map(([z, halfWidth, bottom, top]) =>
      profile.map(([across, up]) => [across * halfWidth, bottom + up * (top - bottom), z])
    )
  );
}

// Upright panel through slices of [y, halfWidth, sideZ, middleZ] from bottom to top. It bulges
// forwards when middleZ is in front of sideZ.
function createUprightPanel(slices, segments = 6) {
  const profile = arch(0.8, segments);
  return loft(
    slices.map(([y, halfWidth, sideZ, middleZ]) =>
      profile.map(([across, out]) => [
        across * halfWidth,
        y,
        sideZ + (middleZ - sideZ) * out
      ])
    )
  );
}

// Flat spokes on both faces of a wheel, for scooters a little further away.
function createFlatSpokes(place) {
  return SIDES.flatMap((side) =>
    [0, 1, 2].map((i) =>
      place(
        new THREE.PlaneGeometry(0.05, 0.29)
          .rotateZ((i * Math.PI) / 3)
          .rotateY((side * Math.PI) / 2)
          .translate(side * 0.016, 0, 0)
      )
    )
  );
}

// Tyre with rounded shoulders, a dark drum and three crossed bars that read as six spokes.
function createWheel({ y, z }, isNear) {
  const place = (geometry) => markWheel(geometry.translate(0, y, z), y, z);
  const drum = (radius, width, sides) =>
    place(new THREE.CylinderGeometry(radius, radius, width, sides).rotateZ(Math.PI / 2));
  const shoulder = isNear ? [0.205, 0.045] : null;
  const half = [[TYRE_RADIUS, 0.018], shoulder, [0.145, 0.04]].filter(Boolean);
  const tread = [
    ...half.map(([radius, across]) => [radius, -across]).reverse(),
    ...half
  ].map(([radius, across]) => new THREE.Vector2(radius, across));
  return {
    tyre: [place(new THREE.LatheGeometry(tread, isNear ? 14 : 11).rotateZ(Math.PI / 2))],
    engine: isNear ? [drum(0.15, 0.03, 12), drum(0.055, 0.1, 8)] : [drum(0.15, 0.03, 8)],
    metal: isNear
      ? [0, 1, 2].map((i) =>
          place(box(0.05, 0.29, 0.032, 0, 0, 0).rotateX((i * Math.PI) / 3))
        )
      : createFlatSpokes(place)
  };
}

// Mudguard that follows the top of the front wheel.
function createMudguard(isNear) {
  const radius = TYRE_RADIUS + 0.03;
  return loft(
    (isNear ? [-0.25, 0.25, 0.8, 1.35, 1.9, 2.35] : [-0.25, 0.6, 1.5, 2.35]).map(
      (angle, i, { length }) => {
        const isEnd = i === 0 || i === length - 1;
        const halfWidth = isEnd ? 0.045 : 0.065;
        // Runs from the front of the wheel, over the top, to behind it.
        const at = (across, out) => [
          across,
          FRONT_AXLE.y + Math.sin(angle) * (radius + out),
          FRONT_AXLE.z - Math.cos(angle) * (radius + out)
        ];
        return [
          at(-halfWidth, -0.04),
          at(-halfWidth * 0.8, 0.012),
          at(0, 0.03),
          at(halfWidth * 0.8, 0.012),
          at(halfWidth, -0.04)
        ];
      }
    )
  );
}

// Everything that turns with the handlebars.
function createSteering(isNear) {
  const wheel = createWheel(FRONT_AXLE, isNear);
  const segments = isNear ? 6 : 4;
  return {
    ...wheel,
    body: [
      createMudguard(isNear),
      createUprightPanel(
        [
          [0.95, 0.09, -0.46, -0.53],
          [1.0, 0.15, -0.45, -0.58],
          [1.08, 0.14, -0.43, -0.55],
          [1.13, 0.07, -0.42, -0.48]
        ],
        segments
      )
    ],
    black: [
      // Back of the handlebar cover, with the speedometer.
      createUprightPanel(
        [
          [0.95, -0.09, -0.46, -0.42],
          [1.0, -0.15, -0.45, -0.37],
          [1.08, -0.14, -0.43, -0.37],
          [1.13, -0.07, -0.42, -0.42]
        ],
        segments
      ),
      ...SIDES.flatMap((side) => [
        pole([side * 0.2, 1.03, -0.45], [side * 0.34, 1.04, -0.39], 0.019),
        pole([side * 0.16, 1.07, -0.46], [side * 0.27, 1.25, -0.45], 0.007),
        // Mirrors are wider than they are tall, and tilt down a little.
        new THREE.CylinderGeometry(0.052, 0.044, 0.028, isNear ? 8 : 5)
          .rotateX(Math.PI / 2 - 0.12)
          .scale(1.3, 0.85, 1)
          .translate(side * 0.285, 1.275, -0.45)
      ])
    ],
    lamp: [
      new THREE.CylinderGeometry(0.06, 0.07, 0.03, isNear ? 10 : 6)
        .rotateX(-Math.PI / 2 - 0.1)
        .scale(1.35, 0.8, 1)
        .translate(0, 1.035, -0.572)
    ],
    metal: [
      ...wheel.metal,
      ...SIDES.flatMap((side) => [
        pole(
          [side * 0.068, FRONT_AXLE.y, FRONT_AXLE.z],
          [side * 0.055, 0.6, STEERING_Z],
          0.017
        ),
        // Brake levers.
        ...(isNear
          ? [pole([side * 0.19, 1.03, -0.5], [side * 0.32, 1.025, -0.455], 0.006)]
          : [])
      ])
    ]
  };
}

// Turns the handlebars, front wheel and mudguard to the left by `angle`.
function steer(parts, angle) {
  for (const geometry of Object.values(parts).flat()) {
    geometry.translate(0, 0, -STEERING_Z).rotateY(angle).translate(0, 0, STEERING_Z);
  }
  return parts;
}

const TAIL = [
  { z: 0.1, bottom: 0.3, belly: 0.5, top: 0.7, hem: 0.15, waist: 0.15, crown: 0.11 },
  { z: 0.24, bottom: 0.3, belly: 0.54, top: 0.74, hem: 0.18, waist: 0.2, crown: 0.13 },
  { z: 0.42, bottom: 0.42, belly: 0.6, top: 0.77, hem: 0.18, waist: 0.21, crown: 0.14 },
  { z: 0.66, bottom: 0.52, belly: 0.66, top: 0.8, hem: 0.14, waist: 0.18, crown: 0.12 },
  { z: 0.86, bottom: 0.62, belly: 0.72, top: 0.81, hem: 0.08, waist: 0.12, crown: 0.08 }
];
const APRON = [
  [0.27, 0.13, -0.3, -0.36],
  [0.42, 0.18, -0.34, -0.44],
  [0.64, 0.215, -0.37, -0.52],
  [0.84, 0.19, -0.41, -0.55],
  [0.96, 0.1, -0.44, -0.53]
];
const SEAT = [
  [0.03, 0.08, 0.7, 0.75],
  [0.1, 0.12, 0.7, 0.8],
  [0.36, 0.155, 0.73, 0.81],
  [0.5, 0.15, 0.75, 0.86],
  [0.78, 0.12, 0.78, 0.88],
  [0.86, 0.07, 0.79, 0.84]
];

// Panels, floor, seat and engine, which stay straight whichever way the handlebars point.
function createChassis(isNear, isParked) {
  const [front] = TAIL;
  const flat = { ...front, hem: 0.01, waist: 0.01, crown: 0.01 };
  const rear = TAIL.at(-1);
  const segments = isNear ? 6 : 4;
  const wheel = createWheel(REAR_AXLE, isNear);
  return {
    ...wheel,
    body: [
      createBodywork(TAIL),
      createUprightPanel(APRON, segments),
      // Painted edges of the floor.
      ...SIDES.map((side) => box(0.05, 0.09, 0.46, side * 0.145, 0.29, -0.11))
    ],
    black: [
      // Inside of the apron, the panel below the seat and the rubber mat.
      createUprightPanel(
        APRON.map(([y, width, sideZ]) => [y, -width, sideZ, sideZ + 0.03]),
        segments
      ),
      createBodywork([flat, front]),
      box(0.26, 0.07, 0.48, 0, 0.285, -0.11),
      // Flap behind the back wheel.
      box(0.12, 0.24, 0.015, 0, 0.47, 0.86)
    ],
    seat: [createShell(SEAT, segments)],
    engine: [
      ...wheel.engine,
      // Gear case along the left of the back wheel.
      createShell(
        [
          [0.16, 0.05, 0.2, 0.32],
          [0.3, 0.06, 0.16, 0.36],
          [0.6, 0.055, 0.15, 0.33],
          [0.7, 0.03, 0.19, 0.28]
        ],
        segments
      ).translate(-0.12, 0, 0)
    ],
    metal: [
      ...wheel.metal,
      // Grab rail behind the seat.
      ...SIDES.map((side) =>
        pole([side * 0.13, 0.81, 0.68], [side * 0.09, 0.87, 0.93], 0.01)
      ),
      pole([-0.09, 0.87, 0.93], [0.09, 0.87, 0.93], 0.01),
      // Side stand, folded back while riding.
      pole([-0.1, 0.27, 0.1], isParked ? [-0.2, 0.02, 0.16] : [-0.12, 0.25, 0.36], 0.012)
    ],
    silencer: [
      pole([0.1, 0.2, 0.2], [0.125, 0.24, 0.42], 0.014),
      pole([0.125, 0.24, 0.42], [0.13, 0.26, 0.5], 0.014, 0.04),
      pole([0.13, 0.26, 0.5], [0.135, 0.31, 0.78], 0.04, 0.036),
      box(0.05, 0.05, 0.01, 0.135, 0.31, 0.775)
    ],
    tailLamp: [box(0.17, 0.07, 0.04, 0, rear.belly + 0.03, rear.z)],
    indicator: [
      ...SIDES.map((side) => box(0.05, 0.05, 0.05, side * 0.11, rear.belly + 0.03, 0.85)),
      ...SIDES.map((side) => box(0.05, 0.035, 0.03, side * 0.13, 0.82, -0.49))
    ],
    plate: [box(0.2, 0.1, 0.012, 0, 0.6, 0.878), box(0.17, 0.05, 0.008, 0, 0.9, -0.555)]
  };
}

const SHINY = ['body', 'lamp', 'tailLamp', 'indicator'];

// Splits parts into the painted ones and the rest, which reflect light differently.
function splitByFinish(parts) {
  const isShiny = ([name]) => SHINY.includes(name);
  const entries = Object.entries(parts);
  return {
    shiny: Object.fromEntries(entries.filter(isShiny)),
    dull: Object.fromEntries(entries.filter((entry) => !isShiny(entry)))
  };
}

// Merges parts into a shiny mesh and a dull one. Every level of detail uses this, so a scooter
// keeps its look when it swaps.
function assembleScooter(parts, colour, riders = []) {
  const finishes = parts.map(splitByFinish);
  const colours = { ...COLOURS, body: colour };
  const merge = (name, roughness) =>
    mergeColoured(
      colours,
      finishes.map((finish) => finish[name]),
      roughness
    ).children;
  const scooter = new THREE.Group();
  setIndicators(scooter, findLamps(parts));
  scooter.add(...merge('shiny', 0.3), ...merge('dull', 0.7));
  if (riders.length > 0) {
    const names = riders.flatMap((rider) => Object.keys(rider));
    const clothes = Object.fromEntries(names.map((name) => [name, Number(name)]));
    scooter.add(...mergeColoured(clothes, riders, 0.9).children);
  }
  return scooter;
}

// Scooter facing -z, with its handlebars turned left by `steering` radians. The 'middle' detail
// has the same parts with fewer sides. `riders` are geometries listed by colour number.
export function createScooter({ colour, steering, riders = [] }, detail = 'near') {
  const isNear = detail === 'near';
  return assembleScooter(
    [createChassis(isNear, riders.length === 0), steer(createSteering(isNear), steering)],
    colour,
    riders
  );
}

// The same outline with far fewer triangles, for scooters down the street.
export function createDistantScooter({ colour, steering }) {
  const tyre = ({ y, z }) =>
    new THREE.CylinderGeometry(TYRE_RADIUS, TYRE_RADIUS, 0.08, 8)
      .rotateZ(Math.PI / 2)
      .translate(0, y, z);
  const front = steer(
    {
      body: [
        box(0.26, 0.15, 0.07, 0, 1.04, -0.525),
        box(0.12, 0.05, 0.36, 0, 0.47, -0.64)
      ],
      black: [
        box(0.26, 0.15, 0.08, 0, 1.04, -0.44),
        box(0.66, 0.035, 0.035, 0, 1.04, -0.42)
      ],
      tyre: [tyre(FRONT_AXLE)]
    },
    steering
  );
  const chassis = {
    body: [createBodywork([TAIL[0], TAIL[2], TAIL.at(-1)]), createUprightPanel(APRON, 2)],
    black: [
      box(0.3, 0.09, 0.48, 0, 0.29, -0.11),
      createUprightPanel(
        APRON.map(([y, width, sideZ]) => [y, -width, sideZ, sideZ + 0.03]),
        2
      )
    ],
    seat: [box(0.27, 0.09, 0.76, 0, 0.82, 0.46)],
    tailLamp: [box(0.2, 0.07, 0.04, 0, 0.75, 0.86)],
    tyre: [tyre(REAR_AXLE)]
  };
  return assembleScooter([chassis, front], colour);
}
