import { describe, expect, it } from 'vitest';
import { BUS_SHELTER, STREET } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';
import { getPlaceAtStop, placeBusStopPeople } from '../shared/street/busStops.js';
import { placeGarbage } from '../shared/street/garbage.js';

describe('the shelters of the bus stops', () => {
  const map = loadMap();
  const { road, layout } = map;
  const { busStops } = layout;
  const people = placeBusStopPeople(map);
  const getAway = (one, other) => Math.hypot(one.x - other.x, one.z - other.z);
  const getOffset = ({ x, z }) => Math.abs(road.nearest(x, z).offset);

  it('stand at every stop of the map, on the footpath', () => {
    expect(busStops).toHaveLength(map.places.busStops.length);
    const { back, post, halfLength } = BUS_SHELTER;
    for (const stop of busStops) {
      const corners = [-halfLength, halfLength].flatMap((x) => [
        getPlaceAtStop(stop, { x, out: back.out - back.halfWidth }, road),
        getPlaceAtStop(stop, { x, out: post.out + post.halfWidth }, road)
      ]);
      for (const corner of corners) {
        expect(getOffset(corner)).toBeGreaterThan(STREET.roadHalfWidth + 0.5);
        expect(getOffset(corner)).toBeLessThan(STREET.boundaryOffset);
      }
    }
  });

  it('have nothing else standing in them', () => {
    const { heaps, bins } = placeGarbage(map);
    const kinds = ['trees', 'lamps', 'stalls', 'hedges', 'signals', 'cornerPosts'];
    const things = [
      ...kinds.flatMap((kind) => layout[kind]),
      ...heaps,
      ...bins,
      ...findKerbSpots(map)
    ];
    for (const stop of busStops)
      for (const thing of things) expect(getAway(thing, stop)).toBeGreaterThan(2.7);
  });

  it('have five to seven people each, who wait on the footpath and not in each other', () => {
    for (const stop of busStops) {
      const waiting = people.filter((person) => getAway(person, stop) < 4);
      expect(waiting.length).toBeGreaterThanOrEqual(5);
      expect(waiting.length).toBeLessThanOrEqual(7);
      expect(waiting.some(({ isSitting }) => isSitting)).toBe(true);
      expect(waiting.some(({ does }) => does === 'phone')).toBe(true);
    }
    for (const person of people) {
      expect(getOffset(person)).toBeGreaterThan(STREET.roadHalfWidth + 0.3);
      for (const other of people)
        if (other !== person) expect(getAway(person, other)).toBeGreaterThan(0.55);
    }
  });

  it('have somebody who looks down the road for the bus', () => {
    // People look along -z before they are turned, and buses come from where the road begins.
    const looks = people.map((person) => {
      const before = road.at(person.distance - 1);
      const here = road.at(person.distance);
      const away = [before.x - here.x, before.z - here.z];
      return -Math.sin(person.yaw) * away[0] - Math.cos(person.yaw) * away[1];
    });
    expect(looks.filter((share) => share > 0.7).length).toBeGreaterThanOrEqual(
      busStops.length
    );
  });
});
