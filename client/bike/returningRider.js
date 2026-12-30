import { BIKE } from '../../shared/config.js';
import { recolour } from '../recolour.js';
import { dressInPaint } from './looks.js';
import { easeBetween, smoothingFactor } from '../../shared/math.js';
import { isSliding, stopSliding } from '../../shared/people/fallenPerson.js';
import { createRemount, createSteps, fromPlace } from './remount.js';
import { createRiderBody, SIDES } from './riderBody.js';
import {
  blendPoses,
  createSeatPose,
  getLiftingPose,
  getMountingPose,
  getRisingPose,
  getStandingPlace,
  getWalkingPose,
  LIMP,
  placePose,
  raiseAboveRoad,
  RISEN_FEET
} from './riderPoses.js';
import { getTumblingPose } from './tumblingPose.js';
import { createWalkRound } from './walkRound.js';

const { downTime, upTime, upBefore, remount: REMOUNT, thrown: THROWN } = BIKE.fall;
const AVERAGE = { height: 1, build: 1 };
// How quickly his feet follow a step in the road.
const GROUND_SPEED = 14;
// He reaches for the bike from this close to where he should stand, and not at all from the second distance on.
const REACH = { near: 0.3, far: 0.8 };

// The player's own rider from when he is thrown off until he sits on the bike again. `rider` is the one
// of rider.js, who takes over from him in the same pose, and `material` his own.
export function createReturningRider({
  look,
  material,
  rider,
  getGroundHeight,
  getFreeWay
}) {
  const body = createRiderBody(look, material);
  const remount = createRemount({ getFreeWay });
  const walkRound = createWalkRound({ getFreeWay, room: THROWN.room });
  const steps = createSteps();
  let isWalking = false;
  let height = 0;
  let back = 0;
  let sitting = null;

  // Starts at the seat, which is `seatBack` metres behind the middle of the bike.
  function start(seatBack) {
    recolour(body.mesh.geometry, dressInPaint(rider.getPaint()));
    remount.reset();
    walkRound.reset();
    isWalking = false;
    back = seatBack;
    sitting = createSeatPose(rider.getHolds(), -back);
    // At a stop his feet were on the road.
    sitting.feet = rider.getFeet(-back);
  }

  // On his feet, first on the way and then bending down to the bike.
  function getStandingPose({ place, speed, gone, off }, time, bike, holds, dt) {
    if (!isWalking) {
      isWalking = true;
      height = getGroundHeight(place.x, place.z);
      const { x, z, yaw } = bike.risenFrom;
      const feet = SIDES.map((side) => [
        side,
        fromPlace({ x, z, yaw }, RISEN_FEET[side])
      ]);
      steps.reset(Object.fromEntries(feet));
    }
    const ground = getGroundHeight(place.x, place.z);
    height += (ground - height) * smoothingFactor(GROUND_SPEED, dt);
    const feet = steps.update(place, dt);
    const walking = getWalkingPose({ ...place, y: height }, speed, feet, getGroundHeight);
    const liftFrom = downTime - upBefore - upTime;
    const isTime = easeBetween(
      liftFrom - REMOUNT.reachTime,
      liftFrom + REMOUNT.reachTime,
      time
    );
    const reaching = isTime * (1 - easeBetween(REACH.near, REACH.far, off));
    if (gone === 0 || reaching === 0) return walking;
    return blendPoses(
      walking,
      getLiftingPose(walking, holds, Math.abs(bike.lie)),
      reaching
    );
  }

  // Swinging himself onto the bike, worked out as seen from the bike.
  function getClimbingPose(standing, matrix, side, mounted) {
    if (mounted === 0) return standing;
    const seen = placePose(standing, matrix.clone().invert());
    const seat = createSeatPose(rider.getHolds());
    return placePose(getMountingPose(seen, seat, side, mounted), matrix);
  }

  // Call once per frame with the seconds since the fall. `bike` is { x, y, z, yaw, lie } as it is drawn, and
  // `boxes` are the vehicles that he has to walk round. `person` is told how far he has `risen`.
  function update(time, person, bike, dt, boxes) {
    const { fall, x, z, ground } = person;
    const isStill = !isSliding(fall) && fall.stillFor > 0;
    const done = remount.update(time, { x, z, yaw: fall.yaw, isStill }, bike, dt);
    person.risen = done.risen;
    if (done.risen > 0) stopSliding(fall);
    if (done.place) {
      const height = ground.height + REMOUNT.roomHeight;
      const timeLeft = downTime - REMOUNT.mountTime - time;
      Object.assign(done, walkRound.update(done, { height, timeLeft, boxes }, dt));
    }
    let pose =
      done.risen < 1
        ? getTumblingPose(person, { sitting, limp: LIMP, size: AVERAGE })
        : null;
    const risenFrom = { x, y: ground.height, z, yaw: fall.yaw };
    if (done.risen > 0) {
      const rising = placePose(getRisingPose(done.risen), getStandingPlace(risenFrom));
      pose = pose ? blendPoses(pose, rising, easeBetween(0, 0.3, done.risen)) : rising;
    }
    if (done.place) {
      const { matrixWorld } = rider.root;
      rider.root.updateWorldMatrix(true, false);
      const holds = rider.getHolds(matrixWorld);
      const standing = getStandingPose(done, time, { ...bike, risenFrom }, holds, dt);
      const upright = easeBetween(REMOUNT.departShare, 1, done.risen);
      const climbing = getClimbingPose(standing, matrixWorld, done.side, done.mounted);
      pose = blendPoses(pose, climbing, upright);
    }
    raiseAboveRoad(pose, getGroundHeight);
    body.setPose(pose);
    return done;
  }

  return { mesh: body.mesh, start, update };
}
