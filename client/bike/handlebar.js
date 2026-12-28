import * as THREE from 'three';
import { disc } from '../geometry.js';
import { createPlate, placeParts } from '../rickshaw/mouldings.js';
import { DISPLAY } from './display.js';
import { GRIP } from './measures.js';
import { createDrum, createPipe, SIDES } from './shapes.js';
import { placeOnGrip } from './steering.js';

// What only the rider sees of the handlebar: its grips, levers and switches, and the panel with the
// display. Places on the bar are in metres from the middle of a grip, `inward` to the middle of the
// bike.

const RIBS = 7;
const SWITCH = { inward: 0.119, y: 0.019, z: 0.022, face: -0.004, tilt: -0.75 };
// The horn button, which the left thumb reaches from the grip.
const HORN = { inward: 0.108, up: -0.008, radius: 0.0105, depth: 0.013, travel: 0.005 };
const THUMB_THICKNESS = 0.007;

// Where the tip of the left thumb is while it presses the horn, from the middle of the grip.
export function getHornTouch() {
  const height = HORN.depth / 2 - HORN.travel + THUMB_THICKNESS;
  return new THREE.Vector3(-HORN.radius * 0.3, HORN.up, height)
    .applyAxisAngle(new THREE.Vector3(1, 0, 0), SWITCH.tilt)
    .add(new THREE.Vector3(HORN.inward, SWITCH.y, SWITCH.z));
}

// Rubber grip with ribs all round, a flange at its inner end and a weight at the outer one.
function createGrip(side) {
  const outline = [
    [0.0115, -0.09],
    [0.024, -0.089],
    [0.0255, -0.085],
    [0.0235, -0.081],
    [0.0165, -0.079]
  ];
  for (let i = 0; i < RIBS; i++) {
    const start = -0.076 + i * 0.0203;
    outline.push([0.018, start], [0.018, start + 0.0145], [0.0162, start + 0.0165]);
  }
  outline.push([0.0215, 0.068], [0.0215, 0.073], [0.0125, 0.075]);
  const points = outline.map(([radius, along]) => new THREE.Vector2(radius, along));
  return {
    rubber: [new THREE.LatheGeometry(points, 12).rotateZ(-side * (Math.PI / 2))],
    black: [createDrum(0.0165, ...[side * 0.076, side * 0.116].sort((a, b) => a - b), 16)]
  };
}

// Lever in front of the grip, with the clamp that it turns on.
function createLever(side) {
  const inward = (metres) => -side * metres;
  const path = [
    [inward(0.155), 0.004, -0.028, 0.008],
    [inward(0.115), 0.004, -0.052, 0.0085],
    [inward(0.06), 0.002, -0.072, 0.007],
    [inward(0.0), -0.002, -0.074, 0.006],
    [inward(-0.062), -0.006, -0.082, 0.0055]
  ];
  return {
    black: [
      createPipe(path, 0.007, { sides: 8, steps: 3 }),
      new THREE.SphereGeometry(0.009, 10, 8).translate(...path[4].slice(0, 3)),
      createDrum(0.0195, inward(0.164) - 0.01, inward(0.164) + 0.01, 14),
      createPlate({ halfWidth: 0.02, halfHeight: 0.011, radius: 0.004, back: -0.012 })
        .rotateX(-Math.PI / 2)
        .translate(inward(0.15), 0.014, -0.022)
    ],
    steel: [
      disc(0.0045, 0.004, 0, 0, 0)
        .rotateX(Math.PI / 2)
        .translate(inward(0.15), 0.0155, -0.026)
    ]
  };
}

// Button that stands out of a switch box.
function createButton(x, y, halfWidth, halfHeight, height = 0.006) {
  const { face } = SWITCH;
  return createPlate({
    halfWidth,
    halfHeight,
    radius: 0.0025,
    back: face,
    front: face + height,
    bevel: 0.0015,
    at: [x, y]
  });
}

// Box round the bar whose face is turned up to the rider.
function createSwitchBox() {
  const { face } = SWITCH;
  return createPlate({
    halfWidth: 0.0315,
    halfHeight: 0.0295,
    radius: 0.009,
    back: face - 0.045,
    front: face,
    bevel: 0.005,
    cornerSteps: 3
  });
}

// Puts switches, made round the middle of their box, on the bar.
const placeSwitches = (parts, side) =>
  placeParts(parts, [-side * SWITCH.inward, SWITCH.y, SWITCH.z], SWITCH.tilt);

// Lights, indicators and the ring of the horn button.
function createLeftSwitches() {
  const horn = HORN.inward - SWITCH.inward;
  return placeSwitches(
    {
      black: [createSwitchBox()],
      rubber: [
        createButton(0.004, 0.013, 0.013, 0.0065),
        createButton(0.014, -0.006, 0.0085, 0.006, 0.009),
        disc(HORN.radius + 0.0035, 0.006, horn, HORN.up, SWITCH.face)
      ],
      steel: [disc(0.0022, 0.002, 0.0245, 0.021, SWITCH.face)]
    },
    -1
  );
}

// Red switch that stops the engine, the hazard lights and the starter.
function createRightSwitches() {
  return placeSwitches(
    {
      black: [createSwitchBox()],
      red: [
        createButton(0.003, 0.018, 0.0085, 0.0065, 0.009),
        createButton(0.006, -0.001, 0.0115, 0.0085, 0.009)
      ],
      rubber: [disc(0.0075, 0.01, -0.004, -0.0185, SWITCH.face + 0.002)],
      steel: [disc(0.0022, 0.002, -0.0245, 0.021, SWITCH.face)]
    },
    1
  );
}

// Reservoir of the brake fluid in front of the right switches.
function createReservoir() {
  return {
    black: [new THREE.BoxGeometry(0.052, 0.026, 0.036).translate(-0.158, 0.027, -0.045)],
    dark: [
      createPlate({ halfWidth: 0.029, halfHeight: 0.021, radius: 0.005, back: -0.006 })
        .rotateX(-Math.PI / 2)
        .translate(-0.158, 0.045, -0.045)
    ],
    steel: SIDES.map((side) =>
      disc(0.003, 0.002, 0, 0, 0)
        .rotateX(Math.PI / 2)
        .translate(-0.158 + side * 0.022, 0.0455, -0.045)
    )
  };
}

// Black panel inside the cowl with the frame of the display and a few warning lamps.
function createPanel() {
  const { halfWidth, halfHeight, place, tilt } = DISPLAY;
  return placeParts(
    {
      black: [
        createPlate({
          halfWidth: 0.122,
          halfHeight: 0.082,
          radius: 0.045,
          back: -0.03,
          front: -0.014,
          bevel: 0.003,
          cornerSteps: 5
        })
      ],
      gloss: [
        createPlate({
          halfWidth: halfWidth + 0.017,
          halfHeight: halfHeight + 0.012,
          radius: 0.013,
          back: -0.02,
          front: -0.001,
          bevel: 0.004,
          cornerSteps: 4
        })
      ]
    },
    place,
    -tilt
  );
}

// Key in its lock behind the display, the nut of the steering head and the screws of the bar.
function createLock() {
  const upright = (radius, height, x, y, z, segments = 14) =>
    new THREE.CylinderGeometry(radius, radius, height, segments)
      .rotateX(0.42)
      .translate(x, y, z);
  return {
    black: [upright(0.021, 0.05, 0, 1.005, -0.438, 18)],
    steel: [
      upright(0.015, 0.004, 0, 1.032, -0.427),
      upright(0.0145, 0.014, 0, 0.997, -0.382, 6),
      new THREE.BoxGeometry(0.003, 0.03, 0.009).rotateX(0.42).translate(0, 1.045, -0.421),
      ...SIDES.flatMap((side) => [
        upright(0.0055, 0.012, side * 0.052, 1.022, -0.385, 8),
        upright(0.0055, 0.012, side * 0.072, 1.0, -0.375, 8)
      ])
    ],
    rubber: [
      new THREE.BoxGeometry(0.007, 0.03, 0.024).rotateX(0.42).translate(0, 1.071, -0.41)
    ]
  };
}

// All of it as parts for paint.js.
export function createCloseHandlebar() {
  const onGrips = [
    [createGrip(-1), -1],
    [createGrip(1), 1],
    [createLever(-1), -1],
    [createLever(1), 1],
    [createLeftSwitches(), -1],
    [createRightSwitches(), 1],
    [createReservoir(), 1]
  ];
  for (const [parts, side] of onGrips) {
    for (const geometry of Object.values(parts).flat()) placeOnGrip(geometry, side);
  }
  return [...onGrips.map(([parts]) => parts), createPanel(), createLock()];
}

// The part of the horn button that goes in. `paint` is from paint.js. `setPress` takes 0 for out up
// to 1 for all the way in.
export function createHornButton(paint) {
  const cap = paint({
    body: [
      new THREE.CylinderGeometry(HORN.radius * 0.9, HORN.radius, HORN.depth, 18).rotateX(
        Math.PI / 2
      )
    ]
  });
  cap.position.set(0, HORN.up, 0);
  const tilted = new THREE.Group().add(cap);
  tilted.position.set(HORN.inward, SWITCH.y, SWITCH.z);
  tilted.rotation.x = SWITCH.tilt;
  const group = new THREE.Group().add(tilted);
  group.position.set(-GRIP.x, GRIP.y, GRIP.z);
  group.rotation.y = GRIP.sweep;

  function setPress(press) {
    cap.position.z = -HORN.travel * press;
  }

  return { group, setPress };
}
