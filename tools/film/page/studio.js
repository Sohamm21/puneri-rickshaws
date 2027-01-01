import { Euler, Vector3 } from 'three';
import { getBreakerHeight } from '../../../shared/street/speedBreakers.js';
import { getPotholeDepth } from '../../../shared/street/potholes.js';
import { createActors } from './actors.js';
import { countCrashes, countShortArms, createCameraCheck } from './check.js';
import { createEffects } from './effects/index.js';
import { placeCamera } from './lens.js';
import { createOverlay } from './overlay.js';
import { createPicture } from './picture.js';

// Shadows of the sun are finer here than in the game.
const SHADOW_SIZE = 4096;
// So they can start right below a wheel, without the gap that hides flicker in the game.
const SHADOW_GAP = { bias: -0.0005, normalBias: 0.035 };

// How high the tar is on average, in metres.
const LEVEL = 0.1;

// Films shots of shots/ on the street of the `game`. `stage` are the parts of it from client/inspector.js.
export function createStudio({ game, clock, stage, map }) {
  const { scene, camera, renderer } = stage;
  const canvas = renderer.domElement;
  const size = { width: canvas.width, height: canvas.height };
  const getGround = (x, z) =>
    map.surfaceHeightAt(x, z) +
    getBreakerHeight(map.speedBreakers, x, z) -
    getPotholeDepth(map.potholes, x, z);
  const effects = createEffects(stage, getGround);
  const picture = createPicture(renderer, effects);
  const overlay = createOverlay(size);
  const actors = createActors(stage, game);
  const getTouched = createCameraCheck(stage);
  let shot = null;
  // Seconds of the street and of the film since the start of the shot.
  let time = 0;
  let filmTime = 0;
  // What placeCamera and picture.js need for the next look, or null while nothing is drawn.
  let look = null;

  const light = scene.children.find((object) => object.isDirectionalLight);
  light.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  Object.assign(light.shadow, SHADOW_GAP);
  light.shadow.map?.dispose();
  light.shadow.map = null;

  // A place on the main road, `along` it and `offset` metres to the right of its middle, `height` above the ground.
  function at(along, offset = 0, height = 0) {
    const { x, z, yaw } = map.road.at(along, offset);
    return { x, y: getGround(x, z) + height, z, yaw };
  }

  // The same for the camera and what it looks at: `height` above a level that has no bumps, breakers or kerbs, which
  // would make the picture jump.
  const over = (along, offset = 0, height = 0) => ({
    ...at(along, offset),
    y: LEVEL + height
  });
  const getLevel = () => LEVEL;

  // The same for the points { t, along, offset } of a track.
  const onRoad = (points) =>
    points.map(({ t, along, offset }) => {
      const { x, z } = map.road.at(along, offset);
      return { t, x, z };
    });

  const kit = { at, over, getLevel, onRoad, map, effects, actors, getGround, stage };

  const renderStreet = renderer.render.bind(renderer);
  renderer.render = (what, through) => {
    const isPicture = what === scene && through === camera && !renderer.getRenderTarget();
    if (!isPicture) renderStreet(what, through);
    else if (look) picture.add(scene, camera, 1 / look.of);
  };
  window.inspect.onDraw = () => {
    const view = shot.view(time, filmTime);
    placeCamera(camera, view, {
      ...look,
      time: filmTime,
      size,
      of: look?.of ?? 1,
      look: look?.look ?? 0,
      turn: look?.turn ?? 0
    });
    if (look) effects.show(camera, size.height, view.from);
  };

  // Lets the street live on for `seconds` of its own time.
  function advance(seconds) {
    time += seconds;
    actors.move(time, clock.getSeconds() + seconds);
    shot.act?.(time, seconds);
    effects.update(seconds);
    effects.setLamps(shot.lamps?.() ?? [actors.getHero()], shot.timeOfDay !== 'day');
    clock.step(seconds);
  }

  function advanceUnseen(seconds, longest) {
    look = null;
    const steps = Math.ceil(seconds / longest - 1e-6);
    for (let i = 0; i < steps; i++) advance(seconds / steps);
  }

  const getRate = () => shot.rate?.(filmTime) ?? 1;

  // Gets everybody into their places, and lets the street live for a moment before the camera runs.
  // `before` are the seconds that the film begins before the shot.
  function begin(newShot, before) {
    shot = newShot;
    const { warmUp = 1.5 } = shot;
    time = (shot.from ?? 0) - warmUp;
    filmTime = -before;
    effects.clear();
    effects.setTimeOfDay(shot.timeOfDay);
    actors.begin(shot.cast, time);
    shot.prepare?.();
    game.setCovered(false);
    clock.step(0);
    advanceUnseen(warmUp - before * getRate(), 1 / 60);
  }

  // Lets one picture of the film go by without drawing it.
  function skip(seconds, longest) {
    advanceUnseen(seconds * getRate(), longest);
    filmTime += seconds;
  }

  // Draws the picture `number`, which lasts so many `seconds` of the film.
  function expose(number, seconds, { looks, shutter }) {
    const whole = seconds * getRate();
    picture.begin();
    for (let i = 0; i < looks; i++) {
      look = { look: i, of: looks, turn: number * 1.7 };
      advance((whole * shutter) / looks);
    }
    // Longer steps would let vehicles tremble, because the game moves them in steps of its own.
    advanceUnseen(whole * (1 - shutter), 1 / 240);
    filmTime += seconds;
    const words = shot.paint ? overlay.draw(shot.paint, filmTime) : null;
    picture.finish(number, shot.finish, words);
  }

  // Where the camera is and looks, and where in the picture the vehicle of the player is, to check that nothing jumps.
  function measure() {
    const { x, y, z } = camera.position;
    const {
      x: pitch,
      y: yaw,
      z: roll
    } = new Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    const seen = stage.getRide().model.root.getWorldPosition(new Vector3());
    seen.project(camera);
    const faults = [];
    const touched = getTouched();
    if (touched) faults.push(`the camera touches ${touched}`);
    if (countCrashes(actors.getAll()) > 0) faults.push('vehicles are in each other');
    if (countShortArms(shot.figures ?? []) > 0) faults.push('a hand does not reach');
    const angles = { yaw, pitch, roll, angle: camera.fov };
    return { x, y, z, ...angles, heroX: seen.x, heroY: seen.y, faults };
  }

  return { kit, canvas, begin, skip, expose, measure };
}
