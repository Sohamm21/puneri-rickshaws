import { SMOKE } from './config.js';
import { clamp } from './math.js';

const { victim: VICTIM } = SMOKE;

// The middle of the cloud that a bike at { x, z, yaw } leaves behind it.
export function getCloudPlace({ x, z, yaw }) {
  return { x: x + Math.sin(yaw) * SMOKE.back, z: z + Math.cos(yaw) * SMOKE.back };
}

// Whether a vehicle at { x, z, yaw, halfWidth, halfLength } is in a cloud around `cloud` { x, z }.
export function isInCloud(cloud, { x, z, yaw, halfWidth, halfLength }) {
  const across = cloud.x - x;
  const along = cloud.z - z;
  const right = across * Math.cos(yaw) - along * Math.sin(yaw);
  const back = across * Math.sin(yaw) + along * Math.cos(yaw);
  const away = Math.hypot(
    right - clamp(right, -halfWidth, halfWidth),
    back - clamp(back, -halfLength, halfLength)
  );
  return away < SMOKE.radius;
}

// The clouds on the street and the autos that drive into them. Times are in seconds on any one clock.
export function createSmokeClouds() {
  let clouds = [];
  // Until when each auto cannot be caught again, by the id of its driver.
  const safeUntil = new Map();

  // The bike of the player `by`, at { x, z, yaw }, leaves a cloud.
  function add(by, bike, now) {
    clouds.push({ by, ...getCloudPlace(bike), from: now + SMOKE.thickensIn });
  }

  // Returns who has just driven into a cloud, as { id, by }. `autos` are driving states with the `id` of
  // their driver.
  function update(autos, now) {
    clouds = clouds.filter(({ from }) => now < from + SMOKE.lasts);
    const caught = [];
    for (const auto of autos) {
      if (Math.abs(auto.speed) < VICTIM.leastSpeed) continue;
      if (now < (safeUntil.get(auto.id) ?? 0)) continue;
      const cloud = clouds.find((one) => now >= one.from && isInCloud(one, auto));
      if (!cloud) continue;
      safeUntil.set(auto.id, now + VICTIM.time + VICTIM.safeTime);
      caught.push({ id: auto.id, by: cloud.by });
    }
    return caught;
  }

  return { add, update };
}
