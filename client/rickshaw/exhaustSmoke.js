import { EXHAUST, RICKSHAW } from '../../shared/config.js';
import { clamp, lerp, smoothingFactor } from '../../shared/math.js';

// How hard the engine is pulling, from 0 to 1. Braking and coasting count as nothing.
function getEffort(speed, previousSpeed, dt) {
  const gained = (Math.abs(speed) - Math.abs(previousSpeed)) / dt;
  return clamp(gained / RICKSHAW.acceleration, 0, 1);
}

// Where the end of the exhaust pipe is for a rickshaw at { x, y, z, yaw }.
function getPipeEnd({ x, y, z, yaw }) {
  const { across, height, back } = EXHAUST.pipe;
  return {
    x: x + Math.cos(yaw) * across + Math.sin(yaw) * back,
    y: y + height,
    z: z - Math.sin(yaw) * across + Math.cos(yaw) * back
  };
}

// Puffs of smoke behind one rickshaw, thicker the harder the engine works. It only does the sums:
// smokeView.js draws the `puffs`.
export function createExhaustSmoke(random = Math.random) {
  const puffs = [];
  let previousSpeed = null;
  let effort = 0;
  let owed = 0;

  // Blown out backwards, though a moving rickshaw drags it along a little.
  function addPuff(state) {
    if (puffs.length >= EXHAUST.maxPuffs) return;
    const push = Math.abs(state.speed) * EXHAUST.dragAlong - EXHAUST.blowSpeed;
    const spread = () => (random() - 0.5) * EXHAUST.spread;
    puffs.push({
      ...getPipeEnd(state),
      velocityX: -Math.sin(state.yaw) * push + spread(),
      velocityY: EXHAUST.riseSpeed * (0.6 + random() * 0.8),
      velocityZ: -Math.cos(state.yaw) * push + spread(),
      age: 0,
      life: EXHAUST.life * (0.7 + random() * 0.6),
      thickness: effort * (0.7 + random() * 0.3),
      turn: random() * Math.PI * 2,
      size: 0,
      opacity: 0,
      shade: 1
    });
  }

  function agePuff(puff, dt) {
    puff.age += dt;
    const grown = Math.min(1, puff.age / puff.life);
    // Air stops the sideways movement, but warm smoke keeps rising.
    const slowed = 1 - smoothingFactor(EXHAUST.airDrag, dt);
    puff.velocityX *= slowed;
    puff.velocityZ *= slowed;
    puff.x += puff.velocityX * dt;
    puff.y += puff.velocityY * dt;
    puff.z += puff.velocityZ * dt;
    puff.size = lerp(EXHAUST.startSize, EXHAUST.endSize, Math.sqrt(grown));
    // Thickens just after leaving the pipe, then thins out.
    const arrival = Math.min(1, grown * 8);
    puff.opacity = EXHAUST.opacity * puff.thickness * arrival * (1 - grown) ** 1.4;
  }

  // `state` is where the rickshaw is drawn, as { x, y, z, yaw, speed }. `cranking` is how hard
  // the engine coughs while it is being started, where 1 is like accelerating flat out.
  function update(state, dt, cranking = 0) {
    if (dt === 0) return;
    const pull = Math.max(
      cranking,
      getEffort(state.speed, previousSpeed ?? state.speed, dt)
    );
    previousSpeed = state.speed;
    // Evens out frames that fall between two physics steps.
    effort = lerp(effort, pull, smoothingFactor(EXHAUST.response, dt));

    for (const puff of puffs) agePuff(puff, dt);
    for (let i = puffs.length - 1; i >= 0; i--) {
      if (puffs[i].age >= puffs[i].life) puffs.splice(i, 1);
    }
    if (effort < EXHAUST.leastEffort) {
      owed = 0;
      return;
    }
    owed += EXHAUST.puffsPerSecond * effort * dt;
    for (; owed >= 1; owed--) {
      addPuff(state);
    }
  }

  return { puffs, update };
}
