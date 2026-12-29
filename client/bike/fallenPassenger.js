import * as THREE from 'three';
import { BIKE } from '../../shared/config.js';
import { clamp, easeBetween } from '../../shared/math.js';
import { isSliding, stopSliding } from '../../shared/people/fallenPerson.js';
import { fromPlace } from './remount.js';
import {
  blendPoses,
  getPassengerRisingPose,
  getStandingPlace,
  LIMP,
  LIMP_IN_SAREE,
  placePose,
  raiseAboveRoad,
  scalePose
} from './riderPoses.js';
import { getTumblingPose } from './tumblingPose.js';

const { passenger: TIMES, remount: REMOUNT } = BIKE.fall;

// The passenger from when they are thrown off until they stand on the road again. `onUp` then gets
// them as { kind, id, x, z, yaw }, to let them walk away.
export function createFallenPassenger({ group, getGroundHeight, onUp }) {
  let body = null;
  let sitting = null;
  let time = 0;
  let riseAt = null;

  // Takes the `thrown` body of passenger.js, from a seat `back` metres behind the middle of the bike.
  function start(thrown, back) {
    body = thrown;
    group.add(body.mesh);
    sitting = placePose(body.seat, new THREE.Matrix4().makeTranslation(0, 0, -back));
    time = 0;
    riseAt = null;
  }

  // Whether they are still on the road. Their body may be needed for the next passenger.
  const isThere = () => body !== null && body.mesh.parent === group;

  // Takes them away.
  function reset() {
    if (isThere()) body.mesh.visible = false;
    body = null;
  }

  // Call once per frame. `person` is one of thrownRiders.js, who is told how far they have `risen`. Returns whether they
  // are still there.
  function update(person, dt) {
    if (!isThere()) return false;
    time += dt;
    const { fall, x, z, ground } = person;
    const { size, isSaree } = body;
    const isRested = !isSliding(fall) && fall.stillFor > 0 && time >= TIMES.lie.least;
    if (riseAt === null && (isRested || time >= TIMES.lie.most)) riseAt = time;
    const risen = riseAt === null ? 0 : clamp((time - riseAt) / TIMES.riseTime, 0, 1);
    person.risen = risen;
    if (risen > 0) stopSliding(fall);
    const limp = isSaree ? LIMP_IN_SAREE : LIMP;
    let pose = getTumblingPose(person, { sitting, limp, size });
    if (risen > 0) {
      const rising = scalePose(getPassengerRisingPose(risen), size.height);
      const place = getStandingPlace({ x, y: ground.height, z, yaw: fall.yaw });
      pose = blendPoses(pose, placePose(rising, place), easeBetween(0, 0.3, risen));
    }
    raiseAboveRoad(pose, getGroundHeight);
    body.setPose(pose);
    body.mesh.visible = true;
    if (risen < 1) return true;
    const ahead = { right: 0, back: -REMOUNT.feetAhead * size.height };
    const { kind, id } = body;
    reset();
    onUp({ kind, id, ...fromPlace({ x, z, yaw: fall.yaw }, ahead), yaw: fall.yaw });
    return false;
  }

  return { start, update, reset };
}
