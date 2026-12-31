import { describe, expect, it } from 'vitest';
import { fallOn, meetVehicle } from '../client/world/passengers/runOver.js';
import { PASSENGERS, PEOPLE } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';
import { createMatch } from '../shared/match/match.js';

const map = loadMap();
const spots = findKerbSpots(map);
const FRAME = 1 / 60;

// Somebody at the first spot, and a rickshaw that drives at them from the road and touches them already.
function meetAt(speed) {
  const { x, z, yaw } = spots[0];
  const stander = {
    home: { x, z },
    placement: { x, y: 0.15, z, yaw, visibility: 1 }
  };
  const heading = yaw + Math.PI;
  const state = {
    x: x + Math.sin(heading),
    z: z + Math.cos(heading),
    yaw: heading,
    speed
  };
  return { stander, state };
}

describe('a passenger at the kerb whom the player drives into', () => {
  it('is thrown at speed, lies there and is gone after a while', () => {
    const { stander, state } = meetAt(8);
    expect(meetVehicle(map, stander, state, FRAME)).toBe(true);
    let time = 0;
    while (!fallOn(map, stander, FRAME) && time < 20) time += FRAME;
    const { lyingTime } = PEOPLE.accident;
    expect(time).toBeGreaterThan(lyingTime);
    expect(time).toBeLessThan(lyingTime + 6);
    // Not in the wall behind them.
    const getOffset = ({ x, z }) => Math.abs(map.road.nearest(x, z).offset);
    expect(getOffset(stander.placement)).toBeLessThan(getOffset(stander.home) + 0.01);
  });

  it('only steps aside for somebody who rolls up to them, and not far', () => {
    const { stander, state } = meetAt(1);
    state.x += Math.cos(state.yaw) * 0.3;
    state.z -= Math.sin(state.yaw) * 0.3;
    for (let time = 0; time < 2; time += FRAME)
      expect(meetVehicle(map, stander, state, FRAME)).toBe(false);
    const { placement, home } = stander;
    const moved = Math.hypot(placement.x - home.x, placement.z - home.z);
    expect(moved).toBeGreaterThan(0.1);
    expect(moved).toBeLessThanOrEqual(PASSENGERS.stepAside);
  });

  it('does not mind anybody who is away', () => {
    const { stander, state } = meetAt(12);
    expect(meetVehicle(map, stander, { ...state, x: state.x + 50 }, FRAME)).toBe(false);
  });
});

describe('a driver who runs over a passenger', () => {
  const start = () => {
    const players = ['a', 'b'].map((id) => ({ id, name: id }));
    const match = createMatch(map, { seed: 7, players });
    const places = new Map(players.map(({ id }) => [id, { x: 5000, z: 5000 }]));
    const [passenger] = match.getView('a').passengers;
    const isLostTo = (id) =>
      match.getView(id).passengers.find((one) => one.id === passenger.id)?.isLost;
    return { match, places, passenger, isLostTo };
  };

  it('has lost them for good, while the others can still pick them up', () => {
    const { match, places, passenger, isLostTo } = start();
    places.set('a', spots[passenger.spot]);
    match.update(0.1, places);
    match.runOver('a', passenger.id);
    match.runOver('a', passenger.id);
    expect(isLostTo('a')).toBe(true);
    expect(isLostTo('b')).toBe(false);
    const types = match.takeEvents().map(({ type }) => type);
    expect(types.filter((type) => type === 'ranOver')).toHaveLength(1);
    // Not even stopping beside them helps.
    for (let i = 0; i < 20; i++) match.update(0.1, places);
    expect(match.getView('a').offer).toBeNull();
  });

  it('is not believed from far away or about nobody', () => {
    const { match, places, passenger, isLostTo } = start();
    match.update(0.1, places);
    match.runOver('a', passenger.id);
    match.runOver('a', 'x');
    match.runOver('nobody', passenger.id);
    expect(isLostTo('a')).toBe(false);
  });
});
