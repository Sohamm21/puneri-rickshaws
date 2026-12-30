import * as THREE from 'three';
import { createBikeModel } from '../bike/model.js';
import { loadSignFont } from '../signwriting.js';
import { createRickshawModel } from '../rickshaw/model.js';
import { pause } from '../pause.js';
import { getAlignment, getFraming } from './framing.js';
import { addReflections, createStudio } from './studio.js';
import { enableShadows } from '../world/sun.js';
import { getWeatherNoise } from '../world/weathering.js';

// The vehicle of the player in the menu, on a transparent background: the real model, which can be turned.

const MOST_PIXELS = 2;
const FIELD_OF_VIEW = 24;
// The turn for each side, in radians. A little askew, so that a long side is seen as well.
const TURNS = {
  auto: { front: 0.62, back: Math.PI - 0.24 },
  bike: { front: 0.62, back: Math.PI - 0.5 }
};
// Radians for each pixel of a drag, and how quickly it gets to a side that was asked for.
const DRAG = 0.009;
const TURN_SPEED = 7;
const CLOSE_ENOUGH = 0.002;
// Strength of the shadow below it, which would be too dark on the pale page.
const SHADOW = 0.6;
const STANDING = {
  auto: [
    { x: 0, y: 0, z: 0, yaw: 0, crossfall: 0, speed: 0, steer: 0, tilt: 0 },
    {
      bump: {
        lift: 0,
        pitch: 0,
        roll: 0,
        wheels: { front: 0, rearLeft: 0, rearRight: 0 }
      },
      bar: { turn: 0, lift: 0 },
      lean: 0
    },
    0
  ],
  bike: [{}, {}, 0]
};

const MODELS = {
  auto: () => createRickshawModel({ driverDetail: null, hasPlates: true }),
  bike: () => createBikeModel({ riderDetail: 'near' })
};

// Goes a `share` of the way from one number to another, and all of it once hardly anything is left.
function approach(from, to, share) {
  const left = to - from;
  return Math.abs(left) < CLOSE_ENOUGH ? to : from + left * share;
}

// Everything that the graphics card needs a picture for.
function listTextures(root) {
  const textures = new Set();
  root.traverse(({ material }) => material?.map && textures.add(material.map));
  return textures;
}

// Shows the player's vehicle on `canvas`, whose size comes from the page. `show` takes { vehicle, look, plate }: 'auto' or
// 'bike', a look of shared/looks.js and a number of shared/numberPlates.js, and can be called at every key press.
// `lookAt` turns it to its 'front' or 'back'. It draws only when something changes. Everything is built in small steps, so
// that the page goes on, and `ready` resolves once the first picture is there. Another vehicle stays in the picture until
// the new one can be drawn. Call `dispose` when the menu goes.
export function createGaragePreview(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.setClearColor(0x000000, 0);
  const scene = createStudio();
  let environment = null;
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.5, 40);
  const stage = new THREE.Group();
  scene.add(stage);
  const models = {};
  // The promise of each vehicle that is being built, or has been.
  const building = {};
  // What `show` was last called with.
  let wanted = null;
  // Called once after the next picture.
  let onPicture = null;
  let keepReady = null;
  let failReady = null;
  const ready = new Promise((resolve, reject) => {
    keepReady = resolve;
    failReady = reject;
  });
  // Every shape that was drawn, also those of looks shown before.
  const shapes = new Set();
  const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let vehicle = null;
  let turn = TURNS.auto.front;
  // Which side was asked for last, or null once somebody has turned it by hand.
  let side = 'front';
  // From 0 for the whole vehicle to 1 for close to the text on the back of an auto.
  let closeness = 0;
  // Where it is turning to by itself, or null.
  let wantedTurn = null;

  const getWantedCloseness = () => (side === 'back' && vehicle === 'auto' ? 1 : 0);
  const isMoving = () => wantedTurn !== null || closeness !== getWantedCloseness();

  let frame = null;
  let lastTime = 0;
  let grabbed = null;
  let grabbedX = 0;
  let isGone = false;

  function placeCamera() {
    const { distance, aimY, pitch } = getFraming(vehicle, turn, {
      fieldOfView: (FIELD_OF_VIEW * Math.PI) / 180,
      aspect: camera.aspect,
      closeness: closeness * getAlignment(turn - TURNS[vehicle].back)
    });
    camera.position.set(
      0,
      aimY + Math.sin(pitch) * distance,
      -Math.cos(pitch) * distance
    );
    camera.lookAt(0, aimY, 0);
  }

  function draw(time) {
    frame = null;
    if (isGone || !vehicle) return;
    const dt = Math.min(0.05, (time - lastTime) / 1000);
    const share = isCalm.matches ? 1 : 1 - Math.exp(-TURN_SPEED * dt);
    if (wantedTurn !== null) {
      turn = approach(turn, wantedTurn, share);
      if (turn === wantedTurn) wantedTurn = null;
    }
    closeness = approach(closeness, getWantedCloseness(), share);
    lastTime = time;
    stage.rotation.y = turn;
    placeCamera();
    renderer.render(scene, camera);
    onPicture?.();
    onPicture = null;
    if (isMoving()) frame = requestAnimationFrame(draw);
  }

  // Draws once more, unless that is about to happen.
  function askForPicture() {
    if (frame !== null || isGone) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(draw);
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (isGone || !clientWidth || !clientHeight) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MOST_PIXELS));
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    askForPicture();
  }

  // The lamps of the vehicle that is still in the picture must not count, or the shaders would be made again.
  function prepareShaders(root) {
    stage.visible = false;
    const prepared = renderer.compileAsync(root, camera, scene);
    stage.visible = true;
    return prepared;
  }

  // Builds a vehicle in the look that is wanted, and lets the graphics card get everything ready for it.
  async function build(kind) {
    await pause();
    if (isGone) return;
    environment ??= addReflections(scene, renderer);
    await pause();
    if (isGone) return;
    const model = MODELS[kind]();
    await pause();
    if (isGone) return;
    enableShadows(model.root);
    model.shadow.material.opacity = SHADOW;
    model.update(...STANDING[kind]);
    await pause();
    if (isGone) return;
    model.setLook(wanted.look);
    model.setPlate(wanted.plate);
    await pause();
    if (isGone) return;
    await prepareShaders(model.root);
    for (const texture of listTextures(model.root)) {
      if (isGone) return;
      renderer.initTexture(texture);
      await pause();
    }
    if (isGone) return;
    models[kind] = model;
    model.root.visible = false;
    stage.add(model.root);
    if (wanted.vehicle === kind) dress();
    // Without this the promise would be kept before the picture is painted.
    await new Promise((resolve) => (onPicture = resolve));
  }

  function noteShapes() {
    stage.traverse(({ geometry }) => geometry && shapes.add(geometry));
  }

  // Shows what is wanted on a vehicle that has been built.
  function dress() {
    const { vehicle: kind, look, plate } = wanted;
    const model = models[kind];
    const isOther = vehicle !== kind;
    noteShapes();
    model.setLook(look);
    model.setPlate(plate);
    vehicle = kind;
    for (const [name, { root }] of Object.entries(models)) root.visible = name === kind;
    if (isOther && side) lookAt(side);
    else askForPicture();
  }

  function show(next) {
    if (isGone) return;
    wanted = next;
    const kind = next.vehicle;
    if (models[kind]) dress();
    else {
      building[kind] ??= build(kind);
      building[kind].then(keepReady, failReady);
    }
  }

  // Turns to a side the shorter way round.
  function lookAt(wantedSide) {
    side = wantedSide;
    const full = Math.PI * 2;
    const left = TURNS[vehicle ?? wanted?.vehicle ?? 'auto'][side] - turn;
    wantedTurn = turn + left - Math.round(left / full) * full;
    askForPicture();
  }

  function grab(event) {
    grabbed = event.pointerId;
    grabbedX = event.clientX;
    canvas.setPointerCapture(grabbed);
    wantedTurn = null;
  }
  function drag(event) {
    if (event.pointerId !== grabbed) return;
    // Looks at all of it again while it is turned by hand.
    side = null;
    turn += (event.clientX - grabbedX) * DRAG;
    grabbedX = event.clientX;
    askForPicture();
  }
  function letGo(event) {
    if (event.pointerId === grabbed) grabbed = null;
  }
  const listeners = {
    pointerdown: grab,
    pointermove: drag,
    pointerup: letGo,
    pointercancel: letGo
  };
  for (const [name, listener] of Object.entries(listeners))
    canvas.addEventListener(name, listener);
  // Dragging sideways turns the vehicle, and the page still scrolls up and down.
  canvas.style.touchAction = 'pan-y';
  // The letters for the text on the back come a moment later.
  loadSignFont().then(() => askForPicture());
  resize();

  function dispose() {
    if (isGone) return;
    isGone = true;
    onPicture?.();
    keepReady();
    if (frame !== null) cancelAnimationFrame(frame);
    for (const [name, listener] of Object.entries(listeners))
      canvas.removeEventListener(name, listener);
    // Also what the game shares with it, which then goes to the graphics card again. Otherwise the shared shapes
    // would hold on to this renderer.
    noteShapes();
    for (const shape of shapes) shape.dispose();
    getWeatherNoise().dispose();
    scene.traverse(({ material, skeleton, shadow }) => {
      material?.map?.dispose();
      material?.dispose();
      skeleton?.dispose();
      shadow?.dispose();
    });
    environment?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return { show, lookAt, resize, dispose, ready };
}
