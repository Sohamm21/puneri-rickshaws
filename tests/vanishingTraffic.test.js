import { describe, expect, it } from 'vitest';
import { PHYSICS, TRIPS } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const { road, trips, speedBreakers, lanes } = loadMap();
const SPEED = 9;
const SECONDS = 90;
// More than anybody drives in one step.
const JUMP = 5;

// How close to the player any vehicle disappears or jumps away. `getPlayer` gives the driving state of the
// player after some seconds.
function findNearestVanishing(getPlayer) {
  const traffic = createTraffic(road, { trips, speedBreakers });
  let nearest = Infinity;
  for (let step = 0; step < SECONDS / PHYSICS.timestep; step++) {
    const player = getPlayer(step * PHYSICS.timestep);
    const before = traffic.vehicles.map(({ isAway, place }) => ({ isAway, ...place }));
    traffic.update(PHYSICS.timestep, { rickshaws: [player] });
    traffic.vehicles.forEach(({ isAway, place }, i) => {
      const { x, z, isAway: wasAway } = before[i];
      const hasGone = isAway || Math.hypot(place.x - x, place.z - z) > JUMP;
      if (wasAway || !hasGone) return;
      nearest = Math.min(nearest, Math.hypot(player.x - x, player.z - z));
    });
  }
  return nearest;
}

describe('vehicles near a player', () => {
  it('stay on the road when somebody drives towards them the wrong way', () => {
    const nearest = findNearestVanishing((time) => {
      const place = road.at(720 - ((time * SPEED) % 590), 1.5);
      return { ...place, yaw: place.yaw + Math.PI, speed: SPEED };
    });
    expect(nearest).toBeGreaterThan(TRIPS.startDistance - 1);
  });

  it('wait at the barricades of a lane while somebody is there', () => {
    const lane = lanes.find(
      ({ side, distance }) => side === 'east' && Math.abs(distance - 524.6) < 1
    );
    const player = { ...lane.path.at(40, 2), speed: 0 };
    const nearest = findNearestVanishing(() => player);
    expect(nearest).toBeGreaterThan(TRIPS.startDistance - 1);
  });
});
