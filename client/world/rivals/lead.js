import { RIVALS } from '../../../shared/config.js';
import { clamp, lerp, moveTowards, smoothingFactor } from '../../../shared/math.js';
import { getStateVelocity } from '../../../shared/playerCrash.js';

const { showDelay, longestSlide, lead: LEAD } = RIVALS;

// Rivals are shown a moment late, which nobody notices from far away. Close by it matters: both would think that the
// other one is still behind them. So a rival who comes near is drawn where they should be by now.
export function createLead() {
  // How far from the last news of them they are drawn, in metres.
  let shift = { x: 0, z: 0 };
  let shown = { x: 0, z: 0 };
  // Where they were last heard of, and the velocity { x, z } between the last two of these places.
  let heard = null;
  let velocity = { x: 0, z: 0 };
  // The velocity that a crash gave them, until the news of it is here.
  let knocked = null;
  let knockedFor = 0;
  // How many seconds ago they were where they are drawn, as far as the page can tell.
  let behind = showDelay;

  // Measures how they move. Their speed alone is not enough: whoever drifts or is pushed does not go where their nose
  // points.
  function measure(state, dt) {
    const last = heard ?? state;
    const [x, z] = [state.x - last.x, state.z - last.z];
    const hasJumped = !heard || Math.hypot(x, z) > longestSlide;
    heard = { x: state.x, z: state.z };
    if (hasJumped) velocity = getStateVelocity(state);
    if (hasJumped || dt === 0) return;
    const amount = smoothingFactor(LEAD.velocityRate, dt);
    velocity = {
      x: lerp(velocity.x, x / dt, amount),
      z: lerp(velocity.z, z / dt, amount)
    };
  }

  // Moves the shift towards where it should be, at a limited speed so that nobody jumps.
  function followNews(wanted, dt) {
    const [x, z] = [wanted.x - shift.x, wanted.z - shift.z];
    const missing = Math.hypot(x, z);
    // Somebody who was put somewhere else should not slide there.
    if (missing > longestSlide) return wanted;
    const share = missing ? moveTowards(0, missing, LEAD.shiftSpeed * dt) / missing : 0;
    return { x: shift.x + x * share, z: shift.z + z * share };
  }

  // Moves a driving state on. `distance` is how many metres away the player is.
  function apply(state, distance, dt) {
    measure(state, dt);
    knockedFor -= dt;
    if (knockedFor <= 0) knocked = null;
    if (knocked) {
      shown = { x: shown.x + knocked.x * dt, z: shown.z + knocked.z * dt };
      shift = { x: shown.x - state.x, z: shown.z - state.z };
      return { ...state, ...shown };
    }
    const nearness = clamp((LEAD.from - distance) / (LEAD.from - LEAD.full), 0, 1);
    const ahead = nearness * (showDelay + LEAD.lineDelay);
    behind = Math.max(0, showDelay - ahead);
    shift = followNews({ x: velocity.x * ahead, z: velocity.z * ahead }, dt);
    shown = { x: state.x + shift.x, z: state.z + shift.z };
    return { ...state, ...shown };
  }

  // The rival crashed with the player and has this `velocity` { x, z } now. What is heard of them is from before it for
  // a moment, so until then they move as the crash threw them.
  function knock(newVelocity) {
    knocked = newVelocity;
    knockedFor = LEAD.newsTime;
  }

  // The velocity { x, z } with which they move now.
  const getVelocity = () => knocked ?? velocity;

  return { apply, knock, getVelocity, getBehind: () => behind };
}
