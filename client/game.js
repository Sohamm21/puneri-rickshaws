import { PHYSICS, RICKSHAW, STREET } from '../shared/config.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';
import { createTraffic } from '../shared/traffic/traffic.js';
import { createFixedTimestep } from './fixedTimestep.js';
import { createCameraDrag } from './input/cameraDrag.js';
import { createKeyboard } from './input/keyboard.js';
import { createDriving } from './rickshaw/driving.js';
import { createEngine } from './rickshaw/engine.js';
import { createExhaustSmoke } from './rickshaw/exhaustSmoke.js';
import { createGutkaSpit } from './rickshaw/gutkaSpit.js';
import { createIgnition } from './rickshaw/ignition.js';
import { interpolateState } from './rickshaw/interpolateState.js';
import { createRickshawModel } from './rickshaw/model.js';
import { createRideHeight } from './rickshaw/rideHeight.js';
import { createSmokeView } from './rickshaw/smokeView.js';
import { createSpitView } from './rickshaw/spitView.js';
import { createWheelBumps } from './rickshaw/wheelBumps.js';
import { createChaseCamera } from './world/chaseCamera.js';
import { createMenuCamera } from './world/menuCamera.js';
import { createParkedScooters } from './world/parkedScooters.js';
import { createPhysicsWorld } from './world/physics.js';
import { createScene } from './world/scene.js';
import { enableShadows } from './world/sun.js';
import { createSpitTargets } from './world/spitTargets.js';
import { createStreet } from './world/street/index.js';
import { addStreetColliders } from './world/streetColliders.js';
import { createTrafficContact } from './world/traffic/trafficContact.js';
import { createTrafficView } from './world/traffic/trafficView.js';

const HANDS_OFF = { throttle: 0, brake: 0, steer: 0 };

// Builds the street and keeps it running. Until somebody drives, it is the moving picture behind
// the menus. `onHorn` is called each time the driver presses the horn, `onSpit` when he spits,
// `onSpitHit` with the person or vehicle that it lands on, as in spitTargets.js,
// `onScooterKnock` with how hard a parked scooter is knocked, from 0 to 1, and
// `onEngineStarted` when the engine runs and the rickshaw can move. From then on `onEngineTurn`
// gets the engine's { revs, load } every frame.
export async function createGame(
  container,
  { onHorn, onSpit, onSpitHit, onScooterKnock, onEngineStarted, onEngineTurn }
) {
  let isDriving = false;
  const { scene, camera, renderer, sun } = createScene(container);
  const world = await createPhysicsWorld();
  const map = loadFcRoad();
  addStreetColliders(world, map);
  const parkedScooters = createParkedScooters(
    world,
    map.road,
    map.surfaceHeightAt,
    map.layout.parkedScooters,
    onScooterKnock
  );
  const street = createStreet(map, {
    onKnockdown: () => driving.loseSpeed(RICKSHAW.speedAfterHit)
  });
  const traffic = createTraffic(map.road);
  const trafficView = createTrafficView(traffic);
  scene.add(street.group, trafficView.group);

  const spawn = map.road.at(STREET.spawnDistance);
  const gutka = createGutkaSpit(map.surfaceHeightAt, {
    onSpit,
    onHit: onSpitHit,
    getTargets: createSpitTargets(traffic, street.getPeopleNear)
  });
  const spitView = createSpitView(gutka);
  const keyboard = createKeyboard({ onHorn: honk, onSpit: gutka.start });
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
  const engine = createEngine();
  const ignition = createIgnition(onEngineStarted);
  const smoke = createExhaustSmoke();
  const smokeView = createSmokeView(smoke.puffs);
  scene.add(rickshaw.root, smokeView.mesh, spitView.group);

  let previousState = driving.getState();
  let currentState = previousState;

  // Sounds the horn, and lets everyone in front of the rickshaw react to it.
  function honk() {
    onHorn();
    traffic.honk(currentState);
    street.honk(currentState);
  }

  const advancePhysics = createFixedTimestep({
    timestep: PHYSICS.timestep,
    maxFrameTime: PHYSICS.maxFrameTime,
    step(dt) {
      driving.update(ignition.isCranking() ? HANDS_OFF : keyboard.read(), dt);
      traffic.update(dt, {
        rickshaws: [currentState],
        people: street.getPeopleInTraffic(),
        obstacles: parkedScooters.getObstacles()
      });
      world.step();
      keepOutOfTraffic(dt);
      previousState = currentState;
      currentState = driving.getState();
      parkedScooters.update(currentState, dt);
    }
  });

  let lastTime = null;
  // The browser's own frame time is steadier than reading the clock, which avoids judder.
  renderer.setAnimationLoop((now) => {
    const frameTime = lastTime === null ? 0 : (now - lastTime) / 1000;
    lastTime = now;

    ignition.update(frameTime);
    const progress = advancePhysics(frameTime);
    const visibleState = interpolateState(previousState, currentState, progress);
    const bump = updateWheelBumps(visibleState, street.getPeopleOnRoad(), frameTime);
    const drawnState = applyRideHeight(visibleState, frameTime);
    rickshaw.update(drawnState, { bump, lean: gutka.getLean() }, frameTime);
    gutka.update(drawnState, rickshaw.getMouth(), frameTime);
    spitView.update();
    smoke.update(drawnState, frameTime, ignition.getSmoke());
    smokeView.update();
    if (isDriving && !ignition.isCranking()) {
      onEngineTurn(engine.update(visibleState.speed, keyboard.read(), frameTime));
    }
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
    parkedScooters.getMoved(progress).forEach(street.moveScooter);
    renderer.render(scene, camera);
  });

  // Starts the engine and hands the controls to the driver, or takes them back and parks the
  // rickshaw for the menus.
  function setDriving(isOn) {
    isDriving = isOn;
    keyboard.setEnabled(isOn);
    if (isOn) {
      engine.reset();
      ignition.start();
      return;
    }
    ignition.cancel();
    driving.returnToStart();
    parkedScooters.reset();
    // Both states move, or the rickshaw would be drawn sliding across the street.
    currentState = driving.getState();
    previousState = currentState;
  }

  return { setDriving };
}
