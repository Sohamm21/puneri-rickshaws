import { SMOKE } from '../../shared/config.js';
import { clamp, easeBetween, lerp } from '../../shared/math.js';
import { getCloudPlace } from '../../shared/smokeClouds.js';

const { puffs: PUFFS, wisps: WISPS } = SMOKE;

// The black smoke of the bikes: the clouds that stay on the road, and the last of it that comes out of an auto that
// drove into one. It only does the sums, and smokeView.js draws the `puffs`.
export function createBlackSmoke(random = Math.random) {
  const puffs = [];
  let owed = 0;
  const between = ([least, most]) => lerp(least, most, random());

  // A puff that goes from `start` to `end` { x, y, z }, soon standing nearly still, and then thins out.
  function addPuff(start, end, { life, size, opacity }) {
    // The newest smoke is the one that matters.
    if (puffs.length >= PUFFS.most) puffs.shift();
    puffs.push({
      ...start,
      start,
      end,
      age: 0,
      life: between(life),
      sizes: [size[0], between([size[1], size[2]])],
      thickness: between(opacity),
      turn: random() * Math.PI * 2,
      spin: (random() - 0.5) * PUFFS.spin,
      shade: between(PUFFS.shade),
      size: 0,
      opacity: 0
    });
  }

  // The cloud of a bang, out of a silencer that ends at `pipeEnd` { x, y, z }, behind a bike with this driving
  // `state`. It ends up where the server believes it to be.
  function addCloud(state, pipeEnd) {
    const middle = getCloudPlace(state);
    const ground = state.y ?? 0;
    for (let i = 0; i < PUFFS.perCloud; i++) {
      const angle = random() * Math.PI * 2;
      const away = Math.sqrt(random()) * SMOKE.radius * PUFFS.filled;
      const end = {
        x: middle.x + Math.cos(angle) * away,
        y: ground + between(PUFFS.height),
        z: middle.z + Math.sin(angle) * away
      };
      addPuff({ ...pipeEnd }, end, PUFFS);
    }
  }

  // Wisps out of the cabin of an auto with this driving `state`. Call every frame while it smokes.
  function addWisps(state, dt) {
    owed += WISPS.perSecond * dt;
    for (; owed >= 1; owed--) {
      const across = (random() - 0.5) * WISPS.spread;
      const start = {
        x: state.x + Math.cos(state.yaw) * across + Math.sin(state.yaw) * WISPS.back,
        y: (state.y ?? 0) + WISPS.height,
        z: state.z - Math.sin(state.yaw) * across + Math.cos(state.yaw) * WISPS.back
      };
      // The wind of driving leaves them behind.
      const end = { ...start, y: start.y + WISPS.rise };
      addPuff(start, end, WISPS);
    }
  }

  function agePuff(puff, dt) {
    puff.age += dt;
    const { age, start, end, sizes } = puff;
    const grown = Math.min(1, age / puff.life);
    const blown = 1 - Math.exp(-age * PUFFS.blowRate);
    puff.size = lerp(sizes[0], sizes[1], blown) * (1 + PUFFS.growth * grown);
    puff.x = lerp(start.x, end.x, blown);
    // Resting on the road and not halfway in it.
    puff.y = Math.max(
      lerp(start.y, end.y, blown) + PUFFS.rise * age,
      start.y - PUFFS.pipeHeight + puff.size * PUFFS.aboveRoad * blown
    );
    puff.z = lerp(start.z, end.z, blown);
    puff.turn += puff.spin * dt;
    const arrived = clamp(age / PUFFS.arrival, 0, 1);
    puff.opacity =
      puff.thickness * arrived * (1 - easeBetween(PUFFS.thinsFrom, 1, grown));
  }

  function update(dt) {
    for (const puff of puffs) agePuff(puff, dt);
    for (let i = puffs.length - 1; i >= 0; i--) {
      if (puffs[i].age >= puffs[i].life) puffs.splice(i, 1);
    }
  }

  return { puffs, addCloud, addWisps, update };
}
