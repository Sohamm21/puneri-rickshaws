import { PHYSICS } from '../shared/config.js';
import { createKeyboard } from './input/keyboard.js';
import { createDriving } from './rickshaw/driving.js';
import { createRickshawModel } from './rickshaw/model.js';
import { createChaseCamera } from './world/chaseCamera.js';
import { createPhysicsWorld } from './world/physics.js';
import { createScene } from './world/scene.js';

function interpolate(from, to, alpha) {
  const mix = (a, b) => a + (b - a) * alpha;
  const turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
  return {
    x: mix(from.x, to.x),
    y: mix(from.y, to.y),
    z: mix(from.z, to.z),
    yaw: from.yaw + turn * alpha,
    speed: mix(from.speed, to.speed),
    steer: mix(from.steer, to.steer),
    tilt: mix(from.tilt, to.tilt)
  };
}

async function main() {
  const { scene, camera, renderer } = createScene(document.getElementById('app'));
  const world = await createPhysicsWorld();
  const keyboard = createKeyboard();
  const driving = createDriving(world);
  const model = createRickshawModel();
  const chaseCamera = createChaseCamera(camera);
  scene.add(model.root);

  let previous = driving.getState();
  let current = previous;
  let accumulator = 0;
  let lastTime = performance.now();

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const frameTime = Math.min((now - lastTime) / 1000, PHYSICS.maxFrameTime);
    lastTime = now;
    accumulator += frameTime;

    while (accumulator >= PHYSICS.timestep) {
      driving.update(keyboard.read(), PHYSICS.timestep);
      world.step();
      previous = current;
      current = driving.getState();
      accumulator -= PHYSICS.timestep;
    }

    const state = interpolate(previous, current, accumulator / PHYSICS.timestep);
    model.update(state, frameTime);
    chaseCamera.update(state, frameTime);
    renderer.render(scene, camera);
  });
}

main();
