import { PHYSICS } from '../shared/config.js';
import { createFixedTimestep } from './fixedTimestep.js';
import { createCameraDrag } from './input/cameraDrag.js';
import { createKeyboard } from './input/keyboard.js';
import { createDriving } from './rickshaw/driving.js';
import { interpolateState } from './rickshaw/interpolateState.js';
import { createRickshawModel } from './rickshaw/model.js';
import { showStartupError } from './ui/startupError.js';
import { createChaseCamera } from './world/chaseCamera.js';
import { createPhysicsWorld } from './world/physics.js';
import { createScene } from './world/scene.js';

async function startGame(container) {
  const { scene, camera, renderer } = createScene(container);
  const world = await createPhysicsWorld();
  const keyboard = createKeyboard();
  const cameraDrag = createCameraDrag(renderer.domElement);
  const driving = createDriving(world);
  const rickshaw = createRickshawModel();
  const chaseCamera = createChaseCamera(camera);
  scene.add(rickshaw.root);

  let previousState = driving.getState();
  let currentState = previousState;

  const advancePhysics = createFixedTimestep({
    timestep: PHYSICS.timestep,
    maxFrameTime: PHYSICS.maxFrameTime,
    step(dt) {
      driving.update(keyboard.read(), dt);
      world.step();
      previousState = currentState;
      currentState = driving.getState();
    }
  });

  let lastTime = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const frameTime = (now - lastTime) / 1000;
    lastTime = now;

    const progress = advancePhysics(frameTime);
    const visibleState = interpolateState(previousState, currentState, progress);
    rickshaw.update(visibleState, frameTime);
    chaseCamera.update(visibleState, cameraDrag.read(), frameTime);
    renderer.render(scene, camera);
  });
}

const container = document.getElementById('app');
startGame(container).catch((error) => {
  console.error('The game failed to start:', error);
  showStartupError(container);
});
