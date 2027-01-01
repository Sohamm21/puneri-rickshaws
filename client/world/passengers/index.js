import * as THREE from 'three';
import { PASSENGER_KINDS, PASSENGERS, ROOM } from '../../../shared/config.js';
import { lerp, moveTowards, smoothingFactor } from '../../../shared/math.js';
import { getPlayerSize } from '../../../shared/playerSize.js';
import { findKerbSpots } from '../../../shared/match/kerbSpots.js';
import { createStride, takeSteps } from '../../../shared/people/bodyMotion.js';
import { getVisibility, isLying } from '../../../shared/people/fallenPerson.js';
import { createLook } from '../../../shared/people/personLook.js';
import { isSignShown } from '../../match/signBlink.js';
import { createCrowd } from '../street/people.js';
import { enableShadows } from '../sun.js';
import { createDestinationMarker } from './destinationMarker.js';
import { createFareMarkers } from './fareMarkers.js';
import { getPassengerLook, PASSENGER_LOOKS } from './looks.js';
import { fallOn, meetVehicle } from './runOver.js';
import { createWalkAway, findWayHome, findWayOff } from './walkAway.js';

// Enough for everybody who waits, with some who are just fading away.
const MOST = ROOM.maxPlayers + PASSENGERS.extraWaiting + 4;
// Like others on the street: a full model near by, and a simple one from there on.
const LEVELS = [
  { isDetailed: true, from: 0, to: 24 },
  { isDetailed: false, from: 24, to: 160 }
];
const FADE_RATE = 2.5;
// The hand that stops the traffic goes a little up and down, this many times a second.
const WAVE = { least: 0.72, most: 1, perSecond: 0.7 };

// The ground of somebody who walks, for the traffic to steer round.
const FOOTPRINT = { halfWidth: 0.3, halfLength: 0.3 };
// Whoever walks away looks at vehicles up to so many metres away.
const VEHICLE_REACH = 15;
// How quickly a raised hand goes down, as a share of the way in a second.
const LOWER_RATE = 2;
// How quickly feet follow a kerb.
const GROUND_RATE = 14;

// Somebody who can stand at the kerb. `passenger` is null while nobody needs them, and `walk` is one of
// walkAway.js for somebody who got off or fell off.
function createStander() {
  return {
    passenger: null,
    isLeaving: false,
    // Whether they are still there, but not for this driver.
    isLost: false,
    // Whether they give up in a few seconds.
    isLeavingSoon: false,
    walk: null,
    placement: { x: 0, y: 0, z: 0, yaw: 0, visibility: 0 },
    ...createStride(0),
    ...createLook(Math.random)
  };
}

// The vehicles that somebody at `place` has to look out for, with their size.
const findNear = (vehicles, place) =>
  vehicles
    .filter(({ x, z }) => Math.hypot(x - place.x, z - place.z) < VEHICLE_REACH)
    .map((vehicle) => ({ ...vehicle, ...getPlayerSize(vehicle) }));

// Whether somebody stands at the kerb and would still come along.
function isWaiting({ passenger, isLeaving, isLost, walk, placement }) {
  return passenger !== null && !isLeaving && !isLost && !walk && !placement.fall;
}

// The passengers who wait at the kerb, the signs above them, and the marker where the own passenger
// wants to get off. `onRunOver` gets the number of a passenger whom the player ran over.
export function createPassengerView(map, { onRunOver = () => {} } = {}) {
  const spots = findKerbSpots(map);
  const group = new THREE.Group();
  const standers = {};
  const crowds = [];
  for (const kind of Object.keys(PASSENGER_KINDS)) {
    standers[kind] = Array.from({ length: MOST }, createStander);
    const members = standers[kind].map((person) => ({
      person,
      getPlacement: ({ placement }) => placement
    }));
    for (const level of LEVELS)
      crowds.push(createCrowd(PASSENGER_LOOKS[kind], members, level));
  }
  group.add(...crowds.map(({ mesh }) => mesh));
  enableShadows(group);
  const markers = createFareMarkers(MOST);
  const destination = createDestinationMarker(map);
  group.add(markers.group, destination.group);
  const everyone = Object.values(standers).flat();
  // Whoever was run over does not stand there again, while the others can still pick them up.
  const runOver = new Set();
  let waveTime = 0;

  // Everybody who waits for this driver, as { id, isWoman, x, z }.
  function getWaiting() {
    return Object.entries(standers).flatMap(([kind, people]) =>
      people.filter(isWaiting).map(({ passenger, placement: { x, z } }) => ({
        id: passenger,
        isWoman: Boolean(PASSENGER_LOOKS[kind].isWoman),
        x,
        z
      }))
    );
  }

  // Lets somebody stand at their spot, always looking the same for the same passenger.
  function place(stander, { id, spot, isLost, isLeavingSoon }) {
    const { x, z, yaw, side } = spots[spot];
    Object.assign(stander, getPassengerLook(id), createStride(0), {
      passenger: id,
      isLeaving: false,
      isLost,
      isLeavingSoon,
      walk: null,
      // The arm on the side that the traffic comes from.
      arm: side === 'west' ? 1 : -1,
      home: { x, z },
      placement: { x, y: map.surfaceHeightAt(x, z), z, yaw, visibility: 0 }
    });
  }

  // Takes the passenger numbered `id` away from the kerb at once, for somebody who gets on. Returns how
  // they stood there, as { x, y, z, yaw, hand }, or null if they were not to be seen.
  function takeFromKerb(id) {
    const stander = everyone.find(
      ({ passenger, walk, placement }) => passenger === id && !walk && !placement.fall
    );
    if (!stander) return null;
    const { placement, hand = 0 } = stander;
    const { visibility, ...place } = placement;
    stander.passenger = null;
    placement.visibility = 0;
    return visibility > 0 ? { ...place, hand } : null;
  }

  // Whether { x, z } is near enough to the spot numbered `index` to get off there.
  function isAtSpot(index, { x, z }) {
    const spot = spots[index];
    return (
      Math.hypot(spot.x - x, spot.z - z) <= PASSENGERS.dropReach + PASSENGERS.dropSlack
    );
  }

  // Lets the passenger { kind, id, x, z, yaw } who stands on the road walk off to the footpath, away
  // from the `vehicle`, and first past the points `round` it.
  function walkAway({ kind, id, x, z, yaw }, vehicle, round = []) {
    const free = standers[kind].find((stander) => stander.passenger === null);
    if (!free) return;
    const points = [...round, ...findWayOff(map, round.at(-1) ?? { x, z }, vehicle)];
    Object.assign(free, getPassengerLook(id), createStride(0), {
      passenger: id,
      isLeaving: false,
      walk: createWalkAway(points, { x, z, yaw }),
      hand: 0,
      placement: { x, y: map.surfaceHeightAt(x, z), z, yaw, visibility: 1 }
    });
  }

  // Lets somebody who has waited at the kerb for too long walk off along the footpath.
  function giveUp(stander) {
    const { placement } = stander;
    stander.walk = createWalkAway(findWayHome(map, placement), placement);
  }

  // Moves on somebody who walks away, round the `vehicles` of the players. They are gone once they are on the footpath
  // or far away.
  function walkOn(stander, camera, dt, vehicles) {
    const { placement } = stander;
    const near = findNear(vehicles, placement);
    const { x, z, yaw, speed, isLeaving } = stander.walk.update(dt, near);
    const ground = map.surfaceHeightAt(x, z);
    const y = lerp(placement.y, ground, smoothingFactor(GROUND_RATE, dt));
    Object.assign(placement, { x, y, z, yaw });
    takeSteps(stander, speed, dt);
    stander.hand = moveTowards(stander.hand ?? 0, 0, LOWER_RATE * dt);
    const away = Math.hypot(x - camera.position.x, z - camera.position.z);
    if (isLeaving || away > PASSENGERS.walkAway.goneDistance) stander.isLeaving = true;
  }

  // The ground of everybody who walks away.
  function getFootprints() {
    return everyone
      .filter(({ walk }) => walk)
      .map(({ placement: { x, z, yaw } }) => ({ x, z, yaw, ...FOOTPRINT }));
  }

  // Everybody who can be seen, as { person, place }.
  const listShown = () =>
    everyone
      .filter(({ passenger }) => passenger !== null)
      .map((person) => ({ person, place: person.placement }));

  // Lets everybody at the kerb, or on their way from it, meet the player's vehicle, given as a driving state.
  function meet(state, dt) {
    if (dt <= 0) return;
    for (const stander of everyone) {
      const { passenger, isLeaving, placement } = stander;
      if (passenger === null || isLeaving || placement.fall) continue;
      if (!meetVehicle(map, stander, state, dt)) continue;
      runOver.add(passenger);
      onRunOver(passenger);
    }
  }

  // Everyone lying where a wheel could go over them.
  function getPeopleOnRoad() {
    return everyone
      .map(({ placement }) => placement)
      .filter(({ fall }) => fall && isLying(fall) && getVisibility(fall) > 0.5)
      .map(({ x, z, fall }) => ({ x, z, direction: fall.direction }));
  }

  // Shows a view of shared/match/match.js, or nobody without one.
  function show(view) {
    const waiting = (view?.passengers ?? []).filter(({ id }) => !runOver.has(id));
    // Numbers begin again with the next match.
    if (!view) runOver.clear();
    for (const stander of everyone) {
      // Whoever walks away does so by themselves, unless the player leaves.
      if ((stander.walk || stander.placement.fall) && view) continue;
      const isGone = !waiting.some(({ id }) => id === stander.passenger);
      const isOnFoot = isGone && Boolean(view?.walkedOff?.includes(stander.passenger));
      if (isOnFoot && !stander.isLeaving) giveUp(stander);
      else stander.isLeaving = isGone;
    }
    for (const passenger of waiting) {
      const known = everyone.find((stander) => stander.passenger === passenger.id);
      if (known) {
        known.isLost = passenger.isLost;
        known.isLeavingSoon = passenger.isLeavingSoon;
        continue;
      }
      const free = standers[passenger.kind].find((stander) => stander.passenger === null);
      if (free) place(free, passenger);
    }
    destination.show(view?.trip ? spots[view.trip.to] : null);
    // With somebody on board, the others are only people at the kerb.
    markers.setVisible(!view?.trip);
  }

  // Call once per frame, when the camera is in its place. `screenHeight` is in pixels of the page, and
  // `vehicles` are the driving states of all players.
  function update(camera, screenHeight, dt, vehicles = []) {
    const now = performance.now() / 1000;
    waveTime += dt;
    const swing = (1 + Math.sin(waveTime * WAVE.perSecond * Math.PI * 2)) / 2;
    for (const stander of everyone) {
      if (stander.passenger === null) continue;
      if (stander.placement.fall && !stander.isLeaving) {
        if (fallOn(map, stander, dt)) stander.passenger = null;
        continue;
      }
      if (stander.walk) walkOn(stander, camera, dt, vehicles);
      const { placement, isLeaving, arm } = stander;
      const wanted = isLeaving ? 0 : 1;
      placement.visibility = moveTowards(placement.visibility, wanted, FADE_RATE * dt);
      if (!stander.walk)
        stander.hand = arm * (WAVE.least + (WAVE.most - WAVE.least) * swing);
      if (isLeaving && placement.visibility === 0)
        Object.assign(stander, { passenger: null, walk: null });
    }
    for (const crowd of crowds) crowd.update(camera.position);
    markers.update(
      everyone
        .filter(isWaiting)
        .filter(({ isLeavingSoon }) => isSignShown(isLeavingSoon, now))
        .map(({ placement }) => placement),
      camera,
      screenHeight
    );
    destination.update(camera);
  }

  return {
    group,
    show,
    getWaiting,
    takeFromKerb,
    isAtSpot,
    walkAway,
    meet,
    getPeopleOnRoad,
    update,
    getFootprints,
    listShown
  };
}
