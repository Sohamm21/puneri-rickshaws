import { PASSENGERS } from '../../../shared/config.js';

const { reach, talkingReach, repeat, betweenTwo, halfVolumeDistance } = PASSENGERS.calls;

// How { x, z } is heard by the driver at { x, z, yaw }: `share` is how loud, from 0 to 1, and `pan` from which
// side, from -1 for left to 1 for right.
function hear({ x, z }, driver) {
  const east = x - driver.x;
  const south = z - driver.z;
  const distance = Math.hypot(east, south);
  const right = east * Math.cos(driver.yaw) - south * Math.sin(driver.yaw);
  return {
    distance,
    share: 1 / (1 + distance / halfVolumeDistance),
    pan: distance > 0 ? right / distance : 0
  };
}

// Lets passengers at the kerb call out to a free auto that comes near, one after the other. `onCall` gets the
// { id, isWoman, share, pan } of whoever calls.
export function createPassengerCalls(onCall) {
  // When each of them may call again.
  const nextCalls = new Map();
  let time = 0;
  let quietUntil = 0;

  // Call once per frame with everybody { id, isWoman, x, z } who waits for this driver.
  function update(waiting, driver, dt) {
    time += dt;
    if (time < quietUntil) return;
    let caller = null;
    for (const person of waiting) {
      if ((nextCalls.get(person.id) ?? 0) > time) continue;
      const heard = hear(person, driver);
      // Whoever is near enough to talk does not shout.
      if (heard.distance > reach || heard.distance < talkingReach) continue;
      if (!caller || heard.distance < caller.distance) caller = { ...person, ...heard };
    }
    if (!caller) return;
    nextCalls.set(caller.id, time + repeat);
    quietUntil = time + betweenTwo;
    const { id, isWoman, share, pan } = caller;
    onCall({ id, isWoman, share, pan });
  }

  // Forgets who has called, for a new match.
  function reset() {
    nextCalls.clear();
    quietUntil = 0;
    time = 0;
  }

  return { update, reset };
}
