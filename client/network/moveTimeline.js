import { RIVALS } from '../../shared/config.js';
import { clamp } from '../../shared/math.js';
import { interpolateState } from '../rickshaw/interpolateState.js';
import { createClockGuess } from './clockGuess.js';

const MOST_KEPT = 40;

// The state a moment after the last one that is known: rolling straight on, but not for long.
function rollOn(last, time) {
  // Nothing new for a while means that the player is gone, so the wheels stop as well.
  if (time > RIVALS.rollOnTime) return { ...rollOn(last, RIVALS.rollOnTime), speed: 0 };
  const metres = last.speed * time;
  return {
    ...last,
    x: last.x - Math.sin(last.yaw) * metres,
    z: last.z - Math.cos(last.yaw) * metres
  };
}

// Whether somebody was put somewhere else between two states instead of driving there.
function isJump(from, to) {
  return Math.hypot(to.x - from.x, to.z - from.z) > RIVALS.longestSlide;
}

// Turns the positions of one rival, which arrive unevenly, into smooth driving. Positions are placed
// by the clock of the rival, so it does not matter when exactly each one arrives. All times are
// in seconds.
export function createMoveTimeline() {
  let states = [];
  const clock = createClockGuess();

  // Adds a state from `unpackMove` that arrived at `now`.
  function add(state, now) {
    const last = states.at(-1);
    if (last?.time === state.time) {
      // The server only stops somebody who dropped out.
      last.speed = state.speed;
      return;
    }
    const silence = last ? state.time - last.time : Infinity;
    // A page that was reloaded starts its clock again.
    if (silence < 0 || silence > RIVALS.longSilence) {
      states = [state];
      clock.reset();
      clock.add(state.time, now);
      return;
    }
    clock.add(state.time, now);
    states.push(state);
    if (states.length > MOST_KEPT) states.shift();
  }

  // Where the rival is shown at `now`, or null before the first position.
  function read(now) {
    if (states.length === 0) return null;
    const time = clock.read(now) - RIVALS.showDelay;
    const next = states.findIndex((state) => state.time > time);
    if (next === 0) return states[0];
    if (next < 0) return rollOn(states.at(-1), time - states.at(-1).time);
    const [from, to] = [states[next - 1], states[next]];
    if (isJump(from, to)) return to;
    const share = clamp((time - from.time) / (to.time - from.time), 0, 1);
    return interpolateState(from, to, share);
  }

  return { add, read };
}
