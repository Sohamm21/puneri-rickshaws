import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disc, limb, loft, mergeColoured, tube } from '../geometry.js';
import { createHornCap, createSign } from './dials.js';
import { COCKPIT_COLOURS } from './cockpitColours.js';
import { createPlate, createTray, placeParts } from './mouldings.js';

// The handlebar that the driver sees and holds. All sizes are in metres, around the middle of the
// bar. x is right, y is up and -z is the front.

const SIDES = [-1, 1];
// Middle of the handlebar, and how far out the hands hold it. It is higher than the one seen from
// outside, or both hands would be below the picture.
export const HANDLEBAR = { y: 1.13, z: -0.64, hand: 0.26, turn: 0.32 };
// The horn button on the left switch, how far it goes in, and how far it is turned up to the eyes of
// the driver. The thumb reaches it from the grip.
const HORN = {
  place: [-0.147, 0.021, 0.026],
  radius: 0.018,
  depth: 0.016,
  travel: 0.007,
  tilt: -0.75
};
const THUMB_THICKNESS = 0.007;
const GRIP = { from: 0.172, to: 0.335, radius: 0.0185, ribs: 10 };
// The switch boxes stand like the horn button, and their faces are just behind it.
const SWITCHES = { x: 0.121, y: 0.021, z: 0.026, face: -0.005 };
const CENTRE = { place: [0, 0.034, 0], tilt: -1 };

// Where the tip of the thumb is while it holds the horn button in, from the middle of the handlebar.
export function getHornTouch() {
  const height = HORN.depth / 2 - HORN.travel + THUMB_THICKNESS;
  return new THREE.Vector3(-HORN.radius * 0.3, 0, height)
    .applyAxisAngle(new THREE.Vector3(1, 0, 0), HORN.tilt)
    .add(new THREE.Vector3(...HORN.place));
}

// Rubber grip with ribs and a flange, on one side.
function createGrip(side) {
  const { from, to, radius, ribs } = GRIP;
  const profile = [
    [0.012, from - 0.012],
    [0.029, from - 0.01],
    [0.031, from - 0.005],
    [0.028, from],
    [radius, from + 0.003]
  ];
  for (let i = 0; i < ribs; i++) {
    const start = from + 0.006 + ((to - from - 0.012) * i) / ribs;
    profile.push([radius + 0.0018, start], [radius - 0.001, start + 0.011]);
  }
  profile.push([0.025, to - 0.004], [0.025, to + 0.004], [0, to + 0.006]);
  const points = profile.map(([out, along]) => new THREE.Vector2(out, along));
  return new THREE.LatheGeometry(points, 12).rotateZ(-side * (Math.PI / 2));
}

// Chunky box in the middle, open on top, with two screws and what holds the fork below it.
function createCentre() {
  const box = {
    black: [
      createPlate({
        halfWidth: 0.049,
        halfHeight: 0.028,
        radius: 0.009,
        back: -0.075,
        bevel: 0.004,
        at: [0, -0.02]
      }),
      createTray({
        halfWidth: 0.046,
        halfHeight: 0.022,
        radius: 0.009,
        back: -0.07,
        front: 0.003,
        wall: 0.005,
        at: [0, 0.028]
      })
    ],
    chrome: SIDES.map((side) => disc(0.0055, 0.003, side * 0.036, -0.037, 0.0005)),
    dark: SIDES.map((side) =>
      createPlate({
        halfWidth: 0.0035,
        halfHeight: 0.0008,
        radius: 0.0005,
        front: 0.0026,
        bevel: 0.0002,
        at: [side * 0.036, -0.037]
      })
    )
  };
  const clamp = {
    steel: [
      new THREE.CylinderGeometry(0.04, 0.036, 0.012, 24).translate(0, -0.066, -0.01),
      new THREE.CylinderGeometry(0.014, 0.014, 0.014, 6).translate(0, -0.054, 0.012)
    ],
    chrome: SIDES.map((side) =>
      new THREE.CylinderGeometry(0.007, 0.007, 0.012, 6).translate(
        side * 0.028,
        -0.056,
        0.008
      )
    )
  };
  return [placeParts(box, CENTRE.place, CENTRE.tilt), clamp];
}

// Glossy tubes that rise from the grips to the box in the middle.
function createTubes() {
  return SIDES.map((side) =>
    limb([side * 0.158, 0, 0], [side * 0.035, 0.017, -0.012], 0.0215, { sides: 18 })
  );
}

// Clutch lever with the bracket that it turns on, on the left.
function createClutch() {
  const bracket = [0.012, 0.024].map((y) =>
    [
      [-0.075, -0.016],
      [-0.165, -0.016],
      [-0.165, -0.07],
      [-0.075, -0.016]
    ].map(([x, z]) => [x, y, z])
  );
  const middle = bracket[1].map(() => [-0.135, 0.024, -0.034]);
  const lever = [
    [-0.15, 0.016, -0.056],
    [-0.2, 0.016, -0.078],
    [-0.27, 0.01, -0.076],
    [-0.35, 0.004, -0.082]
  ];
  return {
    black: [loft([...bracket, bracket[1], middle])],
    chrome: [
      tube(lever, 0.0062),
      new THREE.SphereGeometry(0.009, 12, 8).translate(...lever[3])
    ]
  };
}

// Body of a switch box, with a screw in two of its corners.
function createSwitchBox() {
  const { face } = SWITCHES;
  return {
    black: [
      createPlate({
        halfWidth: 0.051,
        halfHeight: 0.0275,
        radius: 0.006,
        back: face - 0.036,
        front: face,
        bevel: 0.003
      })
    ],
    steel: SIDES.map((side) => disc(0.0026, 0.002, side * 0.0455, -0.022, face))
  };
}

// Knob or rocker that stands out of a switch box.
function createRocker(x, y, halfWidth, halfHeight) {
  const { face } = SWITCHES;
  return createPlate({
    halfWidth,
    halfHeight,
    radius: 0.002,
    back: face,
    front: face + 0.005,
    bevel: 0.0015,
    at: [x, y]
  });
}

// Indicator switch, light button and the ring around the horn button.
function createLeftSwitches() {
  const { face } = SWITCHES;
  const horn = HORN.place[0] + SWITCHES.x;
  return {
    parts: {
      ...createSwitchBox(),
      rubber: [
        createRocker(0.014, -0.012, 0.011, 0.006),
        disc(0.0075, 0.012, 0.037, -0.005, face + 0.002),
        disc(HORN.radius + 0.0045, 0.008, horn, 0, face)
      ]
    },
    signs: [
      createSign('arrows', 0.021, 0.014, 0.01, face + 0.0006),
      createSign('lamp', 0.014, 0.037, 0.014, face + 0.0006)
    ]
  };
}

// Wiper knob, two rockers and a second horn button.
function createRightSwitches() {
  const { face } = SWITCHES;
  return {
    parts: {
      ...createSwitchBox(),
      rubber: [
        disc(0.0095, 0.014, -0.033, -0.006, face + 0.002),
        createRocker(-0.009, -0.005, 0.0075, 0.013),
        createRocker(0.011, -0.005, 0.0075, 0.013),
        disc(0.0085, 0.012, 0.034, -0.006, face + 0.002)
      ]
    },
    signs: [
      createSign('wiper', 0.015, -0.033, 0.014, face + 0.0006),
      createSign('light', 0.012, -0.009, 0.0165, face + 0.0006),
      createSign('lamp', 0.012, 0.011, 0.0165, face + 0.0006),
      createSign('horn', 0.015, 0.034, 0.0135, face + 0.0006)
    ]
  };
}

// The whole bar in a `group` at its place. `hornCap` is the part of the horn button that goes in.
// `print` is the material from dials.js.
export function createHandlebar(print) {
  const { x, y, z } = SWITCHES;
  const boxes = [createLeftSwitches(), createRightSwitches()].map(({ parts, signs }, i) =>
    placeParts({ ...parts, signs }, [SIDES[i] * x, y, z], HORN.tilt)
  );
  const signs = mergeGeometries(boxes.flatMap((box) => box.signs));
  const group = mergeColoured(COCKPIT_COLOURS, [
    { body: createTubes(), rubber: SIDES.map(createGrip) },
    ...createCentre(),
    createClutch(),
    ...boxes
  ]);
  group.children[0].material.side = THREE.DoubleSide;

  const hornCap = new THREE.Mesh(createHornCap(HORN.radius, HORN.depth), print);
  const horn = new THREE.Group().add(hornCap);
  horn.position.set(...HORN.place);
  horn.rotation.x = HORN.tilt;
  group.add(new THREE.Mesh(signs, print), horn);
  group.position.set(0, HANDLEBAR.y, HANDLEBAR.z);

  // Turns the bar by `barTurn` radians, lifts it by `barLift` metres and pushes the horn button in by
  // `press`, from 0 to 1.
  function update({ barTurn, barLift, press }) {
    group.rotation.y = barTurn;
    group.position.y = HANDLEBAR.y + barLift;
    hornCap.position.z = -HORN.travel * press;
  }

  return { group, painted: group.children[0], update };
}
