import { PHYSICS, RICKSHAW, STREET } from '../shared/config.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';
import { createTraffic } from '../shared/traffic/traffic.js';
import { createFixedTimestep } from './fixedTimestep.js';
import { createCameraDrag } from './input/cameraDrag.js';
import { createKeyboard } from './input/keyboard.js';
import { createDriving } from './rickshaw/driving.js';
import { createExhaustSmoke } from './rickshaw/exhaustSmoke.js';
import { interpolateState } from './rickshaw/interpolateState.js';
import { createRickshawModel } from './rickshaw/model.js';
import { createRideHeight } from './rickshaw/rideHeight.js';
import { createSmokeView } from './rickshaw/smokeView.js';
import { createWheelBumps } from './rickshaw/wheelBumps.js';
import { createChaseCamera } from './world/chaseCamera.js';
import { createMenuCamera } from './world/menuCamera.js';
import { createPhysicsWorld } from './world/physics.js';
import { createScene } from './world/scene.js';
import { enableShadows } from './world/sun.js';
import { createStreet } from './world/street/index.js';
import { addStreetColliders } from './world/streetColliders.js';
import { createTrafficContact } from './world/traffic/trafficContact.js';
import { createTrafficView } from './world/traffic/trafficView.js';

// Builds the street and keeps it running. Until somebody drives, it is the moving picture behind
// the menus. `onHorn` is called each time the driver presses the horn.
export async function createGame(container, { onHorn }) {
  let isDriving = false;
  const { scene, camera, renderer, sun } = createScene(container);
  const world = await createPhysicsWorld();
  const map = loadFcRoad();
  addStreetColliders(world, map);
  const street = createStreet(map, {
    onKnockdown: () => driving.loseSpeed(RICKSHAW.speedAfterHit)
  });
  const traffic = createTraffic(map.road);
  const trafficView = createTrafficView(traffic);
  scene.add(street.group, trafficView.group);

  const spawn = map.road.at(STREET.spawnDistance);
  const keyboard = createKeyboard({ onHorn });
  const cameraDrag = createCameraDrag(renderer.domElement);
  const driving = createDriving(world, spawn);
  const keepOutOfTraffic = createTrafficContact(traffic, driving);
  const rickshaw = createRickshawModel();
  const chaseCamera = createChaseCamera(camera, spawn.yaw);
  const menuCamera = createMenuCamera(camera);
  const applyRideHeight = createRideHeight(map.surfaceHeightAt);
  const updateWheelBumps = createWheelBumps(() =>
    driving.loseSpeed(RICKSHAW.bump.speedAfterWheel)
  );
  enableShadows(rickshaw.root);
  const smoke = createExhaustSmoke();
  const smokeView = createSmokeView(smoke.puffs);
  scene.add(rickshaw.root, smokeView.mesh);

  let previousState = driving.getState();
  let currentState = previousState;

  const advancePhysics = createFixedTimestep({
    timestep: PHYSICS.timestep,
    maxFrameTime: PHYSICS.maxFrameTime,
    step(dt) {
      driving.update(keyboard.read(), dt);
      traffic.update(dt, {
        rickshaws: [currentState],
        people: street.getPeopleInTraffic()
      });
      world.step();
      keepOutOfTraffic(dt);
      previousState = currentState;
      currentState = driving.getState();
    }
  });

  let lastTime = null;
  // The browser's own frame time is steadier than reading the clock, which avoids judder.
  renderer.setAnimationLoop((now) => {
    const frameTime = lastTime === null ? 0 : (now - lastTime) / 1000;
    lastTime = now;

    const progress = advancePhysics(frameTime);
    const visibleState = interpolateState(previousState, currentState, progress);
    const bump = updateWheelBumps(visibleState, street.getPeopleOnRoad(), frameTime);
    const drawnState = applyRideHeight(visibleState, frameTime);
    rickshaw.update(drawnState, bump, frameTime);
    smoke.update(drawnState, frameTime);
    smokeView.update();
    // The camera ignores kerbs and most of each bump, so the whole view does not bounce.
    const cameraY = visibleState.y + bump.lift * RICKSHAW.bump.cameraShare;
    const drag = cameraDrag.read();
    if (isDriving) {
      chaseCamera.update(
        { ...visibleState, y: cameraY },
        drag,
        frameTime,
        street.getClearDistance
      );
    } else {
      menuCamera.update(visibleState, frameTime);
    }
    sun.follow(visibleState);
    street.update(visibleState, frameTime, traffic.vehicles);
    street.showSignals(traffic.getSignalColours());
    trafficView.update(progress, frameTime);
    renderer.render(scene, camera);
  });

  // Hands the controls to the driver, or takes them back and parks the rickshaw for the menus.
  function setDriving(isOn) {
    isDriving = isOn;
    keyboard.setEnabled(isOn);
    if (isOn) return;
    driving.returnToStart();
    // Both states move, or the rickshaw would be drawn sliding across the street.
    currentState = driving.getState();
    previousState = currentState;
  }

  return { setDriving };
}
