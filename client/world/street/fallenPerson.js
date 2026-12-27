import { PEOPLE, PHYSICS } from '../../../shared/config.js';
import { angleDifference, clamp, smoothingFactor } from '../../../shared/math.js';

const { accident: ACCIDENT } = PEOPLE;
const FLAT = Math.PI / 2;
// Heights of the middle of the body, standing and lying.
export const STANDING_CENTRE = 0.92;
const LYING_CENTRE = 0.115;
// A body this far above where it would lie is still in the air.
const AIRBORNE = 0.16;
const AVERAGE_BODY = { height: 1, build: 1 };
// Slow enough that nobody is flat before they are down. A flat body in the air glides like paper.
const TOPPLE_PULL = 5;
const BOUNCE = 0.08;
// A body hardly swings back up once it is flat.
const LEAN_BOUNCE = 0.06;
// Fast enough to have turned over by the time they land. Rolling on the road looks weightless.
const ROLL_RATE = 10;
const LIMP_RATE = 9;

// Starts a fall for someone thrown at `velocity` ({ x, z }, metres a second). `yaw` is the way
// they were facing. `pose` from 0 to 1 decides how they end up; below 0.5 is on their back.
// `tumble` is how fast they go over at first, in radians a second, `liftShare` how much of their
// speed throws them up, and `limpRate` how quickly their body goes loose.
export function startFall({
  velocity,
  yaw,
  pose,
  tumble = 1.5,
  liftShare = ACCIDENT.liftShare,
  limpRate = LIMP_RATE
}) {
  const speed = Math.hypot(velocity.x, velocity.z);
  const direction = { x: velocity.x / speed, z: velocity.z / speed };
  const faceDownYaw = Math.atan2(-direction.x, -direction.z);
  return {
    time: 0,
    speed,
    direction,
    pose,
    yaw,
    finalYaw: pose < 0.5 ? faceDownYaw + Math.PI : faceDownYaw,
    height: STANDING_CENTRE,
    // Where the middle of the body would be if it touched the road.
    lowest: STANDING_CENTRE,
    rise: Math.min(ACCIDENT.maxLift, speed * liftShare),
    // 0 is upright and a quarter turn is flat on the road, head towards `direction`.
    lean: 0,
    leanSpeed: tumble + speed * 0.05,
    limpRate,
    stillFor: 0
  };
}

// How high the middle of a body is when it touches the road at this lean, for somebody with this
// height and build (1 is average).
export function getRestingHeight(lean, { height, build }) {
  return (
    STANDING_CENTRE * height * Math.cos(lean) + LYING_CENTRE * build * Math.sin(lean)
  );
}

// How far above the road somebody is thrown.
export function getAirHeight({ height, lean }) {
  return height - getRestingHeight(lean, AVERAGE_BODY);
}

function topple(fall, dt) {
  fall.leanSpeed += TOPPLE_PULL * Math.sin(fall.lean) * dt;
  fall.lean += fall.leanSpeed * dt;
  if (fall.lean < FLAT) return;
  fall.lean = FLAT;
  fall.leanSpeed = fall.leanSpeed > 1 ? -fall.leanSpeed * LEAN_BOUNCE : 0;
}

// Returns whether the body is touching the road.
function dropDown(fall, dt) {
  fall.rise += PHYSICS.gravity * dt;
  fall.height += fall.rise * dt;
  const lowest = getRestingHeight(fall.lean, AVERAGE_BODY);
  // The road carries a toppling body down with it, so it is already falling when it comes loose.
  const carried = (lowest - fall.lowest) / dt;
  fall.lowest = lowest;
  if (fall.height > lowest) return false;
  fall.height = lowest;
  const impact = carried - fall.rise;
  fall.rise = carried + (impact > 1.5 ? impact * BOUNCE : 0);
  return true;
}

// Moves the fall on by one frame. Returns how far the body travelled over the road.
export function updateFall(fall, dt) {
  fall.time += dt;
  topple(fall, dt);
  const isOnRoad = dropDown(fall, dt);
  if (isOnRoad) {
    // Feet alone hardly slow anybody down. The whole body does.
    const grip = ACCIDENT.friction * Math.sin(fall.lean) ** 2;
    fall.speed = Math.max(0, fall.speed - grip * dt);
  }
  fall.yaw += angleDifference(fall.yaw, fall.finalYaw) * smoothingFactor(ROLL_RATE, dt);
  if (fall.speed === 0 && fall.lean === FLAT) fall.stillFor += dt;
  return {
    x: fall.direction.x * fall.speed * dt,
    z: fall.direction.z * fall.speed * dt
  };
}

// Low enough for a rickshaw to go over, instead of still being thrown ahead of it.
export function isLying({ lean, height }) {
  return lean > 1.3 && height < LYING_CENTRE + AIRBORNE;
}

// 1 until they have lain still for `lyingTime` seconds, then fading to 0.
export function getVisibility({ stillFor }, lyingTime = ACCIDENT.lyingTime) {
  return clamp(1 - (stillFor - lyingTime) / ACCIDENT.fadeTime, 0, 1);
}

// How loose the body has gone, and how much the arms and legs are still thrown about.
export function getLooseness({ time, limpRate }) {
  return {
    limp: smoothingFactor(limpRate, time),
    flail: Math.sin(time * 9) * Math.exp(-time * 5)
  };
}
