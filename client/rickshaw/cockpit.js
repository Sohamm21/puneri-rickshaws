import * as THREE from 'three';
import { createCanvasTexture } from '../canvasTexture.js';
import { box, cushion, disc, limb, loft, mergeParts, tube } from '../geometry.js';
import { createCabin } from './cabin.js';
import { createMirror, createWiper } from './front.js';
import { FRONT, getFrontPoint } from './frontShape.js';
import { createHood } from './hood.js';

// What the driver sees around him. It stands in for the parts of the body that would hide the road
// or lie below the picture. All sizes are in metres. x is right, y is up and -z is the front.

const SIDES = [-1, 1];
const { smoothstep } = THREE.MathUtils;
// Middle of the handlebar, and how far out the hands hold it. It is higher than the one seen from
// outside, or both hands would be below the picture.
export const HANDLEBAR = { y: 1.13, z: -0.64, hand: 0.26, turn: 0.32 };
// How much higher the front of the roof is, so that it stays out of the view of the road.
const ROOF_LIFT = 0.1;
const DASHBOARD = { topY: 1.04, edgeZ: -0.78, faceZ: -0.73, bottomY: 0.5 };
const DIAL = { place: [0, 1.125, -0.86], tilt: -0.34, radius: 0.058, pixels: 256 };
// The horn button on the left switch, how far it goes in, and how far it is turned up to the eyes of
// the driver. The thumb reaches it from the grip.
const HORN = {
  place: [-0.147, 0.021, 0.026],
  radius: 0.019,
  depth: 0.016,
  travel: 0.007,
  tilt: -0.75
};
const THUMB_THICKNESS = 0.007;
const SPEEDOMETER = { most: 80, step: 10, from: 2.3, to: -2.3 };
// Parts of the body that are not drawn from inside, but still throw their shadows.
const REPLACED = ['yellow', 'hood', 'trim', 'chrome'];

// Where the tip of the thumb is while it holds the horn button in, from the middle of the handlebar.
export function getHornTouch() {
  const height = HORN.depth / 2 - HORN.travel + THUMB_THICKNESS;
  return new THREE.Vector3(-HORN.radius * 0.3, 0, height)
    .applyAxisAngle(new THREE.Vector3(1, 0, 0), HORN.tilt)
    .add(new THREE.Vector3(...HORN.place));
}

// How far the needle is turned from pointing up, for a speed in metres per second.
export function getNeedleTurn(speed) {
  const { most, from, to } = SPEEDOMETER;
  const share = Math.min(1, (Math.abs(speed) * 3.6) / most);
  return from + (to - from) * share;
}

// White numbers and marks on black, for the face of the speedometer.
function drawDial(context, size) {
  const { most, step, from, to } = SPEEDOMETER;
  const middle = size / 2;
  context.fillStyle = '#0b0c0e';
  context.fillRect(0, 0, size, size);
  context.translate(middle, middle);
  context.fillStyle = context.strokeStyle = '#f1efe6';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `bold ${size * 0.105}px Arial, sans-serif`;
  for (let speed = 0; speed <= most; speed += step / 2) {
    const angle = from + ((to - from) * speed) / most;
    const [across, up] = [-Math.sin(angle), -Math.cos(angle)];
    const isNumbered = speed % step === 0;
    const inner = isNumbered ? 0.38 : 0.42;
    context.lineWidth = isNumbered ? 5 : 3;
    context.beginPath();
    context.moveTo(across * size * inner, up * size * inner);
    context.lineTo(across * size * 0.46, up * size * 0.46);
    context.stroke();
    if (isNumbered) context.fillText(speed, across * size * 0.29, up * size * 0.29);
  }
  context.font = `${size * 0.075}px Arial, sans-serif`;
  context.fillText('km/h', 0, size * 0.36);
}

// Round speedometer in its housing on the dashboard. `needle` turns about z.
function createSpeedometer(materials) {
  const { place, tilt, radius, pixels } = DIAL;
  const map = createCanvasTexture(pixels, pixels, (context) => drawDial(context, pixels));
  map.anisotropy = 4;
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 32),
    new THREE.MeshStandardMaterial({
      map,
      roughness: 0.6,
      emissive: 0xffffff,
      emissiveMap: map,
      emissiveIntensity: 0.3
    })
  );
  const needle = new THREE.Mesh(
    box(0.004, 0.052, 0.002, 0, 0.018, 0.003),
    new THREE.MeshStandardMaterial({ color: 0xe2401c, emissive: 0x7a1c08 })
  );
  const housing = mergeParts(materials, [
    {
      trim: [
        new THREE.CylinderGeometry(radius + 0.012, radius + 0.02, 0.07, 32)
          .rotateX(Math.PI / 2)
          .translate(0, 0, -0.037),
        disc(0.008, 0.008, 0, 0, 0.004)
      ],
      chrome: [new THREE.TorusGeometry(radius + 0.003, 0.004, 8, 40)]
    }
  ]);
  const group = new THREE.Group().add(housing, face, needle);
  group.position.set(...place);
  group.rotation.x = tilt;
  return { group, needle };
}

// White horn on red, for the face of the horn button.
function drawHornSign(context, size) {
  context.fillStyle = '#c2261c';
  context.fillRect(0, 0, size, size);
  context.scale(size, size);
  context.fillStyle = context.strokeStyle = '#fbf6ea';
  context.beginPath();
  context.moveTo(0.24, 0.43);
  context.lineTo(0.38, 0.43);
  context.lineTo(0.6, 0.27);
  context.lineTo(0.6, 0.73);
  context.lineTo(0.38, 0.57);
  context.lineTo(0.24, 0.57);
  context.fill();
  context.lineWidth = 0.05;
  context.beginPath();
  context.arc(0.6, 0.5, 0.17, -0.9, 0.9);
  context.stroke();
}

// Round button that faces the driver. `cap` is the part that goes in.
function createHornButton(materials) {
  const { place, radius, depth, tilt } = HORN;
  const map = createCanvasTexture(128, 128, (context) => drawHornSign(context, 128));
  const cap = new THREE.Group().add(
    new THREE.Mesh(
      disc(radius, depth, 0, 0, 0),
      new THREE.MeshStandardMaterial({ color: 0xa31c14, roughness: 0.45 })
    ),
    new THREE.Mesh(
      new THREE.CircleGeometry(radius * 0.96, 24).translate(0, 0, depth / 2 + 0.0005),
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.45,
        emissive: 0xffffff,
        emissiveMap: map,
        emissiveIntensity: 0.25
      })
    )
  );
  const rim = mergeParts(materials, [
    { trim: [disc(radius + 0.006, 0.012, 0, 0, -0.006)] }
  ]);
  const group = new THREE.Group().add(rim, cap);
  group.position.set(...place);
  group.rotation.x = tilt;
  return { group, cap };
}

// Bar with rubber grips, levers, switches and a cowl in the middle, around its own middle.
function createHandlebar(materials) {
  const sides = SIDES.map((side) => ({
    trim: [
      limb([side * 0.17, 0, 0], [side * 0.335, 0, 0], 0.02, { sides: 14 }),
      ...[0.165, 0.34].map((x) =>
        disc(0.027, 0.012, 0, 0, 0)
          .rotateY(Math.PI / 2)
          .translate(side * x, 0, 0)
      ),
      cushion(0.055, 0.052, 0.06, side * 0.135, 0, -0.005)
    ],
    chrome: [
      limb([side * 0.13, 0.004, -0.045], [side * 0.2, 0.004, -0.075], 0.006),
      limb([side * 0.2, 0.004, -0.075], [side * 0.35, 0.002, -0.07], 0.006)
    ]
  }));
  const middle = {
    chrome: [limb([-0.16, 0, 0], [0.16, 0, 0], 0.014)],
    trim: [
      new THREE.SphereGeometry(1, 24, 14)
        .scale(0.085, 0.028, 0.055)
        .translate(0, -0.012, 0),
      limb([0, -0.03, -0.01], [0, -0.5, -0.2], 0.032)
    ]
  };
  const group = mergeParts(materials, [...sides, middle]);
  group.position.set(0, HANDLEBAR.y, HANDLEBAR.z);
  return group;
}

// Dashboard from the bottom of the glass to the driver's knees, with a rounded edge.
function createDashboard() {
  const { topY, edgeZ, faceZ, bottomY } = DASHBOARD;
  const columns = Array.from({ length: 33 }, (_, i) => i / 16 - 1);
  const top = columns.map((turn) => getFrontPoint(turn, topY, -0.015));
  const levels = [
    [topY + 0.004, (edgeZ - 1.1) / 2],
    [topY, edgeZ],
    [topY - 0.012, edgeZ + 0.03],
    [topY - 0.04, faceZ],
    [bottomY, faceZ]
  ];
  const rows = levels.map(([y, z]) =>
    top.map(([x, , front]) => [x, y, Math.max(front, z)])
  );
  return loft([top, ...rows]);
}

// Slim posts beside the windscreen and a slim edge above it.
function createFrame() {
  const topY = FRONT.topY + ROOF_LIFT - 0.012;
  const corner = (side) => [side * 0.535, topY, -0.85];
  return [
    ...SIDES.map((side) =>
      limb([side * 0.548, DASHBOARD.topY - 0.03, -0.9], corner(side), 0.017)
    ),
    tube(
      [
        corner(-1),
        [-0.45, topY, -0.955],
        [0, topY, -0.985],
        [0.45, topY, -0.955],
        corner(1)
      ],
      0.016
    )
  ];
}

// Raises the front of a piece of the hood, without a step to the rest of it.
function liftFront(geometry) {
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const share = smoothstep(y, 1.3, 1.5) * smoothstep(-position.getZ(i), -0.1, 0.7);
    position.setY(i, y + ROOF_LIFT * share);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// The hood with more room at the front.
function createRoomyHood() {
  return createHood().map((part) =>
    Object.fromEntries(
      Object.entries(part).map(([name, geometries]) => [name, geometries.map(liftFront)])
    )
  );
}

// The view from the driver's seat. `outside` are the materials of the body.
export function createCockpit(outside) {
  const materials = Object.fromEntries(
    REPLACED.map((name) => [name, outside[name].clone()])
  );
  const frontEdge = Array.from({ length: 15 }, (_, i) =>
    getFrontPoint((i / 7 - 1) * 0.75, DASHBOARD.topY + 0.002, 0.004)
  );
  const surroundings = mergeParts(materials, [
    createCabin(),
    ...createRoomyHood(),
    ...SIDES.map(createMirror),
    {
      yellow: [tube(frontEdge, 0.008)],
      trim: [
        createDashboard(),
        ...createFrame(),
        createWiper().translate(0, -0.03, 0),
        ...SIDES.map((side) =>
          limb([side * 0.565, 1.16, -0.74], [side * 0.555, 1.0, -0.74], 0.011)
        ),
        cushion(0.17, 0.1, 0.12, 0, 1.04, -0.89),
        cushion(0.15, 0.1, 0.1, 0.34, 1.075, -0.86)
      ]
    }
  ]);
  const handlebar = createHandlebar(materials);
  const horn = createHornButton(materials);
  handlebar.add(horn.group);
  const { group: speedometer, needle } = createSpeedometer(materials);
  const group = new THREE.Group().add(surroundings, handlebar, speedometer);
  group.visible = false;

  // Swaps the body for the cockpit, or back.
  function setVisible(isVisible) {
    group.visible = isVisible;
    outside.glass.visible = !isVisible;
    for (const name of REPLACED) {
      outside[name].colorWrite = !isVisible;
      outside[name].depthWrite = !isVisible;
    }
  }

  // Shows the speed, the bar turned by `barTurn` radians and lifted by `barLift` metres, and the
  // horn button pushed in by `press`, from 0 to 1.
  function update(speed, { barTurn, barLift, press }) {
    needle.rotation.z = getNeedleTurn(speed);
    handlebar.rotation.y = barTurn;
    handlebar.position.y = HANDLEBAR.y + barLift;
    horn.cap.position.z = -HORN.travel * press;
  }

  return { group, setVisible, update };
}
