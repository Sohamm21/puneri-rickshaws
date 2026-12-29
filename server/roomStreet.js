import { CROSSER_SHARING, PHYSICS, TRAFFIC_SHARING } from '../shared/config.js';
import { packCrossers } from '../shared/people/crosserSnapshot.js';
import { canHaveKnockedDown } from '../shared/people/knockdownRules.js';
import { createRoadCrossers } from '../shared/people/roadCrossers.js';
import { createRandom } from '../shared/random.js';
import { isEvening } from '../shared/timeOfDay.js';
import { canHaveCrashed } from '../shared/traffic/crashRules.js';
import { createFallenTwoWheelers } from '../shared/traffic/fallenTwoWheelers.js';
import { packTraffic } from '../shared/traffic/snapshot.js';
import { createTraffic } from '../shared/traffic/traffic.js';

// The traffic of one room and the people who cross the road, the same for everybody in it. The
// traffic starts clear of the places in `startSlots`, and a different `seed` lets everybody do
// something else. In the evening there are more vehicles.
export function createRoomStreet(map, { seed, startSlots, timeOfDay }) {
  const { road, layout, crossings, speedBreakers, trips } = map;
  const keepClear = startSlots.map(({ x, z }) => road.nearest(x, z).distance);
  const traffic = createTraffic(road, {
    seed,
    speedBreakers,
    keepClear,
    trips,
    isEvening: isEvening(timeOfDay)
  });
  const fallen = createFallenTwoWheelers(traffic, road);
  // The same people as on every page, so their seed stays the usual one.
  const people = createRoadCrossers(road, layout, crossings, { canKnockDown: false });
  people.shuffleWaits(createRandom(seed));
  let waiting = 0;
  let steps = 0;

  // Moves everybody on by one step. People are slower, so they do not need all of them.
  function step(dt, rickshaws) {
    fallen.update(dt);
    if (steps++ % CROSSER_SHARING.stepsBetween === 0) {
      const things = [...traffic.getMainRoadTraffic(), ...fallen.getRoadblocks()];
      people.update(rickshaws, dt * CROSSER_SHARING.stepsBetween, things);
    }
    traffic.update(dt, {
      rickshaws,
      people: people.getPeopleInTraffic(),
      obstacles: fallen.getObstacles()
    });
  }

  // Goes on for as many seconds as have passed. `rickshaws` are the driving states of all players.
  function advance(seconds, { rickshaws }) {
    // After a pause of the server the street goes on where it was, instead of racing.
    waiting = Math.min(waiting + seconds, TRAFFIC_SHARING.mostCatchUp);
    for (; waiting >= PHYSICS.timestep; waiting -= PHYSICS.timestep) {
      step(PHYSICS.timestep, rickshaws);
    }
  }

  // Lets the vehicle in `crash`, as read by crashMessage.js, have its accident with a player who the
  // server last saw at `player`. Returns false if that cannot have happened.
  function crash({ index, impact, rickshaw }, player) {
    const vehicle = traffic.vehicles[index];
    const place = traffic.getPlacement(vehicle);
    if (!canHaveCrashed(vehicle, { place, player, claimed: rickshaw })) return false;
    traffic.crash(vehicle, impact);
    if (vehicle.isDown) fallen.add(vehicle, impact.vehicle.velocity);
    return true;
  }

  // The same for somebody who was knocked over, as read by knockdownMessage.js.
  function knockDown(claim, player) {
    const crosser = people.crossers[claim.id];
    if (!canHaveKnockedDown(road, crosser, claim, player)) return false;
    people.throwOver(crosser, claim);
    return true;
  }

  // Lets drivers and people hear the horn of a player, or with `isBang` the silencer of a bike.
  function honk(player, options) {
    traffic.honk(player, options);
    people.honk(player, options);
  }

  // Everything that the pages have to know, in one message: first the traffic, then the people.
  function pack() {
    const parts = [packTraffic(traffic), packCrossers(people.crossers)];
    const bytes = new Uint8Array(parts[0].length + parts[1].length);
    bytes.set(parts[0]);
    bytes.set(parts[1], parts[0].length);
    return bytes;
  }

  return {
    vehicles: traffic.vehicles,
    crossers: people.crossers,
    getPlacement: traffic.getPlacement,
    honk,
    advance,
    crash,
    knockDown,
    pack
  };
}
