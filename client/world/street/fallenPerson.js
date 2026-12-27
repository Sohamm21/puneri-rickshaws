import { PEOPLE, PHYSICS } from '../../../shared/config.js';
import { angleDifference, clamp, smoothingFactor } from '../../../shared/math.js';

const { accident: ACCIDENT } = PEOPLE;
const FLAT = Math.PI / 2;
// Heights of the middle of the body, standing and lying.
export const STANDING_CENTRE = 0.92;
const LYING_CENTRE = 0.16;
const TOPPLE_PULL = 7;
const BOUNCE = 0.22;
const ROLL_RATE = 5;
const LIMP_RATE = 9;

// Starts a fall for someone thrown at `velocity` ({ x, z }, metres a second). `yaw` is the way
// they were facing. `pose` from 0 to 1 decides how they end up; below 0.5 is on their back.
export function startFall({ velocity, yaw, pose }) {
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
    rise: Math.min(ACCIDENT.maxLift, speed * ACCIDENT.liftShare),
    // 0 is upright and a quarter turn is flat on the road, head towards `direction`.
    lean: 0,
    leanSpeed: 1.5 + speed * 0.25,
    stillFor: 0
  };
}

function topple(fall, dt) {
  fall.leanSpeed += TOPPLE_PULL * Math.sin(fall.lean) * dt;
  fall.lean += fall.leanSpeed * dt;
  if (fall.lean < FLAT) return;
  fall.lean = FLAT;
  fall.leanSpeed = fall.leanSpeed > 1 ? -fall.leanSpeed * BOUNCE : 0;
}

// Returns whether the body is touching the road.
function dropDown(fall, dt) {
  fall.rise += PHYSICS.gravity * dt;
  fall.height += fall.rise * dt;
  const lowest =
    STANDING_CENTRE * Math.cos(fall.lean) + LYING_CENTRE * Math.sin(fall.lean);
  if (fall.height > lowest) return false;
  fall.height = lowest;
  fall.rise = fall.rise < -1.5 ? -fall.rise * BOUNCE : 0;
  return true;
}

// Moves the fall on by one frame. Returns how far the body travelled over the road.
export function updateFall(fall, dt) {
  fall.time += dt;
  topple(fall, dt);
  const isOnRoad = dropDown(fall, dt);
  if (isOnRoad) fall.speed = Math.max(0, fall.speed - ACCIDENT.friction * dt);
  fall.yaw += angleDifference(fall.yaw, fall.finalYaw) * smoothingFactor(ROLL_RATE, dt);
  if (fall.speed === 0 && fall.lean === FLAT) fall.stillFor += dt;
  return {
    x: fall.direction.x * fall.speed * dt,
    z: fall.direction.z * fall.speed * dt
  };
}

// Low enough for a rickshaw to go over, instead of still being thrown ahead of it.
export function isLying({ lean, height }) {
  return lean > 1.3 && height < LYING_CENTRE * 2;
}

// 1 until they have lain still for a while, then fading to 0.
export function getVisibility({ stillFor }) {
  return clamp(1 - (stillFor - ACCIDENT.lyingTime) / ACCIDENT.fadeTime, 0, 1);
}

// How loose the body has gone, and how much the arms and legs are still thrown about.
export function getLooseness({ time }) {
  return {
    limp: smoothingFactor(LIMP_RATE, time),
    flail: Math.sin(time * 15) * Math.exp(-time * 2.6)
  };
}
