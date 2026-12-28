import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { arch, box, loft, mergeColoured, sideProfile } from '../../geometry.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { markWheel } from '../traffic/rollingWheels.js';
import { findLamps, setLamps } from '../traffic/vehicleLamps.js';
import { pole } from './pole.js';
import { drawText } from './signAtlas.js';

const SIDES = [-1, 1];
const TYRE_RADIUS = 0.3;
const FRONT_AXLE = { y: TYRE_RADIUS, z: -0.68 };
const REAR_AXLE = { y: TYRE_RADIUS, z: 0.62 };
// The front wheel, headlamp and handlebar turn together around this line.
const STEERING_Z = -0.46;
const ROUGHNESS = 0.7;
const COLOURS = {
  black: 0x18181a,
  seat: 0x1c1a1a,
  tyre: 0x1b1b1c,
  engine: 0x5a5d60,
  silencer: 0x6a6d70,
  metal: 0x8d9194,
  rim: 0x3a3c3f,
  lamp: 0xdfe3e4,
  tailLamp: 0x8f1410,
  indicator: 0xc8660f,
  plate: 0xe4e4de
};
// The insulated bag stands on the back of the seat.
const BAG = { width: 0.43, height: 0.41, depth: 0.42, y: 1.085, z: 0.63 };
const PANEL = { halfWidth: 0.115, y: 0.655, z: 0.22 };
const LABEL_PIXELS = 256;
// How far words stand off what they are written on, so that the two do not flicker.
const LABEL_LIFT = 0.006;

const labelTextures = new Map();

// Rounded shape through arch-shaped slices of [z, halfWidth, bottom, top].
function createShell(slices, segments) {
  const profile = arch(0.65, segments);
  return loft(
    slices.map(([z, halfWidth, bottom, top]) =>
      profile.map(([across, up]) => [across * halfWidth, bottom + up * (top - bottom), z])
    )
  );
}

// Three crossed bars that read as six alloy spokes. They have no edges on the 'middle' detail.
function createSpokes(place, isNear) {
  const turns = [0, 1, 2].map((i) => (i * Math.PI) / 3);
  if (isNear) {
    return turns.map((turn) => place(box(0.026, 0.45, 0.036, 0, 0, 0).rotateX(turn)));
  }
  return SIDES.flatMap((side) =>
    turns.map((turn) =>
      place(
        new THREE.PlaneGeometry(0.042, 0.45)
          .rotateZ(turn)
          .rotateY((side * Math.PI) / 2)
          .translate(side * 0.013, 0, 0)
      )
    )
  );
}

// Tall thin tyre on an alloy rim that can be seen through between the spokes.
function createWheel({ y, z }, halfWidth, isNear) {
  const place = (geometry) => markWheel(geometry.translate(0, y, z), y, z);
  const turnRound = (profile) =>
    place(
      new THREE.LatheGeometry(
        profile.map(([radius, across]) => new THREE.Vector2(radius, across)),
        isNear ? 18 : 12
      ).rotateZ(Math.PI / 2)
    );
  const hub = new THREE.CylinderGeometry(0.05, 0.05, 0.11, isNear ? 8 : 5);
  return {
    tyre: [
      turnRound([
        [0.24, -halfWidth * 0.8],
        [0.278, -halfWidth],
        [TYRE_RADIUS, 0],
        [0.278, halfWidth],
        [0.24, halfWidth * 0.8]
      ])
    ],
    rim: [
      turnRound([
        [0.242, halfWidth * 0.8],
        [0.215, halfWidth * 0.55],
        [0.215, -halfWidth * 0.55],
        [0.242, -halfWidth * 0.8]
      ]),
      ...createSpokes(place, isNear),
      place(hub.rotateZ(Math.PI / 2))
    ]
  };
}

// Mudguard over a wheel between two angles, which start at the front of the wheel and go over its
// top to the back.
function createMudguard(axle, { from, to, halfWidth, gap }, steps) {
  return loft(
    Array.from({ length: steps + 1 }, (_, i) => {
      const angle = from + ((to - from) * i) / steps;
      const at = (across, out) => [
        across,
        axle.y + Math.sin(angle) * (TYRE_RADIUS + gap + out),
        axle.z - Math.cos(angle) * (TYRE_RADIUS + gap + out)
      ];
      return [
        at(-halfWidth, -0.03),
        at(-halfWidth * 0.7, 0.012),
        at(halfWidth * 0.7, 0.012),
        at(halfWidth, -0.03)
      ];
    })
  );
}

// Everything that turns with the handlebar.
function createSteering(isNear) {
  const segments = isNear ? 6 : 4;
  return {
    ...createWheel(FRONT_AXLE, 0.042, isNear),
    body: [
      createMudguard(
        FRONT_AXLE,
        { from: 0.75, to: 2.6, halfWidth: 0.06, gap: 0.03 },
        isNear ? 6 : 4
      ),
      // Small cowl round the headlamp, with a visor above it.
      createShell(
        [
          [-0.6, 0.095, 0.82, 1.0],
          [-0.55, 0.115, 0.79, 1.07],
          [-0.45, 0.1, 0.82, 1.08]
        ],
        segments
      )
    ],
    lamp: [
      new THREE.CylinderGeometry(0.082, 0.082, 0.04, isNear ? 12 : 7)
        .rotateX(Math.PI / 2)
        .translate(0, 0.905, -0.6)
    ],
    indicator: SIDES.map((side) => box(0.07, 0.04, 0.045, side * 0.165, 0.87, -0.54)),
    plate: [box(0.2, 0.07, 0.01, 0, 0.765, -0.585)],
    black: [
      // Speedometer, and the back of the cowl.
      box(0.17, 0.09, 0.03, 0, 1.03, -0.44),
      box(0.17, 0.17, 0.02, 0, 0.9, -0.46),
      ...SIDES.flatMap((side) => [
        pole([side * 0.2, 1.03, -0.365], [side * 0.37, 1.02, -0.305], 0.019),
        pole([side * 0.2, 1.03, -0.37], [side * 0.27, 1.21, -0.39], 0.007),
        new THREE.CylinderGeometry(0.055, 0.046, 0.026, isNear ? 8 : 5)
          .rotateX(Math.PI / 2 - 0.1)
          .scale(1.2, 0.85, 1)
          .translate(side * 0.29, 1.24, -0.39)
      ])
    ],
    metal: SIDES.flatMap((side) => [
      pole([side * 0.075, 0.3, -0.68], [side * 0.075, 0.55, -0.592], 0.026),
      pole([side * 0.075, 0.55, -0.592], [side * 0.075, 0.98, -0.44], 0.018),
      pole([side * 0.04, 0.99, -0.43], [side * 0.2, 1.03, -0.367], 0.012),
      ...(isNear
        ? [pole([side * 0.19, 1.02, -0.42], [side * 0.34, 1.005, -0.375], 0.006)]
        : [])
    ])
  };
}

// Turns the handlebar, headlamp and front wheel to the left by `angle`.
function steer(parts, angle) {
  if (angle === 0) return parts;
  for (const geometry of Object.values(parts).flat()) {
    geometry.translate(0, 0, -STEERING_Z).rotateY(angle).translate(0, 0, STEERING_Z);
  }
  return parts;
}

// Engine with a finned cylinder. Daylight shows between it and the tank.
function createEngine(isNear) {
  const fins = isNear ? [0.47, 0.51, 0.55, 0.59] : [0.49, 0.57];
  return [
    box(0.17, 0.2, 0.36, 0, 0.33, -0.04),
    box(0.11, 0.24, 0.12, 0, 0.51, -0.13),
    ...fins.map((y) => box(0.17, 0.018, 0.18, 0, y, -0.13)),
    new THREE.CylinderGeometry(0.095, 0.095, 0.23, isNear ? 12 : 7)
      .rotateZ(Math.PI / 2)
      .translate(0, 0.33, 0.03)
  ];
}

// Frame, tank, seat and tail, which stay straight whichever way the handlebar points.
function createChassis(isNear) {
  const segments = isNear ? 6 : 4;
  return {
    ...createWheel(REAR_AXLE, 0.05, isNear),
    body: [
      // Fuel tank.
      createShell(
        [
          [-0.42, 0.04, 0.8, 0.87],
          [-0.37, 0.1, 0.75, 0.94],
          [-0.24, 0.14, 0.72, 0.985],
          [-0.08, 0.13, 0.71, 0.96],
          [0.06, 0.09, 0.72, 0.87],
          [0.1, 0.06, 0.74, 0.8]
        ],
        segments
      ),
      // Tail below the seat.
      createShell(
        [
          [0.36, 0.11, 0.7, 0.8],
          [0.68, 0.115, 0.74, 0.84],
          [0.93, 0.07, 0.79, 0.86]
        ],
        segments
      )
    ],
    panel: [
      sideProfile(
        [
          [0.05, 0.76],
          [0.09, 0.57],
          [0.3, 0.54],
          [0.42, 0.72],
          [0.42, 0.78]
        ],
        PANEL.halfWidth * 2
      )
    ],
    seat: [
      createShell(
        [
          [0.0, 0.06, 0.76, 0.82],
          [0.1, 0.11, 0.76, 0.835],
          [0.38, 0.135, 0.77, 0.845],
          [0.52, 0.13, 0.78, 0.875],
          [0.82, 0.11, 0.82, 0.89],
          [0.9, 0.05, 0.83, 0.86]
        ],
        segments
      )
    ],
    engine: createEngine(isNear),
    black: [
      createMudguard(
        REAR_AXLE,
        { from: 1.1, to: 2.35, halfWidth: 0.07, gap: 0.09 },
        isNear ? 5 : 3
      ),
      // Flap that carries the number plate.
      box(0.13, 0.36, 0.015, 0, 0.6, 0.93),
      // Frame: from the handlebar along the tank, and down in front of the engine.
      pole([0, 0.92, -0.44], [0, 0.74, 0.2], 0.026),
      pole([0, 0.84, -0.42], [0, 0.32, -0.22], 0.022),
      pole([0, 0.76, 0.1], [0, 0.3, 0.15], 0.03),
      ...SIDES.flatMap((side) => [
        pole([side * 0.09, 0.31, 0.12], [side * 0.09, 0.3, 0.66], 0.022),
        // Pegs of the rider and of whoever sits behind.
        pole([side * 0.08, 0.28, -0.02], [side * 0.25, 0.28, -0.02], 0.014),
        pole([side * 0.1, 0.33, 0.33], [side * 0.27, 0.33, 0.33], 0.012)
      ])
    ],
    metal: [
      ...SIDES.flatMap((side) => [
        pole([side * 0.115, 0.32, 0.62], [side * 0.115, 0.74, 0.5], 0.022),
        pole([side * 0.13, 0.83, 0.62], [side * 0.09, 0.9, 0.94], 0.01)
      ]),
      pole([-0.09, 0.9, 0.94], [0.09, 0.9, 0.94], 0.01)
    ],
    silencer: [
      pole([0.05, 0.47, -0.2], [0.09, 0.22, -0.26], 0.018),
      pole([0.09, 0.22, -0.26], [0.14, 0.21, 0.2], 0.018),
      pole([0.14, 0.21, 0.2], [0.155, 0.24, 0.36], 0.02, 0.045),
      pole([0.155, 0.24, 0.36], [0.17, 0.34, 0.87], 0.045, 0.042),
      box(0.055, 0.055, 0.01, 0.17, 0.34, 0.865)
    ],
    tailLamp: [box(0.15, 0.075, 0.05, 0, 0.815, 0.935)],
    indicator: SIDES.map((side) => box(0.06, 0.04, 0.045, side * 0.135, 0.755, 0.92)),
    plate: [box(0.2, 0.12, 0.012, 0, 0.665, 0.945)]
  };
}

// Boxy insulated bag with sewn edges and a strap that holds it to the seat.
function createBag() {
  const { width, height, depth, y, z } = BAG;
  const top = y + height / 2;
  const edge = 0.018;
  const [right, back] = [width / 2, depth / 2];
  return {
    bag: [
      box(width, height, depth, 0, y, z),
      // Lid, a little wider than the bag.
      box(width + 0.014, 0.05, depth + 0.014, 0, top, z)
    ],
    bagEdge: [
      box(width + 0.02, edge, depth + 0.02, 0, top - 0.032, z),
      box(width + 0.01, edge, depth + 0.01, 0, y - height / 2 + 0.01, z),
      ...SIDES.map((side) => box(edge, height, edge, side * right, y, z + back))
    ],
    black: SIDES.map((side) =>
      pole([side * 0.215, y - 0.2, z + 0.05], [side * 0.11, 0.72, z - 0.02], 0.01)
    )
  };
}

// Picture of a few words, one line below the other, on a plain ground. Models share it.
function getLabelTexture({ lines, colour, ground }, aspect) {
  const key = [...lines, colour, ground, aspect].join('|');
  if (!labelTextures.has(key)) {
    const height = Math.round(LABEL_PIXELS / aspect);
    const texture = createCanvasTexture(LABEL_PIXELS, height, (context) => {
      context.fillStyle = new THREE.Color(ground).getStyle();
      context.fillRect(0, 0, LABEL_PIXELS, height);
      lines.forEach((text, i) =>
        drawText(context, text, {
          x: LABEL_PIXELS / 2,
          y: (height * (i + 0.5)) / lines.length,
          size: Math.min(56, (height / lines.length) * 0.75),
          maxWidth: LABEL_PIXELS * 0.94,
          colour
        })
      );
    });
    texture.anisotropy = 4;
    labelTextures.set(key, texture);
  }
  return labelTextures.get(key);
}

// Words on the back and the sides of the bag, or on both side panels if there is no bag.
function createLabel(label, hasBag) {
  const size = hasBag ? [0.34, 0.2] : [0.21, 0.07];
  const onSide = (side, { halfWidth, y, z }) =>
    new THREE.PlaneGeometry(...size)
      .rotateY((side * Math.PI) / 2)
      .translate(side * (halfWidth + LABEL_LIFT), y, z);
  const places = hasBag
    ? [
        new THREE.PlaneGeometry(...size).translate(
          0,
          BAG.y - 0.02,
          BAG.z + BAG.depth / 2 + LABEL_LIFT
        ),
        ...SIDES.map((side) =>
          onSide(side, { halfWidth: BAG.width / 2, y: BAG.y - 0.02, z: BAG.z })
        )
      ]
    : SIDES.map((side) => onSide(side, PANEL));
  const material = new THREE.MeshStandardMaterial({
    map: getLabelTexture(label, size[0] / size[1]),
    roughness: ROUGHNESS
  });
  return new THREE.Mesh(mergeGeometries(places), material);
}

// Commuter motorbike facing -z, with its handlebar turned left by `steering` radians. The 'middle'
// detail has the same parts with fewer sides. `riders` is the mesh of whoever sits on it, `panel`
// the colour below the seat, and `bag` the { colour, edge } of a bag for food. `label` is the words
// on the bag or the panel, as { lines, colour }.
export function createMotorbike(
  { colour, steering, riders = null, panel = colour, bag = null, label = null },
  detail = 'near'
) {
  const isNear = detail === 'near';
  const parts = [createChassis(isNear), steer(createSteering(isNear), steering)];
  if (bag) parts.push(createBag());
  const colours = { ...COLOURS, body: colour, panel };
  if (bag) Object.assign(colours, { bag: bag.colour, bagEdge: bag.edge });
  const motorbike = new THREE.Group();
  setLamps(motorbike, findLamps(parts));
  motorbike.add(...mergeColoured(colours, parts, ROUGHNESS).children);
  if (label) {
    const ground = bag ? bag.colour : panel;
    motorbike.add(createLabel({ ...label, ground }, Boolean(bag)));
  }
  if (riders) motorbike.add(riders);
  return motorbike;
}
