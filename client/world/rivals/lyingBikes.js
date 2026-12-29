import { LYING_BIKE, PLAYER_CRASH } from '../../../shared/config.js';
import {
  getLyingFootprint,
  getShove,
  judgeDriveOver,
  packShove,
  readShove
} from '../../../shared/lyingBike.js';
import { getPushOut } from '../../../shared/street/footprint.js';
import { getTouchPoint } from '../../../shared/traffic/impact.js';

// How somebody is held behind a lying bike, and how that slides out from under them before it gets up.
const STOP = { maxKnock: 0, slideOutSpeed: PLAYER_CRASH.slideOutSpeed };
const CLEAR = { maxKnock: 0, slideOutSpeed: LYING_BIKE.clearSpeed };

const dot = (first, second) => first.x * second.x + first.z * second.z;

// What happens between the player and the bikes of others that lie on the road, and to the player's own while it lies
// there. A fast vehicle climbs over one, which suspension.js works out from `getClimbed`, and a slow one is stopped. Both
// shove it on: `onShove(id, numbers)` tells its player, whose page moves it. `getBodies` and `knock` are those of
// rivals/index.js, `getVehicle` says what the player drives, and `getFall` gives their { isDown, timeLeft } if they lie
// there themselves.
export function createLyingBikes({
  driving,
  getBodies,
  knock,
  getVehicle,
  getFall,
  onShove
}) {
  let time = 0;
  // When the player last shoved each bike, and those that they are driving over as { footprint, isThrowing, isFlat },
  // by the id of their player.
  const shovedAt = new Map();
  const climbed = new Map();

  function shove({ id, velocity }, footprint) {
    if (time - (shovedAt.get(id) ?? -Infinity) < LYING_BIKE.shove.pause) return;
    shovedAt.set(id, time);
    const point = getTouchPoint(driving.getState(), footprint);
    const shoved = getShove(driving.getVelocity(), getVehicle(), point, footprint);
    onShove(id, packShove(shoved));
    // Their own news of it takes a moment.
    const { x, z } = shoved.push;
    knock(id, { x: velocity.x + x, z: velocity.z + z });
  }

  // Lets the player meet one bike that lies there.
  function meet(bike, dt) {
    const footprint = getLyingFootprint(bike.state, bike.fallSide);
    const away = getPushOut(driving.getState(), footprint);
    if (!away) {
      climbed.delete(bike.id);
      return;
    }
    if (climbed.has(bike.id)) {
      Object.assign(climbed.get(bike.id), { footprint, isFlat: bike.isFlat });
      return;
    }
    const bikeSpeed = dot(bike.velocity, away);
    const closing = bikeSpeed - dot(driving.getVelocity(), away);
    if (closing > 0) shove(bike, footprint);
    const verdict = judgeDriveOver(closing, getVehicle());
    if (verdict === 'stop') driving.leanAway(away, bikeSpeed, dt, STOP);
    else {
      const isThrowing = verdict === 'fall';
      climbed.set(bike.id, { footprint, isThrowing, isFlat: bike.isFlat });
    }
  }

  // The player's own bike does not get up inside another vehicle.
  function clearRoom(bodies, dt) {
    for (const { state } of bodies) {
      const away = getPushOut(driving.getState(), state);
      if (away) driving.leanAway(away, -Infinity, dt, CLEAR);
    }
  }

  // Call once per physics step, after world.step().
  function update(dt) {
    time += dt;
    const bodies = getBodies();
    const { isDown, timeLeft } = getFall();
    if (isDown) {
      climbed.clear();
      if (timeLeft < LYING_BIKE.clearTime) clearRoom(bodies, dt);
      return;
    }
    const lying = bodies.filter(({ isLying }) => isLying);
    for (const id of climbed.keys())
      if (!lying.some((bike) => bike.id === id)) climbed.delete(id);
    for (const bike of lying) meet(bike, dt);
  }

  // Takes the numbers of a shove that another player gave the player's own bike. Returns whether it was felt.
  function receive({ numbers }) {
    const shoved = readShove(numbers);
    if (!shoved || !getFall().isDown) return false;
    driving.takeHit(shoved);
    return true;
  }

  return {
    update,
    receive,
    // Those that the player is driving over, for suspension.js. `isThrowing` is true if that throws their bike over.
    getClimbed: () =>
      [...climbed.values()]
        .filter(({ isFlat }) => isFlat)
        .map(({ footprint, isThrowing }) => ({ ...footprint, isThrowing, isBike: true }))
  };
}
