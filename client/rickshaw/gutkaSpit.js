import { GUTKA, PHYSICS, SPIT } from '../../shared/config.js';
import { isInside } from '../../shared/street/footprint.js';
import { clamp, lerp } from '../../shared/math.js';

// Starts and ends gently, as a body does.
const ease = (share) => share * share * (3 - 2 * share);

// Where the mouth of a driver is who leans out of an auto with this driving state.
export function getMouthPlace({ x, y, z, yaw }) {
  const { right, up, front } = GUTKA.mouth;
  return {
    x: x + Math.cos(yaw) * right - Math.sin(yaw) * front,
    y: y + up,
    z: z - Math.sin(yaw) * right - Math.cos(yaw) * front
  };
}

// The driver leaning out of the right side to spit gutka: a stream of drops that flies in an
// arc, and the stains it leaves on the road. `onSpit` is called as it leaves his mouth, and
// `onHit` with the first target that each spit lands on. `getTargets` returns the people and
// vehicles near a place, as in spitTargets.js. It only does the sums: spitView.js draws the
// `drops` and `stains`, and driver.js the leaning.
export function createGutkaSpit(
  surfaceHeightAt,
  { onSpit, onHit, getTargets, random = Math.random }
) {
  const drops = [];
  const stains = [];
  // Seconds since he began to lean out, or null while he sits up.
  let time = null;
  let hasHit = false;
  // The streams of other players, as { getState, time }.
  let foreign = [];

  const vary = (amount) => (random() * 2 - 1) * amount;

  // A drop that left the mouth `age` seconds ago, when `share` of the stream was out.
  function addDrop({ yaw, speed }, mouth, share, age, isOwn = true) {
    if (drops.length >= SPIT.maxDrops) return;
    const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    const forward = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    // The stream breaks up more as it loses force.
    const spread = SPIT.spread * (0.4 + share);
    const outwards = lerp(SPIT.startSpeed, SPIT.endSpeed, share) + vary(spread);
    const onwards = SPIT.forwardSpeed + vary(spread);
    const drop = {
      isOwn,
      x: mouth.x,
      y: mouth.y,
      z: mouth.z,
      velocityX: right.x * outwards + forward.x * onwards,
      velocityY: SPIT.upSpeed + vary(spread),
      velocityZ: right.z * outwards + forward.z * onwards,
      // It also keeps the speed of the rickshaw.
      carriedX: forward.x * speed,
      carriedZ: forward.z * speed,
      size: lerp(SPIT.thinnest, SPIT.thickest, random() ** 2)
    };
    // The mouth has carried on with the rickshaw since, so only its own flight counts.
    drop.x += drop.velocityX * age;
    drop.y += drop.velocityY * age;
    drop.z += drop.velocityZ * age;
    drops.push(drop);
  }

  // Splashes out further in the direction the drop was going.
  function addStain({ x, z, size, ...drop }, height) {
    const velocityX = drop.velocityX + drop.carriedX;
    const velocityZ = drop.velocityZ + drop.carriedZ;
    if (stains.length >= SPIT.maxStains) stains.shift();
    const width = size * SPIT.splash * (0.8 + random() * 0.5);
    const stretch = 1 + Math.min(1.5, Math.hypot(velocityX, velocityZ) * 0.12);
    stains.push({
      x,
      y: height,
      z,
      yaw: Math.atan2(-velocityX, -velocityZ),
      width,
      length: width * stretch,
      age: 0,
      // Shrinks from 1 to 0 as the stain dries up at the end of its life.
      share: 1
    });
  }

  // Begins to lean out, unless he is still busy with the last one.
  function start() {
    time ??= 0;
  }

  // Lets the drops out that belong between two moments of a stream.
  function pour(state, mouth, before, after, isOwn) {
    const getCount = (moment) =>
      Math.round(clamp(moment / SPIT.streamTime, 0, 1) * SPIT.drops);
    // Spread evenly over the frame, or the stream would come out in clumps.
    for (let i = getCount(before); i < getCount(after); i++) {
      const share = i / SPIT.drops;
      addDrop(state, mouth, share, after - share * SPIT.streamTime, isOwn);
    }
  }

  // Another player spits. `getState` returns how their auto is drawn now, or null once it is gone. The page of
  // whoever spits decides what it hits, so these drops only look like it.
  function addForeign(getState) {
    foreign.push({ getState, time: 0 });
  }

  function updateForeign(dt) {
    for (const stream of foreign) {
      const state = stream.getState();
      const before = stream.time;
      stream.time += dt;
      if (state) pour(state, getMouthPlace(state), before, stream.time, false);
    }
    foreign = foreign.filter(({ time }) => time < SPIT.streamTime);
  }

  // Moves the leaning along, and lets the stream out while his head is outside.
  function updateDriver(state, mouth, dt) {
    if (time === null) return;
    const before = time - SPIT.leanOutTime;
    time += dt;
    const after = time - SPIT.leanOutTime;
    if (before < 0 && after >= 0) {
      hasHit = false;
      onSpit();
    }
    pour(state, mouth, before, after, true);
    if (time >= SPIT.leanOutTime + SPIT.holdTime + SPIT.sitUpTime) time = null;
  }

  // How far he leans out, from 0 to 1.
  function getLean() {
    if (time === null) return 0;
    const leaning = time / SPIT.leanOutTime;
    const sitting = (time - SPIT.leanOutTime - SPIT.holdTime) / SPIT.sitUpTime;
    return ease(clamp(leaning, 0, 1)) * (1 - ease(clamp(sitting, 0, 1)));
  }

  // `state` is how the rickshaw is drawn, as { yaw, speed }, and `mouth` where his mouth is.
  function update(state, mouth, dt) {
    updateDriver(state, mouth, dt);
    updateForeign(dt);
    const targets = drops.some(({ isOwn }) => isOwn) ? getTargets(mouth) : [];
    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i];
      drop.velocityY += PHYSICS.gravity * dt;
      drop.x += (drop.velocityX + drop.carriedX) * dt;
      drop.y += drop.velocityY * dt;
      drop.z += (drop.velocityZ + drop.carriedZ) * dt;
      const hit =
        drop.isOwn &&
        targets.find((target) => drop.y < target.height && isInside(drop, target));
      if (hit) {
        drops.splice(i, 1);
        if (!hasHit) onHit(hit);
        hasHit = true;
        continue;
      }
      const ground = surfaceHeightAt(drop.x, drop.z);
      if (drop.y > ground) continue;
      drops.splice(i, 1);
      addStain(drop, ground);
    }
    for (const stain of stains) {
      stain.age += dt;
      stain.share = clamp((SPIT.stainLife - stain.age) / SPIT.dryingTime, 0, 1);
    }
    // The oldest are always first.
    while (stains.length > 0 && stains[0].share === 0) stains.shift();
  }

  // Whether he can begin with another one.
  const isBusy = () => time !== null;

  return { drops, stains, start, isBusy, addForeign, getLean, update };
}
