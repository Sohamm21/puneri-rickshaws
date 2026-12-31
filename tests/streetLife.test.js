import { describe, expect, it } from 'vitest';
import { createBystanders } from '../client/world/street/bystanders.js';
import {
  createPedestrians,
  findWalkingPaths,
  getClearOffset
} from '../client/world/street/pedestrians.js';
import {
  createDistantModels,
  createPersonModel,
  PERSON_KINDS
} from '../client/world/street/personModel.js';
import { spreadLooks } from '../client/world/street/variedLooks.js';
import { SURFACES } from '../client/world/street/clothShader.js';
import { pickVariant } from '../client/world/street/variants.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';
import { placeStallPeople } from '../shared/street/stallPeople.js';

const map = loadMap();
const { road, layout } = map;
const paths = findWalkingPaths(map, map.buildings);
const clear = (side, distance) => getClearOffset(map, map.buildings, side, distance);
const { bystanders, scooters } = createBystanders(map, paths, clear);
const spots = findKerbSpots(map);
const getAway = (one, other) => Math.hypot(one.x - other.x, one.z - other.z);
const getNearest = (place, others) =>
  Math.min(...others.filter((other) => other !== place).map((o) => getAway(place, o)));

describe('people who stay in one place', () => {
  const places = bystanders.map(({ place }) => place);

  it('are at nearly every stall, some of them with customers', () => {
    const people = placeStallPeople(map);
    const sellers = people.filter(({ role }) => role === 'seller');
    expect(sellers.length).toBeGreaterThan(layout.stalls.length * 0.85);
    expect(people.length - sellers.length).toBeGreaterThan(8);
    expect(placeStallPeople(map)).toEqual(people);
  });

  it('are free of each other, of trees and of waiting passengers', () => {
    for (const place of places) {
      expect(getNearest(place, places)).toBeGreaterThan(0.55);
      expect(getNearest(place, layout.trees)).toBeGreaterThan(0.75);
      expect(getNearest(place, spots)).toBeGreaterThan(0.8);
    }
  });

  it('stand in front of the walls, in groups with a scooter here and there', () => {
    expect(scooters.length).toBeGreaterThan(1);
    const groups = bystanders.filter(
      ({ does, isAtBusStop }) => !isAtBusStop && !['sell', 'sit', 'browse'].includes(does)
    );
    expect(groups.length).toBeGreaterThan(20);
    for (const { place, side, distance } of groups) {
      const offset = Math.abs(road.nearest(place.x, place.z).offset);
      expect(clear(side, distance) - offset).toBeGreaterThan(0.25);
    }
  });

  it('leave room for whoever walks past', () => {
    const { pedestrians, update, getPlacement } = createPedestrians(map, map.buildings);
    let closest = Infinity;
    for (let time = 0; time < 60; time += 0.1) {
      update(0.1);
      for (const pedestrian of pedestrians) {
        closest = Math.min(closest, getNearest(getPlacement(pedestrian), places));
      }
    }
    expect(closest).toBeGreaterThan(0.45);
  });

  it('do not look like their neighbours', () => {
    const people = spreadLooks(
      bystanders.map((person) => ({ ...person })),
      { mayChangeKind: true }
    );
    people.slice(1).forEach((person, i) => {
      const [one, other] = [person, people[i]].map(({ look }) =>
        pickVariant(PERSON_KINDS, look)
      );
      const isAlike = one === other && person.shirt.equals(people[i].shirt);
      expect(isAlike).toBe(false);
      if (person.isSitting) expect(one.isSaree).toBeFalsy();
    });
  });
});

// The heights of what somebody of a kind goes without if they have no bag, stole or cap, like `isLeftOut` in
// walkCycle.js, but without the bag.
function getLeftOutHeights(kind) {
  const { position, surface, limb } = createPersonModel(kind, { isDetailed: true })
    .geometry.attributes;
  const heights = [];
  for (let i = 0; i < position.count; i++) {
    const isStill = limb.getX(i) === 0 && limb.getW(i) === 0;
    if (isStill && surface.getX(i) === SURFACES.second) heights.push(position.getY(i));
  }
  return heights;
}

describe('people without a bag, stole or cap', () => {
  it('never include a woman in a saree, who would lose her blouse', () => {
    const everyone = Array.from({ length: 200 }, (_, i) => ({
      look: (i % 20) / 20,
      pattern: ((i * 7) % 100) / 100,
      height: 1
    }));
    const bare = spreadLooks(everyone).filter(({ isBare }) => isBare);
    expect(bare.length).toBeGreaterThan(20);
    for (const { look } of bare) {
      expect(pickVariant(PERSON_KINDS, look).isSaree).toBeFalsy();
    }
  });

  it('keep everything else they wear', () => {
    const others = PERSON_KINDS.filter(({ isSaree, dupatta }) => !isSaree && !dupatta);
    for (const kind of others) expect(getLeftOutHeights(kind)).toEqual([]);
  });
});

it('people far away are cheap', () => {
  for (const { geometry } of createDistantModels()) {
    expect(geometry.index.count / 3).toBeLessThan(330);
  }
});
