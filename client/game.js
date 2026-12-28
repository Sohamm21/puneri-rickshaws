import { ACCIDENT, CAMERA, DRIVER_CAMERA, PHYSICS, RICKSHAW } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { placeGarbage } from '../shared/street/garbage.js';
import { getPotholeDepth } from '../shared/street/potholes.js';
import { getBreakerHeight } from '../shared/street/speedBreakers.js';
import { getDirections } from '../shared/traffic/impact.js';
import { packCrash } from '../shared/traffic/crashMessage.js';
import { getTrafficBytes } from '../shared/traffic/snapshot.js';
import { createFixedTimestep } from './fixedTimestep.js';
import { createCameraDrag } from './input/cameraDrag.js';
import { createKeyboard } from './input/keyboard.js';
import { createCrosserSource } from './network/crosserSource.js';
import { createTrafficSource } from './network/trafficSource.js';
import { createDriving } from './rickshaw/driving.js';
import { createEngine } from './rickshaw/engine.js';
import { createExhaustSmoke } from './rickshaw/exhaustSmoke.js';
import { createGutkaSpit } from './rickshaw/gutkaSpit.js';
import { createHandlebarShake } from './rickshaw/handlebarShake.js';
import { createIgnition } from './rickshaw/ignition.js';
import { interpolateState } from './rickshaw/interpolateState.js';
import { createRickshawModel } from './rickshaw/model.js';
import { createRideHeight } from './rickshaw/rideHeight.js';
import { createSmokeView } from './rickshaw/smokeView.js';
import { createSpitView } from './rickshaw/spitView.js';
import { createSuspension } from './rickshaw/suspension.js';
import { createChaseCamera } from './world/chaseCamera.js';
import { DAYLIGHT } from './world/daylight.js';
import { createDriverCamera } from './world/driverCamera.js';
import { addGarbageColliders } from './world/garbageColliders.js';
import { createLampCasters } from './world/lampCasters.js';
import { createLampShadows } from './world/lampShadows.js';
import { createMenuCamera } from './world/menuCamera.js';
import { createParkedCars } from './world/parkedCars.js';
import { createParkedScooters } from './world/parkedScooters.js';
import { createPhysicsWorld } from './world/physics.js';
import { loadScans } from './world/scans.js';
import { createScene } from './world/scene.js';
import { enableShadows } from './world/sun.js';
import { createRivals } from './world/rivals/index.js';
import { createSpitTargets } from './world/spitTargets.js';
import { createStreet } from './world/street/index.js';
import { addStreetColliders } from './world/streetColliders.js';
import { createAccidents } from './world/traffic/accidents.js';
import { createAccidentView } from './world/traffic/accidentView.js';
import { createTrafficContact } from './world/traffic/trafficContact.js';
import { createTrafficView, getLean } from './world/traffic/trafficView.js';
import { warmUp } from './world/warmUp.js';

const HANDS_OFF = { throttle: 0, brake: 0, steer: 0 };

// Builds the street and keeps it running. Until somebody drives, it is the moving picture behind
// the menus. `onHorn` is called each time the driver presses the horn, `onSpit` when he spits,
// `onSpitHit` with the person or vehicle that it lands on, as in spitTargets.js,
// `onScooterKnock` with how hard a parked or fallen scooter is knocked, from 0 to 1,
// `onAccident` with the { kind } of vehicle that the rickshaw crashed with and how hard, as
// { hardness } from 0 to 1,
// `onCarAlarm` every frame with how many metres away a car is whose alarm is on, or null,
// `onBump` with how hard a wheel hits a pothole or somebody on the road, also from 0 to 1, and
// `onEngineStarted` when the engine runs and the rickshaw can move. From then on `onEngineTurn`
// gets the engine's { revs, load } every frame. `onMove` gets the driving state and the time in
// seconds every frame while somebody drives, and `onRivalHorn` the { id, horn, distance } of another
// player's horn. `onSharedCrash` gets the numbers of crashMessage.js for each accident with the
// traffic of a room, and `onSharedKnockdown` those of knockdownMessage.js. `timeOfDay` is one of shared/timeOfDay.js,
// and `mapId` one of shared/maps/index.js, or nothing for the default map.
export async function createGame(
  container,
  { mapId, timeOfDay },
  {
    onHorn,
    onSpit,
    onSpitHit,
    onScooterKnock,
    onAccident,
    onSharedCrash,
    onSharedKnockdown,
    onBump,
    onCarAlarm,
    onEngineStarted,
    onEngineTurn,
    onMove,
    onRivalHorn
  }
) {
  let isDriving = false;
  // Kept while the menus are open, so the next drive starts in the same view.
  let isInCabin = false;
  const { scene, camera, renderer, sun, ...sky } = createScene(container);
  const [world, scans] = await Promise.all([
    createPhysicsWorld(),
    loadScans(),
    sky.prepareSurroundings(timeOfDay)
  ]);
  const map = loadMap(mapId);
  addStreetColliders(world, map);
  addGarbageColliders(world, placeGarbage(map));
  const parkedScooters = createParkedScooters(
    world,
    map.road,
    map.surfaceHeightAt,
    map.layout.parkedScooters,
    onScooterKnock
  );
  const traffic = createTrafficSource(map.road, { speedBreakers: map.speedBreakers });
  const crossers = createCrosserSource(map, {
    onKnockdown(numbers) {
      driving.loseSpeed(RICKSHAW.speedAfterHit);
      if (numbers) onSharedKnockdown(numbers);
    },
    getTiming: traffic.getTiming
  });
  const street = createStreet(map, { crossers, scans });
  const getHoleDepth = (x, z) => getPotholeDepth(map.potholes, x, z);
  const getBreaker = (x, z) => getBreakerHeight(map.speedBreakers, x, z);
  const getDepth = (x, z) => getHoleDepth(x, z) - getBreaker(x, z);
  const trafficView = createTrafficView(traffic, map.surfaceHeightAt, getDepth);
  scene.add(street.group, trafficView.group);

  const spawn = map.road.at(map.road.spawn);
  const gutka = createGutkaSpit(map.surfaceHeightAt, {
    onSpit,
    onHit: onSpitHit,
    getTargets: createSpitTargets(traffic, street.getPeopleNear)
  });
  const spitView = createSpitView(gutka);
  const keyboard = createKeyboard({
    onHorn: honk,
    onSpit: gutka.start,
    onView: changeView
  });
  const cameraDrag = createCameraDrag(renderer.domElement);
  const driving = createDriving(world, spawn);
  const getGroundHeight = (x, z) => map.surfaceHeightAt(x, z) - getDepth(x, z);
  const accidents = createAccidents(
    {
      world,
      traffic,
      road: map.road,
      surfaceHeightAt: (x, z) => map.surfaceHeightAt(x, z) + getBreaker(x, z),
      getGroundHeight
    },
    onScooterKnock
  );
  const accidentView = createAccidentView(accidents);
  scene.add(accidentView.group);
  const keepOutOfTraffic = createTrafficContact(
    traffic,
    driving,
    showImpact,
    () => isDriving
  );
  const parkedCars = createParkedCars(world, map, {
    driving,
    traffic,
    onKnock: onScooterKnock,
    onAccident: (impact) => feelAccident('car', impact)
  });
  const rickshaw = createRickshawModel();
  const chaseCamera = createChaseCamera(camera, spawn.yaw);
  const driverCamera = createDriverCamera(camera);
  const menuCamera = createMenuCamera(camera);
  const applyRideHeight = createRideHeight(map.surfaceHeightAt);
  const handlebarShake = createHandlebarShake();
  const suspension = createSuspension({
    getHoleDepth,
    getBreakerHeight: getBreaker,
    onHit(hit) {
      driving.hitBump(hit);
      handlebarShake.hit(hit);
      onBump(hit.hardness);
    }
  });
  enableShadows(rickshaw.root);
  const engine = createEngine();
  const ignition = createIgnition(onEngineStarted);
  const smoke = createExhaustSmoke();
  const smokeView = createSmokeView(smoke.puffs);
  scene.add(rickshaw.root, smokeView.mesh, spitView.group);

  const lampCasters = createLampCasters(map, traffic, accidents, street.getPlacesNear);
  const lampShadows = createLampShadows(street.lampHeads, lampCasters.getFixed());

  let shownTime = null;
  // The other players. Only built for a room, so driving alone costs nothing extra.
  let rivals = null;

  // Changes the light and what is lit. The picture stops for a moment, so not while driving.
  function setTimeOfDay(name) {
    if (name === shownTime) return;
    shownTime = name;
    sky.setTimeOfDay(name);
    const { nightfall } = DAYLIGHT[name];
    for (const lit of [street, trafficView, rickshaw]) lit.setNightfall(nightfall);
    rivals?.setNightfall(nightfall);
    // The headlight changes every shader. This prepares also those that are not in view yet.
    renderer.compile(scene, camera);
  }
  setTimeOfDay(timeOfDay);
  warmUp(renderer, scene, camera);

  // Builds the rickshaws of the other players ahead of time, because it stops the picture for a
  // moment.
  function prepareRivals() {
    if (rivals) return;
    rivals = createRivals({
      getRoadHeight: (x, z) => map.surfaceHeightAt(x, z) + getBreaker(x, z),
      onHorn: onRivalHorn
    });
    rivals.setNightfall(DAYLIGHT[shownTime].nightfall);
    scene.add(rivals.group);
    warmUp(renderer, scene, camera);
  }

  // Shows the other players as listed by roomConnection.js, or nobody.
  function showRivals(players) {
    if (players.length > 0) prepareRivals();
    rivals?.receive(players, performance.now() / 1000, currentState);
  }

  let previousState = driving.getState();
  let currentState = previousState;

  // Sounds the horn, and lets everyone in front of the rickshaw react to it.
  function honk() {
    onHorn();
    rickshaw.pressHorn();
    traffic.honk(currentState);
    street.honk(currentState);
  }

  // Gives the camera the lens of the chosen view. The menus always look from outside.
  function prepareView() {
    const isInside = isDriving && isInCabin;
    sky.setLens(isInside ? DRIVER_CAMERA : CAMERA);
    rickshaw.showFromInside(isInside);
    driverCamera.reset();
    chaseCamera.reset(currentState.yaw);
  }

  // Changes between the view behind the rickshaw and the one through the driver's eyes.
  function changeView() {
    isInCabin = !isInCabin;
    prepareView();
  }

  // Lets the rickshaw rock and the bang be heard after an accident with some `kind` of vehicle.
  function feelAccident(kind, { hardness, rickshaw: { push } }) {
    const { forward, right } = getDirections(driving.getState().yaw);
    suspension.jolt({
      along: push.x * forward.x + push.z * forward.z,
      across: push.x * right.x + push.z * right.z
    });
    onAccident({ kind, hardness });
  }

  // Shows what an accident does to a vehicle of the traffic.
  function showImpact(vehicle, impact, away) {
    const lean = getLean(traffic.getPlacement(vehicle));
    const state = driving.getState();
    accidents.add(vehicle, impact, away, state, { lean });
    feelAccident(vehicle.kind, impact);
    if (!traffic.isShared()) return;
    onSharedCrash(packCrash(traffic.vehicles.indexOf(vehicle), impact, state));
  }

  // Shows an accident of another player with the traffic of the room, from the numbers of
  // crashMessage.js. Own accidents come back as well, but have been shown already.
  function showCrash(numbers) {
    const crash = traffic.receiveCrash(numbers);
    if (!crash) return;
    const { vehicle, impact, rickshaw: other } = crash;
    const placement = traffic.getPlacement(vehicle);
    const { x, z } = currentState;
    // Too far away to be seen, and nobody should hear it.
    if (Math.hypot(placement.x - x, placement.z - z) > ACCIDENT.goneDistance) return;
    const lean = getLean(placement);
    const nowhere = { x: 0, z: 0, depth: 0 };
    accidents.add(vehicle, impact, nowhere, other, { lean, isOwn: false });
  }

  // Changes between the street of a room, which the server runs, and the page's own.
  function shareStreet(isOn) {
    traffic.share(isOn);
    crossers.share(isOn);
  }

  // Takes the bytes from the server about the street, which were `delay` seconds on their way: first
  // the traffic, then the people.
  function showStreet(bytes, delay) {
    const end = getTrafficBytes(traffic.vehicles.length);
    traffic.receive(bytes.subarray(0, end), delay);
    crossers.receive(bytes.subarray(end));
  }

  const advancePhysics = createFixedTimestep({
    timestep: PHYSICS.timestep,
    maxFrameTime: PHYSICS.maxFrameTime,
    step(dt) {
      driving.update(ignition.isCranking() ? HANDS_OFF : keyboard.read(), dt);
      traffic.update(dt, {
        rickshaws: [currentState, ...(rivals?.getStates() ?? [])],
        people: street.getPeopleInTraffic(),
        obstacles: [
          ...parkedScooters.getObstacles(),
          ...parkedCars.getObstacles(),
          ...accidents.getObstacles()
        ]
      });
      parkedCars.update(dt);
      world.step();
      keepOutOfTraffic(dt);
      previousState = currentState;
      currentState = driving.getState();
      suspension.update(
        currentState,
        [...street.getPeopleOnRoad(), ...accidents.getPeopleOnRoad()],
        dt
      );
      handlebarShake.update(suspension.getFrontWheelHeight(), dt);
      parkedScooters.update(currentState, dt);
      accidents.update(currentState, dt);
    }
  });

  let lastTime = null;
  // The browser's own frame time is steadier than reading the clock, which avoids judder.
  renderer.setAnimationLoop((now) => {
    const frameTime = lastTime === null ? 0 : (now - lastTime) / 1000;
    lastTime = now;

    ignition.update(frameTime);
    rivals?.update(now / 1000, frameTime);
    const progress = advancePhysics(frameTime);
    const visibleState = interpolateState(previousState, currentState, progress);
    if (isDriving) onMove(visibleState, now / 1000);
    const bump = suspension.read(progress);
    const drawnState = applyRideHeight(visibleState, frameTime);
    const bar = handlebarShake.read(progress);
    rickshaw.update(drawnState, { bump, bar, lean: gutka.getLean() }, frameTime);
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
    if (isDriving && isInCabin) {
      driverCamera.update(rickshaw.getEyes(), visibleState, bump, drag, frameTime);
    } else if (isDriving) {
      chaseCamera.update(
        { ...visibleState, y: cameraY },
        drag,
        frameTime,
        street.getClearDistance
      );
    } else {
      menuCamera.update(visibleState, frameTime);
    }
    rivals?.draw(camera, window.innerHeight);
    sun.follow(visibleState);
    street.update(visibleState, frameTime, [
      ...traffic.vehicles,
      ...accidents.getRoadblocks()
    ]);
    street.showSignals(traffic.getSignalColours());
    trafficView.update(progress, frameTime);
    accidents.updateRiders(frameTime);
    accidentView.update(progress, visibleState);
    for (const scooter of parkedScooters.getMoved(progress)) {
      street.moveScooter(scooter);
      lampCasters.moveScooter(scooter);
    }
    const movedCars = parkedCars.getMoved(progress);
    street.showMovedCars(movedCars, frameTime);
    if (lampCasters.moveCars(movedCars)) lampShadows.showFixed(lampCasters.getFixed());
    onCarAlarm(parkedCars.getAlarmDistance(visibleState));
    lampShadows.update(renderer, camera, (place, reach) =>
      lampCasters.getMovingNear(place, reach, visibleState, progress)
    );
    renderer.render(scene, camera);
  });

  // Puts the rickshaw at { x, z, yaw } without sliding there.
  function putBack(place) {
    driving.placeAt(place);
    suspension.reset();
    handlebarShake.reset();
    // Both states move, or the rickshaw would be drawn sliding across the street.
    currentState = driving.getState();
    previousState = currentState;
    chaseCamera.reset(currentState.yaw);
  }

  // Starts the engine and hands the controls to the driver at `place`, or the usual start if there is
  // none. Otherwise takes them back and parks the rickshaw for the menus.
  function setDriving(isOn, place = null) {
    isDriving = isOn;
    keyboard.setEnabled(isOn);
    sky.holdSurroundings(isOn);
    if (isOn) {
      if (place) putBack(place);
      engine.reset();
      ignition.start();
      prepareView();
      return;
    }
    ignition.cancel();
    putBack(spawn);
    parkedScooters.reset();
    parkedCars.reset();
    accidents.reset();
    prepareView();
  }

  return {
    setDriving,
    setTimeOfDay,
    prepareRivals,
    showRivals,
    putBack,
    shareStreet,
    showStreet,
    showCrash,
    showKnockdown: crossers.receiveKnockdown
  };
}
