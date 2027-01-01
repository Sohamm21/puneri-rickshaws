import * as THREE from 'three';
import { PASSENGERS } from '../../../shared/config.js';
import { easeBetween } from '../../../shared/math.js';
import { createSteps, fromPlace } from '../../bike/remount.js';
import {
  blendPoses,
  getStandingPlace,
  getWalkingPose,
  placePose,
  raiseAboveRoad
} from '../../bike/riderPoses.js';
import { SIDES } from '../../bike/riderBody.js';
import { JOINTS } from '../street/bodyShape.js';
import { createAlighting, createBoarding } from './boarding.js';
import { createWavingPose, readMovement } from './boardingPoses.js';

const { boarding: BOARDING } = PASSENGERS;

// Hips and hands of getWalkingPose are for somebody of 1.74 m. Moves them to those of another height.
function fitHeight(pose, height) {
  const change = (height - 1) * JOINTS.hip.y;
  pose.hip.y += change;
  for (const side of SIDES) {
    pose.hands[side].end.y += change;
    pose.hands[side].hint.y += change;
  }
  return pose;
}

// Draws the player's own passengers while they get on and off. They are the bodies of passenger.js, so
// they stay the same person on the seat. `getGroundHeight` is how high the road is at x, z, and
// `onOff` gets whoever stands on the road again as { kind, id, x, z, yaw }, with the { x, z, yaw } of the
// vehicle that they got off.
export function createTransfer({ getGroundHeight, onOff }) {
  const group = new THREE.Group();
  // Who is on board or on the way there, as last told.
  let wanted = null;
  // Somebody who gets on and somebody who gets off, or null.
  let boarding = null;
  let alighting = null;

  // How high the ground beside the door is, seen from a vehicle placed by `matrix`.
  function getDoorGround({ door }, matrix) {
    const place = new THREE.Vector3(door.right, 0, door.back).applyMatrix4(matrix);
    return getGroundHeight(place.x, place.z) - place.y;
  }

  // Shows a `body` in a pose of the world. Whoever is still low on the road picks up their feet as much
  // as they `hurry`, so that a vehicle that drives off does not drag them.
  function draw(body, pose, hurry) {
    for (const side of SIDES) {
      const foot = pose.feet[side];
      const height = foot.end.y - getGroundHeight(foot.end.x, foot.end.z);
      const lift = hurry * BOARDING.hopHeight * (1 - easeBetween(0.1, 0.4, height));
      pose.feet[side] = { ...foot, end: foot.end.clone().setY(foot.end.y + lift) };
    }
    raiseAboveRoad(pose, getGroundHeight);
    body.setPose(pose);
  }

  // Lets the passenger { kind, id } get on a vehicle of `model`, from where they stood at the kerb. They stay there for
  // as long as `hasToWait` says so. `walk` is how fast they go, instead of the usual way for that vehicle.
  function getOn(model, passenger, from, { hasToWait = () => false, walk } = {}) {
    // Their body may still belong to the last one of the same kind.
    if (alighting?.body.kind === passenger.kind) finishAlighting();
    const seat = model.passenger;
    seat.show(passenger);
    const body = seat.getSitting();
    const { look, size } = body;
    const { place } = seat;
    group.add(body.mesh);
    const steps = createSteps(BOARDING.steps);
    const footAt = (side) =>
      fromPlace(from, { right: side * JOINTS.ankle.x, back: JOINTS.ankle.z });
    steps.reset({ [-1]: footAt(-1), 1: footAt(1) });
    boarding = {
      model,
      seat,
      body,
      steps,
      hasToWait,
      motion: createBoarding(
        from,
        place.door,
        place.getFacing(look),
        walk ? { ...(place.pace ?? BOARDING), walk } : place.pace
      ),
      waving: createWavingPose(from.hand, size.height),
      time: 0,
      place: from,
      climbed: 0,
      keys: null,
      lastPose: null
    };
  }

  // Walks to the vehicle, and lowers the hand on the first steps.
  function drawWalk({ body, steps, waving, time }, { place, speed, hurry }, dt) {
    const y = getGroundHeight(place.x, place.z);
    const walking = fitHeight(
      getWalkingPose({ ...place, y }, speed, steps.update(place, dt), getGroundHeight),
      body.size.height
    );
    const greeting = {
      ...placePose(waving, getStandingPlace({ ...place, y })),
      feet: walking.feet
    };
    const pose = blendPoses(greeting, walking, easeBetween(0, BOARDING.lowerTime, time));
    draw(body, pose, 0);
    return { ...pose, hurry };
  }

  function updateBoarding(vehicle, dt) {
    const { model, seat, body, motion } = boarding;
    // They were thrown off, or everything was put back.
    if (seat.getSitting() !== body) {
      boarding = null;
      return;
    }
    if (boarding.hasToWait()) {
      drawWalk(boarding, { place: boarding.place, speed: 0, hurry: 0 }, dt);
      body.mesh.visible = true;
      return;
    }
    boarding.time += dt;
    const now = motion.update(vehicle, dt);
    boarding.place = now.place;
    boarding.climbed = now.climbed;
    const away = Math.hypot(now.place.x - vehicle.x, now.place.z - vehicle.z);
    if (now.phase === 'seated' || away > BOARDING.tooFar) {
      seat.settle(body);
      boarding = null;
      return;
    }
    if (now.phase === 'walk') {
      boarding.lastPose = drawWalk(boarding, now, dt);
      body.mesh.visible = true;
      return;
    }
    const matrix = model.chassis.matrixWorld;
    boarding.keys ??= seat.place.getClimb(
      body.look,
      getDoorGround(seat.place, matrix),
      body.size.height
    );
    const climbing = placePose(readMovement(boarding.keys, now.climbed), matrix);
    const share = easeBetween(0, (seat.place.pace ?? BOARDING).blendShare, now.climbed);
    draw(body, blendPoses(boarding.lastPose ?? climbing, climbing, share), now.hurry);
    // Not right before the eyes of a rider who looks out.
    body.mesh.visible = seat.root.visible;
  }

  // Lets whoever sits on a vehicle of `model` get off.
  function getOff(model, isCancelled) {
    const seat = model.passenger;
    if (boarding && boarding.climbed === 0) {
      stepBack();
      return;
    }
    boarding = null;
    if (alighting) finishAlighting();
    const body = seat.takeOff();
    if (!body) return;
    group.add(body.mesh);
    alighting = {
      model,
      seat,
      body,
      motion: createAlighting({
        isCancelled,
        outAt: seat.place.outAt,
        pace: seat.place.pace
      }),
      isCancelled,
      keys: null,
      frame: null,
      matrix: null
    };
  }

  // Somebody who has not climbed on yet walks off again.
  function stepBack() {
    const { seat, body, place } = boarding;
    boarding = null;
    seat.show(null);
    body.mesh.visible = false;
    onOff({ kind: body.kind, id: body.id, ...place }, place);
  }

  // Where the vehicle was when their feet reached the ground, moved on with them.
  function getFrameMatrix({ matrix, frame }, now) {
    return new THREE.Matrix4()
      .makeTranslation(now.x - frame.x, 0, now.z - frame.z)
      .multiply(matrix);
  }

  // Lets somebody of the crowd take over from whoever gets off.
  function finishAlighting(vehicle = alighting.vehicle) {
    const { seat, body } = alighting;
    alighting = null;
    body.mesh.visible = false;
    if (!vehicle) return;
    const { x, z } = fromPlace(vehicle, seat.place.door);
    const yaw = vehicle.yaw + seat.place.getExitFacing(body.look);
    onOff({ kind: body.kind, id: body.id, x, z, yaw }, vehicle);
  }

  function updateAlighting(vehicle, dt) {
    const { model, seat, body, motion } = alighting;
    const now = motion.update(vehicle, dt);
    if (now.frame && !alighting.frame) {
      alighting.frame = now.frame;
      alighting.matrix = model.chassis.matrixWorld.clone();
    }
    const place = now.frame ?? vehicle;
    alighting.vehicle = { x: place.x, z: place.z, yaw: place.yaw };
    if (now.phase === 'done') {
      finishAlighting();
      return;
    }
    const matrix = now.frame
      ? getFrameMatrix(alighting, now.frame)
      : model.chassis.matrixWorld;
    if (now.phase === 'leave') {
      alighting.keys ??= seat.place.getDescent(
        body.look,
        getDoorGround(seat.place, matrix),
        body.size.height
      );
    }
    const pose = alighting.keys ? readMovement(alighting.keys, now.left) : body.seat;
    draw(body, placePose(pose, matrix), now.frame ? now.hurry : 0);
    body.mesh.visible = seat.root.visible || Boolean(now.frame);
  }

  // Shows who should be on board of `model`, as { kind, id } or null. `takeFromKerb` is that of the
  // passengers at the kerb. Somebody who was not to be seen there is on the seat at once.
  function show(model, passenger, { takeFromKerb, isCancelled }) {
    if (wanted?.id === passenger?.id && wanted?.kind === passenger?.kind) return;
    if (wanted) getOff(model, isCancelled);
    wanted = passenger;
    if (!passenger) {
      model.setPassenger(null);
      return;
    }
    const from = takeFromKerb(passenger.id);
    if (from) getOn(model, passenger, from);
    else model.setPassenger(passenger);
  }

  // Lets somebody who fell off, and stands on the road again as `person` { kind, id, x, z, yaw }, get back on once
  // `hasToWait` is over. Returns false if they are not on this trip any more.
  function getBackOn(model, person, hasToWait) {
    if (wanted?.id !== person.id || wanted.kind !== person.kind) return false;
    const { x, z, yaw } = person;
    // The seat still counts them as its own.
    model.passenger.show(null);
    const from = { x, y: getGroundHeight(x, z), z, yaw, hand: 0 };
    getOn(model, wanted, from, { hasToWait, walk: BOARDING.walkAfterFall });
    return true;
  }

  // Whether the vehicle has to stand now, until somebody who gets off has a foot on the road. Whoever does not want to
  // go on with the driver gets off at the next stop, and does not stop them.
  function isHolding() {
    if (!alighting || alighting.frame) return false;
    return alighting.keys !== null || !alighting.isCancelled;
  }

  // Call when the vehicle goes over, before its people are thrown off. Whoever is not on it stays there.
  function fallOver() {
    if (boarding && boarding.climbed === 0) stepBack();
    boarding = null;
    if (alighting) finishAlighting();
  }

  // Takes everybody away at once.
  function reset() {
    if (alighting) alighting.body.mesh.visible = false;
    if (boarding) boarding.seat.show(null);
    wanted = null;
    boarding = null;
    alighting = null;
  }

  // Call once per frame, after the vehicle has been moved to where it is drawn at `vehicle`
  // { x, z, yaw, speed }.
  function update(vehicle, dt) {
    for (const [moving, updateIt] of [
      [boarding, updateBoarding],
      [alighting, updateAlighting]
    ]) {
      if (!moving) continue;
      moving.model.chassis.updateWorldMatrix(true, false);
      updateIt(vehicle, dt);
    }
  }

  return { group, show, getBackOn, isHolding, fallOver, reset, update };
}
