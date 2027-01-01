import { Matrix4 } from 'three';
import {
  getStandingPlace,
  getWalkingPose,
  placePose,
  scalePose
} from '../../../client/bike/riderPoses.js';
import { createSteps } from '../../../client/bike/remount.js';
import { lerp } from '../../../shared/math.js';

// The hips of the people of the game are so many metres high.
const HIPS = 0.92;
// Whoever is further away than this from one step to the next was put there by a cut.
const JUMP = 0.4;

// Lets a `figure` of figure.js, whose hips are at `hips` metres, stand and walk like the people of the game.
export function createWalker(figure, { hips, getGround }) {
  const size = hips / HIPS;
  const steps = createSteps();
  let before = null;

  // A pose of the game's people in the world for somebody of this size.
  function shrink(pose, { x, y, z }) {
    const back = placePose(pose, new Matrix4().makeTranslation(-x, -y, -z));
    return placePose(scalePose(back, size), new Matrix4().makeTranslation(x, y, z));
  }

  // Both feet go on the ground at once after a cut.
  function putDown({ x, z, yaw }) {
    const stand = (side) => ({
      x: x + side * 0.09 * Math.cos(yaw),
      z: z - side * 0.09 * Math.sin(yaw)
    });
    steps.reset({ [-1]: stand(-1), 1: stand(1) });
  }

  // Walks through `place` { x, y, z, yaw } at `pace` metres a second. `raise` lifts the hand of a side to a place `at` seen
  // from her, by a `share` from 0 to 1, and `look` turns her head to the left.
  function walk(place, pace, dt, { raise = null, look = 0 } = {}) {
    if (!before || Math.hypot(place.x - before.x, place.z - before.z) > JUMP)
      putDown(place);
    before = place;
    const pose = shrink(
      getWalkingPose(place, pace, steps.update(place, dt), getGround),
      place
    );
    const turned = getStandingPlace({ ...place, yaw: place.yaw + look });
    pose.head.setFromRotationMatrix(turned);
    if (raise) {
      const hand = pose.hands[raise.side];
      const goal = hand.end
        .clone()
        .set(...raise.at)
        .applyMatrix4(getStandingPlace(place));
      hand.end.lerp(goal, raise.share);
      const elbow = hand.end.clone().add(pose.hip).multiplyScalar(0.5);
      hand.hint.lerp(elbow.setY(lerp(pose.hip.y, elbow.y, 0.3)), raise.share);
    }
    figure.setPose(pose);
  }

  // Takes a `pose` of her own size at a place.
  function stand(place, pose) {
    before = null;
    figure.setPose(placePose(pose, getStandingPlace(place)));
  }

  return { walk, stand };
}
