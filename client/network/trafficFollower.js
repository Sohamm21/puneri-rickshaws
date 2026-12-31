import { ACCIDENT, TRAFFIC_SHARING } from '../../shared/config.js';
import { clamp, lerp, smoothingFactor } from '../../shared/math.js';
import { skid } from '../../shared/traffic/crashedVehicle.js';
import { readTraffic } from '../../shared/traffic/snapshot.js';
import { getGround } from '../../shared/traffic/roadView.js';
import { rememberPlace } from '../../shared/traffic/traffic.js';
import { roll } from '../../shared/traffic/wayAround.js';
import { createClockGuess } from './clockGuess.js';
import { createHolds } from './holds.js';

const { follow: FOLLOW } = TRAFFIC_SHARING;
const NO_JOLT = { along: 0, across: 0 };
const ANYWHERE = { canMoveTo: () => true, isClearBehind: () => true };

// Where a vehicle from a snapshot is `age` seconds later.
function predict({ distance, offset, rolling, heading, turnRate }, direction, age) {
  const halfway = heading + (turnRate * age) / 2;
  return {
    along: distance * direction + rolling * Math.cos(halfway) * age,
    offset: offset + rolling * Math.sin(halfway) * age,
    heading: heading + turnRate * age
  };
}

// The metres that a vehicle goes along the road in one step in which it should go `step` and is
// `missing` metres short of its place after that.
function getProgress(step, missing, dt) {
  const share = smoothingFactor(FOLLOW.rate, dt);
  const fastest = FOLLOW.fastestCorrection * dt;
  const progress = step + clamp(missing * share, -fastest, fastest);
  if (progress >= 0 || step < 0) return progress;
  // Too far ahead: it waits there, and only goes back if it is much too far.
  return missing > -FOLLOW.leftAhead ? 0 : Math.max(progress, -FOLLOW.backingSpeed * dt);
}

// Moves the `vehicles` of this page like those of the server, from the snapshots that it sends. They
// are shown where they are on the server now and not when the snapshot left, because the player's
// own rickshaw drives between them now. All times are in seconds.
export function createTrafficFollower(vehicles) {
  const clock = createClockGuess();
  // Vehicles that crashed on this page, until a snapshot can know about it.
  const holds = createHolds();
  let latest = null;
  let lineDelay = 0;
  // What the clock of the server says now.
  let time = null;

  // Starts with an empty road, until the first snapshot arrives.
  function reset() {
    clock.reset();
    holds.clear();
    latest = null;
    time = null;
    for (const vehicle of vehicles) {
      Object.assign(vehicle, { isAway: true, isDown: false, crash: null, horn: null });
    }
  }

  // Takes a snapshot that arrived at `now` and was `delay` on its way.
  function receive(bytes, now, delay) {
    const snapshot = readTraffic(bytes, vehicles);
    if (!snapshot) return;
    if (latest && snapshot.time - latest.time > FOLLOW.longSilence) clock.reset();
    clock.add(snapshot.time, now);
    lineDelay = delay;
    latest = snapshot;
    holds.release(now);
  }

  // Moves the guess of the server's clock on, without the jumps of single messages.
  function advanceClock(dt, now) {
    const measured = clock.read(now) + lineDelay;
    if (time === null || Math.abs(measured - time) > FOLLOW.longSilence) time = measured;
    else time = lerp(time + dt, measured, FOLLOW.clockShare);
  }

  // Brakes and skids like the server will let it, once that knows.
  function skidOn(vehicle, dt) {
    if (vehicle.isAway || !vehicle.crash) return;
    vehicle.speed = Math.max(0, vehicle.speed - ACCIDENT.vehicle.braking * dt);
    skid(vehicle, dt, ANYWHERE);
    roll(vehicle, vehicle.speed * dt);
    vehicle.travelled += vehicle.speed * dt;
  }

  // Puts a vehicle in its place at once, without sliding there.
  function placeAt(vehicle, { along, offset, heading }, { rolling, turnRate }) {
    const distance = along * vehicle.direction;
    Object.assign(vehicle, { distance, offset, heading, turnRate, rolling });
  }

  // Lets a vehicle drive one step towards its place, so gently that nobody sees the correction.
  function driveTowards(vehicle, place, { rolling, turnRate, isCrashed }, dt) {
    const share = smoothingFactor(vehicle.size.followTurnRate ?? FOLLOW.turnRate, dt);
    vehicle.rolling +=
      (rolling - vehicle.rolling) * smoothingFactor(FOLLOW.speedRate, dt);
    if (Math.abs(vehicle.rolling) < FOLLOW.standing) vehicle.rolling = 0;
    const step = vehicle.rolling * Math.cos(vehicle.heading) * dt;
    const missing = place.along - vehicle.distance * vehicle.direction - step;
    const progress = getProgress(step, missing, dt);
    // Wheels do not slip sideways, except after an accident.
    const fastestAcross = isCrashed
      ? FOLLOW.fastestCorrection
      : FOLLOW.acrossShare * Math.abs(vehicle.rolling) + FOLLOW.standing;
    const across = vehicle.rolling * Math.sin(vehicle.heading) * dt;
    const missingAcross = place.offset - vehicle.offset - across;
    vehicle.distance += progress * vehicle.direction;
    vehicle.offset +=
      across +
      clamp(
        missingAcross * smoothingFactor(FOLLOW.rate, dt),
        -fastestAcross * dt,
        fastestAcross * dt
      );
    vehicle.heading += (place.heading - vehicle.heading) * share;
    vehicle.turnRate += (turnRate - vehicle.turnRate) * share;
    vehicle.travelled += Math.max(0, progress);
  }

  // Shows a vehicle as in the snapshot, `age` seconds after it. `isLost` when nothing newer came for
  // so long that everybody stands still.
  function followOne(vehicle, snapshot, { age, isLost }, dt) {
    const wasAway = vehicle.isAway;
    vehicle.isAway = snapshot.isAway;
    vehicle.isDown = false;
    if (snapshot.isAway) return;
    const { direction } = vehicle;
    const place = predict(snapshot, direction, age);
    // On a round trip it may have started the next round.
    const { isLoop, length } = vehicle.path;
    if (isLoop) {
      const along = vehicle.distance * direction;
      place.along += length * Math.round((along - place.along) / length);
    }
    const now = isLost ? { ...snapshot, rolling: 0, turnRate: 0 } : snapshot;
    const missing = Math.abs(place.along - vehicle.distance * direction);
    if (wasAway || missing > FOLLOW.jump) {
      placeAt(vehicle, place, now);
      rememberPlace(vehicle);
    } else driveTowards(vehicle, place, now, dt);
    vehicle.place = getGround(vehicle);
    vehicle.speed = Math.max(0, vehicle.rolling);
    vehicle.velocity = vehicle.speed * direction;
    // An accident counts this speed, and not how fast a correction moves it.
    vehicle.impactSpeed = vehicle.speed;
    vehicle.turnSignal = 0;
    vehicle.horn = snapshot.signal === 0 ? null : { signal: snapshot.signal };
    vehicle.crash = snapshot.isCrashed
      ? (vehicle.crash ?? { age: 0, jolt: NO_JOLT })
      : null;
    if (vehicle.crash) vehicle.crash.age += dt;
  }

  // How many seconds ago the last snapshot was true, and whether it is too old to be of any use.
  function getTiming() {
    const silence = latest && time !== null ? time - latest.time : 0;
    return {
      age: clamp(silence, -FOLLOW.rollOnTime, FOLLOW.rollOnTime),
      isLost: silence > FOLLOW.rollOnTime
    };
  }

  // Moves everybody on by one step.
  function update(dt, now) {
    if (!latest) return;
    advanceClock(dt, now);
    const timing = getTiming();
    vehicles.forEach((vehicle, i) => {
      rememberPlace(vehicle);
      if (holds.has(vehicle)) skidOn(vehicle, dt);
      else followOne(vehicle, latest.vehicles[i], timing, dt);
    });
  }

  return {
    reset,
    receive,
    hold: holds.add,
    isHeld: holds.has,
    confirm: holds.confirm,
    getTiming,
    update,
    // Seconds into the match, for the signals.
    getTime: () => Math.max(0, time ?? 0)
  };
}
