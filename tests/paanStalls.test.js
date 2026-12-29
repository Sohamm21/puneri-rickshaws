import { describe, expect, it } from 'vitest';
import { PAAN_STALL, STREET } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';
import { placeGarbage } from '../shared/street/garbage.js';
import { isInOpening } from '../shared/street/kerbs.js';
import { placeStallPeople } from '../shared/street/stallPeople.js';

// Half an auto from the kerb, where one stops.
const STOPPING_OFFSET = STREET.roadHalfWidth - 0.9;
const REACH = 5;

describe('the paan stalls', () => {
  const map = loadMap();
  const { road, layout, paanStalls, crossings, places } = map;
  const getAway = (one, other) => Math.hypot(one.x - other.x, one.z - other.z);

  it('are one on each side, a third and two thirds along the road', () => {
    expect(paanStalls.map(({ side }) => side).sort()).toEqual(['east', 'west']);
    const shares = paanStalls
      .map(({ distance }) => (distance - road.start) / (road.end - road.start))
      .sort();
    expect(Math.abs(shares[0] - 1 / 3)).toBeLessThan(0.08);
    expect(Math.abs(shares[1] - 2 / 3)).toBeLessThan(0.08);
  });

  it('stand on the footpath, within reach of an auto at a free kerb', () => {
    for (const stall of paanStalls) {
      const { side, distance } = stall;
      const direction = side === 'east' ? 1 : -1;
      const { offset } = road.nearest(stall.x, stall.z);
      expect(offset * direction - PAAN_STALL.halfWidth).toBeGreaterThan(
        STREET.roadHalfWidth
      );
      expect(offset * direction + PAAN_STALL.halfWidth).toBeLessThan(
        STREET.boundaryOffset
      );
      const auto = road.at(distance, direction * STOPPING_OFFSET);
      expect(getAway(auto, stall)).toBeLessThan(REACH);
      for (const vehicle of [...layout.parkedScooters, ...layout.parkedCars])
        expect(getAway(vehicle, auto)).toBeGreaterThan(2);
    }
  });

  it('have nothing standing in them', () => {
    const { heaps, bins } = placeGarbage(map);
    const things = [
      ...['trees', 'lamps', 'stalls', 'hedges', 'signals', 'cornerPosts'].flatMap(
        (kind) => layout[kind]
      ),
      ...heaps,
      ...bins,
      ...findKerbSpots(map),
      ...placeStallPeople(map).filter(({ isAtPaan }) => !isAtPaan)
    ];
    for (const stall of paanStalls)
      for (const thing of things) expect(getAway(thing, stall)).toBeGreaterThan(1.4);
  });

  it('are away from junctions, crossings, signals and famous places', () => {
    for (const { side, distance } of paanStalls) {
      expect(isInOpening(map.kerbs.openings, side, distance, 5)).toBe(false);
      for (const other of [...crossings, ...road.signals])
        expect(Math.abs(other - distance)).toBeGreaterThan(15);
      for (const shop of places.shops.filter((place) => place.side === side))
        expect(Math.abs(shop.distance - distance)).toBeGreaterThan(8);
    }
  });

  it('have a seller inside and somebody in front', () => {
    const people = placeStallPeople(map).filter(({ isAtPaan }) => isAtPaan);
    expect(people.filter(({ role }) => role === 'seller')).toHaveLength(2);
    expect(people.filter(({ role }) => role === 'customer')).toHaveLength(2);
  });
});
