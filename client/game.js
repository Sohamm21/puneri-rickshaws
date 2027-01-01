import {
  ACCIDENT,
  BACKFIRE,
  BIKE,
  CAMERA,
  PASSENGERS,
  PHYSICS,
  LYING_BIKE,
  PARKED_CAR,
  ROOM,
  TRAFFIC
} from '../shared/config.js';
import { getLyingFootprint, isFlat } from '../shared/lyingBike.js';
import { getHitChange } from '../shared/bikeFall.js';
import { isEvening } from '../shared/timeOfDay.js';
import { DEFAULT_VEHICLE, getVehicleNumbers } from '../shared/vehicles.js';
import { loadMap } from '../shared/maps/index.js';
import { findPothole } from '../shared/match/potholeHits.js';
import { placeGarbage } from '../shared/street/garbage.js';
import { getPotholeDepth } from '../shared/street/potholes.js';
import { getBreakerHeight } from '../shared/street/speedBreakers.js';
import { getDirections } from '../shared/traffic/impact.js';
import { isBrakePressed } from '../shared/traffic/brakeLight.js';
import { packCrash } from '../shared/traffic/crashMessage.js';
import { getTrafficBytes } from '../shared/traffic/snapshot.js';
import { createFixedTimestep } from './fixedTimestep.js';
import { createCameraDrag } from './input/cameraDrag.js';
import { createKeyboard } from './input/keyboard.js';
import { addControls } from './input/drivingPads.js';
import { createTouchControls } from './input/touchControls.js';
import { isPhoneOrTablet } from './input/touchScreen.js';
import { createCrosserSource } from './network/crosserSource.js';
import { createTrafficSource } from './network/trafficSource.js';
import { patientPause } from './patientPause.js';
import { createQualitySwitch } from './qualitySwitch.js';
import { createDriving } from './rickshaw/driving.js';
import { createGutkaSpit } from './rickshaw/gutkaSpit.js';
import { interpolateState } from './rickshaw/interpolateState.js';
import { createSmother } from './rickshaw/smother.js';
import { createSpitView } from './rickshaw/spitView.js';
import { getWheelPlace } from './rickshaw/suspension.js';
import { createRide } from './ride.js';
import { isInTraffic } from './world/roomForCar.js';
import { createChaseCamera } from './world/chaseCamera.js';
import { DAYLIGHT } from './world/daylight.js';
import { createDriverCamera } from './world/driverCamera.js';
import { addBystanderColliders } from './world/bystanderColliders.js';
import { addGarbageColliders } from './world/garbageColliders.js';
import { createMenuCamera } from './world/menuCamera.js';
import { createParkedCars } from './world/parkedCars.js';
import { createParkedScooters } from './world/parkedScooters.js';
import { findWayRound } from './world/passengers/boarding.js';
import { createPassengerCalls } from './world/passengers/calls.js';
import { createPassengerView } from './world/passengers/index.js';
import { createTransfer } from './world/passengers/transfer.js';
import { createPhysicsWorld } from './world/physics.js';
import { loadScans } from './world/scans.js';
import { createScene } from './world/scene.js';
import { createLyingBikes } from './world/rivals/lyingBikes.js';
import { createRivalContact } from './world/rivals/rivalContact.js';
import { createRivalStage } from './world/rivals/rivalStage.js';
import { createSpitTargets } from './world/spitTargets.js';
import { createSkidMarks, getSkidWheels } from './world/skidMarks.js';
import { createStreet } from './world/street/index.js';
import { addStreetColliders } from './world/streetColliders.js';
import { createUpperBeams } from './world/upperBeams.js';
import { createStreetShadows } from './world/streetShadows.js';
import { createStreetSmoke } from './world/streetSmoke.js';
import { createAccidents } from './world/traffic/accidents.js';
import { createAccidentView } from './world/traffic/accidentView.js';
import { createTrafficContact } from './world/traffic/trafficContact.js';
import { createTrafficView, getLean } from './world/traffic/trafficView.js';
import { createShaderQueue } from './world/shaderQueue.js';
import { setSurfaceSharpness } from './world/surfaceSharpness.js';
import { prepareShaders, warmUp, warmUpSlowly } from './world/warmUp.js';

const HANDS_OFF = { throttle: 0, brake: 0, steer: 0 };
const STAND_STILL = { throttle: 0, brake: 1, steer: 0 };

// Builds the street and keeps it running. Until somebody drives, it is the moving picture behind
// the menus. `onHorn` is called each time the driver presses the horn, `onSpit` when he spits,
// `onSpitHit` with the person or vehicle that it lands on, as in spitTargets.js,
// `onBackfire` with how hot the silencer of the bike is, from 0 to 1, when it bangs,
// `onScooterKnock` with how hard a parked or fallen scooter is knocked, from 0 to 1,
// `onAccident` with the { kind } of vehicle that the rickshaw crashed with and how hard, as
// { hardness } from 0 to 1,
// `onCarAlarm` every frame with how many metres away a car is whose alarm is on, or null,
// `onBump` with how hard a wheel hits a pothole or somebody on the road, also from 0 to 1, `onBreaker` the same for a
// speed breaker, and
// `onEngineStarted` when the engine runs and the rickshaw can move. From then on `onEngineTurn`
// gets the engine's { revs, load } every frame, `onMap` is called when the
// driver wants to see the full map or close it, and `onSkid` gets how much the tyres slide, from 0 to 1, and
// the speed. `onMove` gets the driving state and the time in
// seconds every frame while somebody drives, and `onRivalHorn` the { id, horn, distance } of another
// player's horn. `onPassengerCall` gets whoever calls out to the driver, as in passengers/calls.js.
// `onSharedCrash` gets the numbers of crashMessage.js for each accident with the
// traffic of a room, `onPlayerCrash` the id of another player whom the player crashed with and the numbers of
// shared/playerCrash.js, `onShoveBike` the same for somebody whose lying bike they drove into, with those of
// shared/lyingBike.js, and `onSharedKnockdown` those of knockdownMessage.js. For the match of somebody
// who drives alone, `onOwnCrash` gets how hard each of these accidents was, and `onOwnKnockdown` is
// called for each person. `onFall` gets the side that the player's bike goes over to, 1 for right and -1 for
// left, and `onRivalBang` how many metres away the silencer of another one bangs.
// `canSpit` says whether an auto driver has gutka left, `onRivalSpit` gets how many metres away another one spits,
// `onRivalFlash` how many metres away another player flashes their upper beam, and
// `onSpitRival` the id of a player on whom the gutka landed. `onWipe` is called when a biker wants to wipe the view,
// `onFlash` when the player asks for the upper beam, and `onFrame` with the seconds since the last frame.
// `onSoot` gets every frame how much soot is on the picture, from 0 to 1. `onPothole` gets the number of a pothole that was hit hard, and `onRunOver` that of a passenger at the kerb who was run over. `timeOfDay` is one of shared/timeOfDay.js,
// and `mapId` one of shared/maps/index.js, or nothing for the default map. `plate` is the number of the
// player, as in shared/numberPlates.js, `look` how their vehicles look, as in shared/looks.js, and
// `quality` how much of the street to draw, with the numbers of quality.js.
export async function createGame(
  container,
  { mapId, timeOfDay, plate, look, quality },
  {
    onHorn,
    onSpit,
    onSpitHit,
    onBackfire,
    onScooterKnock,
    onAccident,
    onSharedCrash,
    onPlayerCrash,
    onShoveBike,
    onSharedKnockdown,
    onOwnCrash,
    onOwnKnockdown,
    onFall,
    onPothole,
    onRunOver,
    onBump,
    onBreaker,
    onCarAlarm,
    onEngineStarted,
    onEngineTurn,
    onMap,
    onSkid,
    onMove,
    onRivalHorn,
    onRivalBang,
    onPassengerCall,
    onSoot,
    canSpit,
    onRivalSpit,
    onRivalFlash,
    onSpitRival,
    onWipe,
    onFlash,
    onFrame,
    onLoading
  }
) {
  let isDriving = false;
  // Nothing is drawn while a page covers the street.
  let isCovered = true;
  // Nor while all shaders are prepared again, or the picture would have to wait for them.
  let isPreparing = false;
  // Kept while the menus are open, so the next drive starts in the same view.
  let isInCabin = false;
  const { scene, camera, renderer, sun, ...sky } = createScene(container, quality);
  const [world, scans, firstSky] = await Promise.all([
    createPhysicsWorld(),
    loadScans(),
    sky.prepareTimeOfDay(timeOfDay)
  ]);
  onLoading(0.1);
  setSurfaceSharpness(renderer, scans, quality.surfaceSharpness);
  await patientPause();
  const map = loadMap(mapId);
  onLoading(0.15);
  await patientPause();
  const streetColliders = addStreetColliders(world, map);
  addGarbageColliders(streetColliders.nearbyWorld, placeGarbage(map));
  addBystanderColliders(streetColliders.nearbyWorld, map);
  const parkedScooters = createParkedScooters(
    world,
    map.road,
    map.surfaceHeightAt,
    map.layout.parkedScooters,
    onScooterKnock
  );
  const traffic = createTrafficSource(map.road, {
    speedBreakers: map.speedBreakers,
    trips: map.trips,
    isEvening: isEvening(timeOfDay)
  });
  const crossers = createCrosserSource(map, {
    onKnockdown(numbers) {
      feelKnockdown();
      if (numbers) onSharedKnockdown(numbers);
    },
    getTiming: traffic.getTiming
  });
  await patientPause();
  const getHoleDepth = (x, z) => getPotholeDepth(map.potholes, x, z);
  const getBreaker = (x, z) => getBreakerHeight(map.speedBreakers, x, z);
  const getDepth = (x, z) => getHoleDepth(x, z) - getBreaker(x, z);
  const spawn = map.road.at(map.road.spawn);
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
  await patientPause();
  const accidentView = createAccidentView(accidents);
  await patientPause();
  scene.add(accidentView.group);
  const passengers = createPassengerView(map, {
    onRunOver(passenger) {
      driving.loseSpeed(ride.numbers.speedAfterHit);
      onRunOver(passenger);
    }
  });
  const passengerCalls = createPassengerCalls(onPassengerCall);
  const transfer = createTransfer({
    getGroundHeight,
    onOff: (person, vehicle) =>
      passengers.walkAway(person, vehicle, findWayRound(map, vehicle))
  });
  scene.add(passengers.group, transfer.group);
  // The vehicles that the player has driven, by their kind, and the one of now.
  const rides = {};
  let ride = buildRide(DEFAULT_VEHICLE);
  const smoke = createStreetSmoke();
  // What the smoke of a bike does to the player's auto.
  const smother = createSmother();
  const skidMarks = createSkidMarks({ getGroundHeight });
  // Those of everybody, and here from the start, so that no flash has to wait for a shader.
  const upperBeams = createUpperBeams(ROOM.maxPlayers);
  scene.add(smoke.group, skidMarks.mesh, upperBeams.group);
  // The graphics card can begin with these while the page builds the street. The shaders depend on the light of the
  // sun, on the surroundings and on the head lamp, so all of those have to be there.
  sky.setTimeOfDay(timeOfDay, firstSky);
  const shaders = createShaderQueue(renderer, scene, camera);
  shaders.add(scene);
  await patientPause();
  const street = await createStreet(map, {
    crossers,
    scans,
    hasDecoration: quality.hasDecoration,
    onWalkerKnockdown: feelKnockdown
  });
  onLoading(0.3);
  await patientPause();
  const trafficView = await createTrafficView(traffic, map.surfaceHeightAt, getDepth);
  trafficView.setQuality(quality);
  await patientPause();
  scene.add(street.group, trafficView.group);

  const gutka = createGutkaSpit(map.surfaceHeightAt, {
    onSpit,
    onHit(target) {
      onSpitHit(target);
      if (target.rival) onSpitRival(target.rival);
    },
    getTargets: createSpitTargets(traffic, street.getPeopleNear, () => rivals.getBodies())
  });
  const spitView = createSpitView(gutka);
  scene.add(spitView.group);
  const keyboard = createKeyboard({
    onHorn: honk,
    onTrick: doTrick,
    onWipe,
    onFlash,
    onView: changeView,
    onMap
  });
  const touch = createTouchControls({
    onHorn: honk,
    onTrick: doTrick,
    onFlash,
    onView: changeView
  });
  const cameraDrag = createCameraDrag(renderer.domElement);
  const keepOutOfTraffic = createTrafficContact(
    traffic,
    driving,
    showImpact,
    () => isDriving && !ride.fall.isProtected()
  );
  const parkedCars = createParkedCars(world, map, {
    driving,
    traffic,
    onKnock: onScooterKnock,
    onAccident: (impact, away) => feelAccident('car', impact, away, PARKED_CAR.mass)
  });
  const frame = isPhoneOrTablet() ? CAMERA.phoneFrame : CAMERA.usualFrame;
  const chaseLens = { ...CAMERA, ...frame };
  const chaseCamera = createChaseCamera(camera, spawn.yaw, frame);
  const driverCamera = createDriverCamera(camera);
  const menuCamera = createMenuCamera(camera);
  // Slows down whoever has just run somebody over, and lets the match know.
  function feelKnockdown() {
    driving.loseSpeed(ride.numbers.speedAfterHit);
    onOwnKnockdown();
  }

  await patientPause();
  const streetShadows = createStreetShadows({
    map,
    renderer,
    traffic,
    accidents,
    scooters: street.parkedScooters,
    lampHeads: street.lampHeads,
    getPlacesNear: street.getPlacesNear
  });
  streetShadows.setShadows(quality.hasShadows);
  scene.add(streetShadows.group);

  let shownTime = null;
  const rivals = createRivalStage({
    renderer,
    scene,
    camera,
    getNightfall: () => DAYLIGHT[shownTime].nightfall,
    getRoadHeight: (x, z) => map.surfaceHeightAt(x, z) + getBreaker(x, z),
    getGroundHeight,
    getFreeWay,
    onNew: () => keepOnlyThisLight(),
    onHorn: onRivalHorn,
    onBang({ state, pipeEnd, distance }) {
      onRivalBang(distance);
      spreadBang(state, pipeEnd);
    },
    onSmoking: smoke.addWisps,
    onSpit({ getState, distance }) {
      onRivalSpit(distance);
      gutka.addForeign(getState);
    },
    onFlash: ({ distance }) => onRivalFlash(distance)
  });

  // What the player drives, as in shared/vehicles.js.
  const getVehicle = () => (ride === rides.bike ? 'bike' : 'auto');
  const rivalContact = createRivalContact({
    driving,
    getBodies: rivals.getBodies,
    knock: rivals.knock,
    getVehicle,
    isSolid: () => isDriving && !ride.fall.isProtected(),
    onCrash: onPlayerCrash,
    onFeel: feelRival
  });
  const lyingBikes = createLyingBikes({
    driving,
    getBodies: rivals.getBodies,
    knock: rivals.knock,
    getVehicle,
    getFall: () => ({
      isDown: ride.fall.isDown(),
      timeLeft: ride.fall.isDown() ? BIKE.fall.downTime - ride.fall.read(1).sinceFall : 0
    }),
    onShove: onShoveBike
  });

  // When each kind of vehicle can be shown, and which ones have been drawn before.
  const vehiclesReady = { [DEFAULT_VEHICLE]: Promise.resolve() };
  const seenVehicles = new Set([DEFAULT_VEHICLE]);
  // The kind of vehicle that was asked for last.
  let wantedVehicle = DEFAULT_VEHICLE;
  // The camera of inspector.js, only while building the game.
  let inspector = null;
  // The time of day that was asked for last, which is shown as soon as it is ready.
  let wantedTime = timeOfDay;
  // Settles once it is shown.
  let timeReady = Promise.resolve();

  // Changes the light and what is lit, with the sky from prepareTimeOfDay.
  function showTimeOfDay(name, background) {
    shownTime = name;
    sky.setTimeOfDay(name, background);
    traffic.setEvening(isEvening(name));
    const { nightfall } = DAYLIGHT[name];
    for (const lit of [street, trafficView, ...getModels()]) lit.setNightfall(nightfall);
    rivals.setNightfall(nightfall);
    upperBeams.setNightfall(nightfall);
  }
  showTimeOfDay(timeOfDay, firstSky);
  shaders.add(scene);
  await shaders.finish((share) => onLoading(0.3 + 0.5 * share));
  await warmUpSlowly(renderer, scene, camera, (share) => onLoading(0.8 + 0.2 * share));

  // Changes between real shadows and soft patches.
  function setShadows(isOn) {
    sky.setShadows(isOn);
    streetShadows.setShadows(isOn);
  }

  // The kinds of light that every material on the street has a shader for. Each needs one of its own.
  const readyLights = new Set();
  const nameLight = (hasFullSurfaces) => `${hasFullSurfaces} ${sky.hasShadowShaders()}`;
  let hasShownFull = quality.hasFullSurfaces;

  // Remembers that everything on the street can be shown in the light of now, and only in that.
  function keepOnlyThisLight() {
    readyLights.clear();
    readyLights.add(nameLight(hasShownFull));
  }
  keepOnlyThisLight();

  // Changes between the full light of the surroundings and the cheap one.
  function setReflections(isFull) {
    hasShownFull = isFull;
    sky.setReflections(isFull);
  }

  // Lights the street for the first time as these numbers of quality.js say, which every material needs a new shader for.
  async function prepareLight({ hasShadows, hasFullSurfaces }) {
    isPreparing = true;
    try {
      setReflections(hasFullSurfaces);
      setShadows(hasShadows);
      await prepareShaders(renderer, scene, camera);
      await warmUpSlowly(renderer, scene, camera);
      readyLights.add(nameLight(hasFullSurfaces));
    } finally {
      isPreparing = false;
    }
  }

  // Builds the litter and the dried gutka that were left out.
  async function prepareDecoration() {
    await prepareShaders(renderer, scene, camera, { root: await street.addDecoration() });
    keepOnlyThisLight();
  }

  const qualitySwitch = createQualitySwitch(
    quality,
    {
      hasShadows: {
        isReady: (isOn) => !isOn || sky.hasShadowShaders(),
        prepare: prepareLight,
        show: setShadows,
        isQuick: () => false
      },
      hasFullSurfaces: {
        isReady: (isFull) => readyLights.has(nameLight(isFull)),
        prepare: prepareLight,
        show: setReflections,
        isQuick: () => false
      },
      hasDecoration: {
        isReady: (isOn) => !isOn || street.hasBuiltDecoration(),
        prepare: prepareDecoration,
        show: (isOn) => street.hasBuiltDecoration() && street.showDecoration(isOn),
        // Other phones stop the picture until a shader is ready.
        isQuick: () => renderer.extensions.has('KHR_parallel_shader_compile')
      }
    },
    () => isDriving
  );

  // Goes on with the old time of day until everything for the new one is ready, so that nothing stops.
  function setTimeOfDay(name) {
    if (name === wantedTime) return;
    wantedTime = name;
    // Without its sky the old time of day stays, and driving is still possible.
    timeReady = changeTimeOfDay(name).catch((error) =>
      console.error(`The sky of "${name}" did not load:`, error)
    );
  }

  // Loads the sky of a time of day and shows it, unless another one has been chosen meanwhile.
  async function changeTimeOfDay(name) {
    const background = await sky.prepareTimeOfDay(name);
    // By now another one may have been chosen.
    if (wantedTime !== name || shownTime === name) return;
    showTimeOfDay(name, background);
    // The last picture still has the old light, and the loading screen may go before the next one.
    if (!isCovered && !isPreparing) renderer.render(scene, camera);
  }

  // Builds a vehicle for the player when it is first needed.
  function buildRide(kind) {
    rides[kind] = createRide(kind, {
      surfaceHeightAt: map.surfaceHeightAt,
      ground: { getHoleDepth, getBreakerHeight: getBreaker },
      onHit(hit) {
        driving.hitBump(hit);
        ride.handlebarShake.hit(hit);
        onBump(hit.hardness);
        if (hit.isBike) climbBike(hit.hardness);
        if (hit.isBreaker) onBreaker(hit.hardness);
        reportPothole(hit);
      },
      onEngineStarted,
      getGroundHeight,
      getFreeWay,
      onPassengerUp: letPassengerGo
    });
    const { model, thrown } = rides[kind];
    model.setPlate(plate);
    model.setLook(look);
    scene.add(model.root);
    if (thrown.group) scene.add(thrown.group);
    return rides[kind];
  }

  // Somebody who fell off the bike is on their feet again. They wait for it if the trip goes on, or walk away.
  function letPassengerGo(person, bike) {
    if (!transfer.getBackOn(ride.model, person, ride.fall.isDown))
      passengers.walkAway(person, bike);
  }

  // How many of `reach` metres somebody who is thrown can go, before a wall or a vehicle.
  function getFreeWay(place, direction, reach) {
    const there = {
      x: place.x + direction.x * reach,
      z: place.z + direction.z * reach,
      yaw: 0,
      halfWidth: 0.2,
      halfLength: 0.2
    };
    // Whoever is among the traffic already has to come out of it.
    const isBlocked =
      isInTraffic(traffic, there) && !isInTraffic(traffic, { ...there, ...place });
    return isBlocked ? 0 : driving.getFreeWay(place, direction, reach);
  }

  function getModels() {
    return Object.values(rides).map(({ model }) => model);
  }

  // Builds another vehicle, and keeps it hidden until the graphics card is ready for it.
  async function addVehicle(kind) {
    const { root } = buildRide(kind).model;
    root.visible = false;
    await prepareShaders(renderer, scene, camera, { root });
    keepOnlyThisLight();
  }

  // The same, unless that has been done.
  function buildVehicle(kind) {
    vehiclesReady[kind] ??= addVehicle(kind);
    return vehiclesReady[kind];
  }

  // Lets the player drive another kind of vehicle, one of shared/vehicles.js. Only while parked.
  async function setVehicle(kind) {
    wantedVehicle = kind;
    await buildVehicle(kind);
    // By now another one may have been chosen.
    if (wantedVehicle !== kind || rides[kind] === ride) return;
    const isNew = !seenVehicles.has(kind);
    seenVehicles.add(kind);
    ride.ignition.cancel();
    ride = rides[kind];
    ride.reset();
    ride.model.setNightfall(DAYLIGHT[shownTime].nightfall);
    for (const other of Object.values(rides)) other.model.root.visible = other === ride;
    driving.changeVehicle(ride.numbers);
    putBack(spawn);
    prepareView();
    if (isNew) warmUp(renderer, scene, camera, ride.model.root);
  }

  // The trip that was shown last.
  let shownTrip = null;

  // Shows a match of matchControl.js, or none. The passenger of a trip gets on the vehicle of the player,
  // and off again when it is over.
  function showMatch(view) {
    const { trip = null } = view ?? {};
    const onBoard = trip && { kind: trip.kind, id: trip.passenger };
    for (const model of getModels()) if (model !== ride.model) model.setPassenger(null);
    if (view) {
      transfer.show(ride.model, onBoard, {
        takeFromKerb: passengers.takeFromKerb,
        isCancelled: shownTrip && !passengers.isAtSpot(shownTrip.to, currentState)
      });
    } else {
      transfer.reset();
      ride.model.setPassenger(null);
    }
    shownTrip = trip;
    if (!view) passengerCalls.reset();
    passengers.show(view);
  }

  // Gets everything ready that the player needs: the time of day, their vehicle, and in a room the other players. With
  // `hasBikes` anybody in the room may get a bike in a moment, and `looks` are what the players have chosen. Does nothing more if that has been done.
  async function prepare({ vehicle, hasRivals, hasBikes, looks }) {
    if (hasBikes) await buildVehicle('bike');
    if (hasRivals) await rivals.prepare({ hasBikes, looks });
    await setVehicle(vehicle);
    await qualitySwitch.goOn();
    // Nobody should see the light change once the loading screen is gone.
    await timeReady;
  }

  // How it moved over the ground just before the last hit, and where it faced when it last fell.
  let velocityBefore = { x: 0, z: 0 };
  let yawBeforeFall = 0;
  let previousState = driving.getState();
  let currentState = previousState;

  // Sounds the horn, and lets everyone in front of the rickshaw react to it.
  function honk() {
    onHorn();
    ride.model.pressHorn();
    traffic.honk(currentState);
    street.honk(currentState);
  }

  // What the driver does to annoy everybody: an auto driver spits, and a biker lets the silencer bang.
  function doTrick() {
    if (ride.canSpit) {
      if (!gutka.isBusy() && canSpit()) gutka.start();
    } else if (!ride.ignition.isCranking() && !ride.fall.isDown() && ride.silencer.bang())
      backfire();
  }

  // Flashes the upper beam of the player. Returns whether it did: not before the engine runs, nor from a fallen bike.
  const flashUpperBeam = () =>
    isDriving && !ride.ignition.isCranking() && ride.flashUpperBeam();

  // Shows the upper beams of the player and of everybody else, once they and the camera are in their places.
  function showUpperBeams(state, dt) {
    const strength = ride.updateUpperBeam(dt);
    const lamps = ride.model.getHeadlamps();
    const own = { ...lamps, roadHeight: state.y, strength, isOwn: true };
    const flashing = [...(strength > 0 ? [own] : []), ...rivals.getFlashing()];
    upperBeams.show(flashing, camera.position);
  }

  // The bang itself, and what it does to everybody near.
  function backfire() {
    ride.model.bang();
    onBackfire(ride.silencer.getHeat());
    ride.suspension.jolt({ along: BACKFIRE.jolt, across: 0 });
    traffic.honk(currentState, { isBang: true });
    spreadBang(currentState, ride.model.getPipeEnd());
  }

  // Smoke from the silencer of the player or of somebody else, whose bike has this driving `state`, and
  // everybody who jumps. In a room the server decides what the traffic does.
  function spreadBang(state, pipeEnd) {
    smoke.addCloud(state, pipeEnd);
    street.hearBang(state);
    parkedCars.scare(state);
  }

  // Shows the soot on the windscreen and the smoke that still comes out of the auto.
  function showSmother(state, dt) {
    smother.update(dt);
    const soot = smother.getSoot();
    const isInside = isLookingOut();
    ride.model.setSoot?.(isInside ? soot : 0);
    onSoot(isInside ? 0 : soot);
    if (smother.isOn()) smoke.addWisps(state, dt);
  }

  // Whether the camera is in the driver's head. Nobody wants to look through the eyes of a rider who falls.
  const isLookingOut = () => isDriving && isInCabin && !ride.fall.isDown();

  // Gives the camera the lens of the chosen view. The menus always look from outside.
  function prepareView() {
    const isInside = isLookingOut();
    sky.setLens(isInside ? ride.driverView : chaseLens);
    ride.model.showFromInside(isInside);
    driverCamera.reset(ride.driverView);
    chaseCamera.setView(ride.chaseView);
    chaseCamera.reset(ride.fall.isDown() ? yawBeforeFall : currentState.yaw);
  }

  // Changes between the view behind the rickshaw and the one through the driver's eyes.
  function changeView() {
    isInCabin = !isInCabin;
    prepareView();
  }

  // Tells which pothole a wheel has hit, if it was hard enough for a passenger to mind.
  function reportPothole({ isPothole, hardness, wheel }) {
    if (!isPothole || hardness < PASSENGERS.potholes.leastHardness) return;
    const index = findPothole(
      map.potholes,
      getWheelPlace(currentState, wheel, ride.numbers)
    );
    if (index !== null) onPothole(index);
  }

  // Every bike and scooter that the player is driving over, for suspension.js.
  const getClimbed = () => [
    ...lyingBikes.getClimbed(),
    ...accidents.scooters.getClimbed()
  ];

  // Everything on the road that the wheels can climb. A bike on its side has none on the ground.
  function getLyingOnRoad() {
    if (ride.fall.isDown()) return [];
    return [
      ...street.getPeopleOnRoad(),
      ...passengers.getPeopleOnRoad(),
      ...accidents.getPeopleOnRoad(),
      ...rivals.getPeopleOnRoad(),
      ...getClimbed()
    ];
  }

  // What lies on the road for the wheels of the others, apart from their own bikes and riders.
  function getLyingForRivals() {
    const scooters = accidents.scooters.getFootprints();
    const own = isFlat(ride.fall.read(1)?.sinceFall ?? Infinity)
      ? [
          {
            ...getLyingFootprint(currentState, ride.fall.getSide()),
            velocity: driving.getVelocity()
          }
        ]
      : [];
    return [
      ...street.getPeopleOnRoad(),
      ...passengers.getPeopleOnRoad(),
      ...accidents.getPeopleOnRoad(),
      ...ride.thrown.getPeopleOnRoad(),
      ...[...scooters, ...own].map((footprint) => ({ ...footprint, isBike: true }))
    ];
  }

  // A wheel gets onto a lying bike, `hardness` from 0 to 1. At speed that throws the bike of the player over.
  function climbBike(hardness) {
    // A scooter of the traffic is heard by itself, because the physics engine shoves it.
    if (lyingBikes.getClimbed().length > 0) onScooterKnock(hardness);
    const isThrown = getClimbed().some(({ isThrowing }) => isThrowing);
    if (!isDriving || !isThrown || ride.fall.isProtected()) return;
    ride.fall.goOver(Math.sign(currentState.tilt) || -1);
    fallOver({ x: 0, z: 0 });
  }

  // Somebody drove into the player's own bike while it lies on the road.
  function showShove(shove) {
    if (lyingBikes.receive(shove)) onScooterKnock(LYING_BIKE.shoveLoudness);
  }

  // Something changed the velocity of the player's vehicle by `change` { x, z }. A bike can go over.
  function feelHit(change) {
    if (isDriving && ride.fall.hit(change, driving.getState()) === 'fall')
      fallOver(change);
  }

  // The bike goes down, and everybody on it flies on.
  function fallOver(change) {
    const { speedShare, hitShare } = BIKE.fall.thrown;
    const state = driving.getState();
    const side = ride.fall.getSide();
    yawBeforeFall = state.yaw;
    transfer.fallOver();
    ride.thrown.throwOff(
      state,
      {
        x: velocityBefore.x * speedShare + change.x * hitShare,
        z: velocityBefore.z * speedShare + change.z * hitShare
      },
      side,
      { x: velocityBefore.x + change.x, z: velocityBefore.z + change.z }
    );
    driving.spinOut(side);
    onScooterKnock(1);
    if (isInCabin) prepareView();
    onFall(side);
  }

  // Lets the rickshaw rock and the bang be heard after an accident with some `kind` of vehicle that
  // weighs `mass`. `away` { x, z } leads out of it.
  function feelAccident(kind, { hardness, closing, rickshaw: { push } }, away, mass) {
    feelHit(getHitChange({ closing, away, otherMass: mass }));
    feelBang(kind, hardness, push);
  }

  // The same for a crash with another player, as from rivalContact.js. Returns whether the player's bike went over.
  function feelRival({ closing, away, hardness, push }, { vehicle }, canFall) {
    const { mass } = getVehicleNumbers(vehicle);
    if (canFall) feelHit(getHitChange({ closing, away, otherMass: mass }));
    feelBang(vehicle === 'bike' ? 'bikeTaxi' : 'car', hardness, push);
    return ride.fall.isDown();
  }

  // Rocks the player's vehicle, which some `kind` of vehicle has given this `push` { x, z }, and lets it be heard.
  function feelBang(kind, hardness, push) {
    const { forward, right } = getDirections(driving.getState().yaw);
    ride.suspension.jolt({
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
    feelAccident(vehicle.kind, impact, away, TRAFFIC.kinds[vehicle.kind].mass);
    // Pushing another two-wheeler on without a fall is no crash for a passenger.
    if (!impact.vehicle.isUpright) onOwnCrash(impact.hardness);
    // The server would knock over a two-wheeler that is only shoved.
    if (!traffic.isShared() || impact.vehicle.isUpright) return;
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

  // What the driver does now. Nothing while the engine is being started or a bike lies on its side, and they wait until
  // a passenger has got off.
  function readControls() {
    if (transfer.isHolding()) return ride.fall.getControls(STAND_STILL);
    const canSlide = currentState.speed > ride.numbers.drift.sliding.from;
    return ride.fall.getControls(
      ride.ignition.isCranking()
        ? HANDS_OFF
        : addControls(keyboard.read(), touch.read(canSlide))
    );
  }

  const advancePhysics = createFixedTimestep({
    timestep: PHYSICS.timestep,
    maxFrameTime: PHYSICS.maxFrameTime,
    step(dt) {
      velocityBefore = driving.getVelocity();
      driving.limitSpeed(smother.getTopSpeed());
      driving.update(readControls(), dt);
      traffic.update(dt, {
        rickshaws: [currentState, ...rivals.getStates()],
        people: street.getPeopleInTraffic(),
        obstacles: [
          ...parkedScooters.getObstacles(),
          ...parkedCars.getObstacles(),
          ...accidents.getObstacles(),
          ...ride.thrown.getFootprints(),
          ...passengers.getFootprints()
        ]
      });
      parkedCars.update(dt);
      // What slides far away still needs the walls and scooters beside it.
      const loose = [...parkedScooters.getLoose(), ...accidents.getLoose()];
      streetColliders.keepNear(currentState, loose);
      parkedScooters.keepNear(currentState, loose);
      world.step();
      feelHit(driving.getStruck());
      keepOutOfTraffic(dt);
      rivalContact.update(dt);
      if (isDriving) lyingBikes.update(dt);
      previousState = currentState;
      currentState = driving.getState();
      const wasDown = ride.fall.isDown();
      ride.fall.update(currentState.speed, dt);
      // From outside, the camera swings round to where the bike faces now by itself.
      if (isInCabin && wasDown && !ride.fall.isDown()) prepareView();
      ride.suspension.update(currentState, getLyingOnRoad(), dt);
      ride.handlebarShake.update(ride.suspension.getFrontWheelHeight(), dt);
      parkedScooters.update(currentState, dt);
      accidents.update({ ...currentState, vehicle: getVehicle() }, dt);
    }
  });

  let lastTime = null;
  // The browser's own frame time is steadier than reading the clock, which avoids judder.
  renderer.setAnimationLoop((now) => {
    if (isCovered || isPreparing) {
      lastTime = null;
      return;
    }
    const frameTime = lastTime === null ? 0 : (now - lastTime) / 1000;
    lastTime = now;

    ride.ignition.update(frameTime);
    rivals.update(now / 1000, frameTime, currentState, getLyingForRivals());
    const progress = advancePhysics(frameTime);
    const visibleState = interpolateState(previousState, currentState, progress);
    if (isDriving) onMove(visibleState, now / 1000);
    // A bike on its side slides on metal and not on its tyres.
    const skid = isDriving && !ride.fall.isDown() ? visibleState.skid : 0;
    skidMarks.update(getSkidWheels(visibleState, ride.numbers), skid, frameTime);
    const bump = ride.suspension.read(progress);
    const drawnState = {
      ...ride.applyRideHeight(visibleState, frameTime),
      isBraking: isBrakePressed(readControls(), visibleState.speed)
    };
    const bar = ride.handlebarShake.read(progress);
    const pose = ride.fall.read(progress);
    ride.draw(drawnState, { bump, bar, pose, spitLean: gutka.getLean() }, frameTime);
    ride.thrown.update(drawnState, pose, frameTime, rivals.getStates());
    transfer.update(drawnState, frameTime);
    // Nobody spits from a bike, but the last drops may still be flying.
    const mouth = ride.canSpit ? ride.model.getMouth() : ride.model.getEyes();
    gutka.update(drawnState, mouth, frameTime);
    spitView.update();
    onFrame(frameTime);
    showSmother(drawnState, frameTime);
    smoke.update(drawnState, frameTime, {
      cranking: ride.ignition.getSmoke(),
      isSmoking: ride.hasSmoke
    });
    if (isDriving && !ride.ignition.isCranking()) {
      onSkid(skid, visibleState.speed);
      onEngineTurn(ride.engine.update(visibleState.speed, readControls(), frameTime));
    }
    // The camera ignores kerbs and most of each bump, so the whole view does not bounce.
    const cameraY = visibleState.y + bump.lift * ride.numbers.bump.cameraShare;
    const drag = cameraDrag.read();
    if (isLookingOut()) {
      driverCamera.update(ride.model.getEyes(), visibleState, bump, drag, frameTime);
    } else if (isDriving) {
      chaseCamera.update(
        // Turning with a bike that spins on the road would make the player dizzy.
        ride.fall.isDown()
          ? { ...visibleState, y: cameraY, yaw: yawBeforeFall }
          : { ...visibleState, y: cameraY },
        drag,
        frameTime,
        street.getClearDistance
      );
    } else {
      menuCamera.update(visibleState, frameTime);
    }
    // Before anything looks at how far away the camera is.
    inspector?.update();
    rivals.draw(camera, window.innerHeight, frameTime);
    showUpperBeams(drawnState, frameTime);
    if (isDriving) passengers.meet(visibleState, frameTime);
    passengers.update(camera, window.innerHeight, frameTime, [
      ...(isDriving ? [visibleState] : []),
      ...rivals.getStates()
    ]);
    // Nobody calls an auto that has somebody on board.
    if (isDriving && ride.isCalled && !shownTrip)
      passengerCalls.update(passengers.getWaiting(), visibleState, frameTime);
    sun.follow(visibleState);
    street.update(visibleState, frameTime, [
      ...traffic.getMainRoadTraffic(),
      ...accidents.getRoadblocks()
    ]);
    street.showSignals(traffic.getSignalColours());
    trafficView.update(progress, frameTime, visibleState);
    accidents.updateRiders(frameTime);
    accidentView.update(progress, visibleState);
    for (const scooter of parkedScooters.getMoved(progress)) {
      street.moveScooter(scooter);
      streetShadows.moveScooter(scooter);
    }
    const movedCars = parkedCars.getMoved(progress);
    street.showMovedCars(movedCars, frameTime);
    streetShadows.moveCars(movedCars);
    onCarAlarm(parkedCars.getAlarmDistance(visibleState));
    streetShadows.update({
      camera,
      viewer: visibleState,
      progress,
      people: passengers.listShown()
    });
    renderer.render(scene, camera);
    if (isDriving) sky.watchSpeed(frameTime);
  });

  // Lets whoever builds the game look at things from close by. Not in the published page.
  if (import.meta.env.DEV) {
    const { createInspector } = await import('./inspector.js');
    inspector = createInspector({
      camera,
      renderer,
      map,
      traffic,
      getRivals: rivals.getStates,
      onLook: putBack,
      // For the film camera of tools/film/.
      stage: { scene, sun, sky, street, driving, smoke, getRide: () => ride }
    });
  }

  // Puts the rickshaw at { x, z, yaw } without sliding there.
  function putBack(place) {
    driving.placeAt(place);
    ride.reset();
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
    touch.setEnabled(isOn);
    sky.holdSurroundings(isOn);
    if (isOn) {
      if (place) putBack(place);
      ride.engine.reset();
      ride.ignition.start();
      prepareView();
      return;
    }
    ride.ignition.cancel();
    smother.reset();
    skidMarks.clear();
    putBack(spawn);
    parkedScooters.reset();
    parkedCars.reset();
    accidents.reset();
    prepareView();
    // What had to wait for the end of the match.
    qualitySwitch.goOn();
  }

  // Paints another number on the vehicles of the player.
  function setPlate(chosen) {
    plate = chosen;
    for (const { model } of Object.values(rides)) model.setPlate(plate);
  }

  // Gives the vehicles of the player another look, as in shared/looks.js.
  function setLook(chosen) {
    look = chosen;
    for (const { model } of Object.values(rides)) model.setLook(look);
  }

  // Changes how much of the street is drawn, with the numbers of quality.js.
  function setQuality(numbers) {
    sky.setQuality(numbers);
    trafficView.setQuality(numbers);
    setSurfaceSharpness(renderer, scans, numbers.surfaceSharpness);
    qualitySwitch.set(numbers);
  }

  return {
    map,
    setQuality,
    // Whether some of that only shows after the match.
    isQualityWaiting: qualitySwitch.isWaiting,
    showMatch,
    flashUpperBeam,
    setPlate,
    setLook,
    setDriving,
    prepare,
    setTimeOfDay,
    // The other players as listed by roomConnection.js, or nobody.
    showRivals: (players) => rivals.receive(players, currentState),
    putBack,
    // The player's auto has driven into the smoke of a bike, as the server says.
    feelSmoke: () => smother.start(currentState.speed),
    setCovered: (isOn) => (isCovered = isOn),
    shareStreet,
    showStreet,
    showCrash,
    // Takes a crash with another player from the server, as { from, numbers }.
    showPlayerCrash: rivalContact.receive,
    showShove,
    showKnockdown: crossers.receiveKnockdown
  };
}
