import { BIKE } from './config.js';
import { clamp, easeBetween, lerp } from './math.js';
import { createSpring } from './spring.js';

const HANDS_OFF = { throttle: 0, steer: 0 };

// How much a hit changes the velocity of a bike, as { x, z }. `closing` is how fast the two come
// together, `away` the direction out of the other one, and `otherMass` its weight, or Infinity for
// something that does not move.
export function getHitChange({ closing, away, otherMass }, mass = BIKE.mass) {
  const share = otherMass === Infinity ? 1 : otherMass / (otherMass + mass);
  return { x: away.x * closing * share, z: away.z * closing * share };
}

// Judges a hit that changes the velocity of a bike facing `yaw` by { x, z }. Returns `strength`,
// where 1 is just enough to knock it down, and `across`, the part to its right in metres a second.
export function judgeHit({ x, z }, yaw, { leastWobble, leastFall } = BIKE.fall) {
  const along = -x * Math.sin(yaw) - z * Math.cos(yaw);
  const across = x * Math.cos(yaw) - z * Math.sin(yaw);
  const strength = Math.hypot(along / leastFall.along, across / leastFall.across);
  const isFelt = Math.hypot(x, z) >= leastWobble;
  const light = isFelt ? 'wobble' : 'none';
  return { result: strength >= 1 ? 'fall' : light, strength, across };
}

// The lean to draw, in radians, above 0 to the right. `tilt` is that of the driving state, and
// `pose` comes from read() below. Lying down replaces the lean of the turn.
export function getDrawnLean(tilt, { lie, wobble }, { lieAngle } = BIKE.fall) {
  return lerp(tilt + wobble, Math.sign(lie) * lieAngle, Math.abs(lie));
}

// What hits do to a bike and its rider: a light one makes it wobble, and a hard one knocks it down.
// It then lies there without a driver, gets up, and cannot be knocked down again for a while. It
// draws nothing, so the server can use it too. `fall` is that of BIKE.
export function createBikeFall(fall = BIKE.fall) {
  // Seconds since the last fall, and to which side it went: 1 for right and -1 for left.
  let time;
  let side;
  let spring;
  let sinceWobble;
  let pose;
  let previousPose;

  // Upright and without protection, for a new game.
  function reset() {
    time = Infinity;
    side = 1;
    spring = createSpring(fall.wobble);
    sinceWobble = Infinity;
    pose = { lie: 0, wobble: 0, slide: 0, sinceFall: fall.downTime };
    previousPose = pose;
  }

  const isDown = () => time < fall.downTime;
  // When it stands again. Its rider needs the rest of the time to climb on.
  const upAt = fall.downTime - fall.upBefore;
  const isProtected = () => time < fall.downTime + fall.protectedTime;

  // Shakes it towards the side that it is pushed to. Scraping along a wall touches it in every step,
  // which should not shake it harder and harder.
  function startWobble(strength, across) {
    if (sinceWobble < fall.wobble.pause) return;
    sinceWobble = 0;
    spring.kick(Math.min(strength, 1) * fall.wobble.kick * (across < 0 ? -1 : 1));
  }

  // Lets it fall to one side: 1 for right and -1 for left. Also for a bike whose fall was judged elsewhere.
  function goOver(newSide) {
    time = 0;
    side = newSide;
    pose = { ...pose, sinceFall: 0 };
  }

  // Feels a hit that changes its velocity by `change` { x, z }, for example from getHitChange. `state`
  // is the driving state { yaw, tilt }. Returns 'none', 'wobble' or 'fall'. While it is down or
  // protected nothing happens.
  function hit(change, { yaw, tilt = 0 }) {
    if (isProtected()) return 'none';
    const { result, strength, across } = judgeHit(change, yaw, fall);
    if (result === 'wobble') startWobble(strength, across);
    if (result === 'fall') {
      // Hit straight from the front or back, it goes over to the side that it leans to.
      const isFromSide = Math.abs(across) >= fall.leastWobble;
      goOver(Math.sign(isFromSide ? across : tilt) || -1);
    }
    return result;
  }

  // How far over it lies, from 0 for upright to 1 for flat.
  function getLying() {
    if (!isDown()) return 0;
    // It falls faster and faster, but is lifted up gently.
    const over = clamp(time / fall.overTime, 0, 1) ** 2;
    const bouncing = clamp((time - fall.overTime) / fall.bounce.time, 0, 1);
    const bounce = fall.bounce.share * Math.sin(bouncing * Math.PI);
    return (over - bounce) * easeBetween(upAt, upAt - fall.upTime, time);
  }

  // Call once per physics step with the driving `speed`.
  function update(speed, dt) {
    time += dt;
    sinceWobble += dt;
    const lying = getLying();
    const wobble = spring.update(0, dt);
    previousPose = pose;
    pose = {
      lie: side * lying,
      wobble,
      sinceFall: Math.min(time, fall.downTime),
      slide: lying * clamp(Math.abs(speed) / BIKE.maxSpeed, 0, 1)
    };
  }

  // What the driver can do now. A bike that is down only slides to a stop.
  function getControls(input) {
    return isDown() ? { ...HANDS_OFF, brake: 1, isSliding: true } : input;
  }

  // How to draw it, `progress` of the way between two steps: how far it `lie`s over, from -1 for flat
  // on its left side to 1 for its right, the `wobble` in radians to the right, and how hard it
  // `slide`s over the road, from 0 to 1. `sinceFall` is the seconds since it was knocked down, up to
  // the time that it is down.
  function read(progress) {
    const blend = (key) => lerp(previousPose[key], pose[key], progress);
    return {
      lie: blend('lie'),
      wobble: blend('wobble'),
      slide: blend('slide'),
      // Never blended with the time before the fall.
      sinceFall: Math.min(pose.sinceFall, blend('sinceFall'))
    };
  }

  reset();
  return {
    hit,
    goOver,
    update,
    getControls,
    isDown,
    isProtected,
    getSide: () => side,
    read,
    reset
  };
}
