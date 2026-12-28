import { RICKSHAW } from '../../shared/config.js';
import { lerp } from '../../shared/math.js';
import { createSpring } from '../../shared/spring.js';

// The springs are quick, so each physics step is split up to follow them closely.
const PARTS_PER_STEP = 4;

// Keeps a value within `most` on both sides, without a sudden stop.
const limitSoftly = (value, most) => most * Math.tanh(value / most);

// The handlebar being knocked about in the driver's hands. It is joined to the front wheel, so it
// goes up and down with that wheel, and what the wheel runs into kicks it. This is only for the
// picture: it never steers the rickshaw.
export function createHandlebarShake({ handlebarShake: SHAKE } = RICKSHAW) {
  let lift;
  let turn;
  let pose;
  let previousPose;

  // Holds the bar still, for a new game.
  function reset() {
    lift = createSpring(SHAKE.lift);
    turn = createSpring(SHAKE.turn);
    pose = { lift: 0, turn: 0 };
    previousPose = pose;
  }

  // A wheel hits something, as told by onHit in suspension.js. A hole turns the front wheel towards
  // its deeper middle, the way the rickshaw is pulled too. Back wheels are only felt through the frame.
  function hit({ hardness, wheel, side }) {
    const force = hardness * (wheel === 'front' ? 1 : SHAKE.rearShare);
    lift.kick(force * SHAKE.lift.kick);
    turn.kick(force * (SHAKE.turn.wobble - side * SHAKE.turn.kick));
  }

  // Call once per physics step, with how far the front wheel is above a level road.
  function update(wheelHeight, dt) {
    const target = wheelHeight * SHAKE.lift.wheelShare;
    let lifted;
    let turned;
    for (let i = 0; i < PARTS_PER_STEP; i++) {
      lifted = lift.update(target, dt / PARTS_PER_STEP);
      turned = turn.update(0, dt / PARTS_PER_STEP);
    }
    previousPose = pose;
    pose = {
      lift: limitSoftly(lifted, SHAKE.lift.most),
      turn: limitSoftly(turned, SHAKE.turn.most)
    };
  }

  // How to draw the bar, `progress` of the way between two steps: metres up and radians to the left.
  function read(progress) {
    return {
      lift: lerp(previousPose.lift, pose.lift, progress),
      turn: lerp(previousPose.turn, pose.turn, progress)
    };
  }

  reset();
  return { hit, update, read, reset };
}
