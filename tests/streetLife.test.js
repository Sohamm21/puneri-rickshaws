import { describe, expect, it } from 'vitest';
import { createAnimals } from '../client/world/street/animals.js';
import { createBystanders } from '../client/world/street/bystanders.js';
import {
  createPedestrians,
  findWalkingPaths,
  getClearOffset
} from '../client/world/street/pedestrians.js';
import { createDistantModels, PERSON_KINDS } from '../client/world/street/personModel.js';
import { spreadLooks } from '../client/world/street/variedLooks.js';
import { pickVariant } from '../client/world/street/variants.js';
import { ANIMALS, STREET, TRAFFIC } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';
import { createRoadCrossers } from '../shared/people/roadCrossers.js';
import { placeAnimals } from '../shared/street/animals.js';
import { placeStallPeople } from '../shared/street/stallPeople.js';

const map = loadMap();
const { road, layout } = map;
const paths = findWalkingPaths(map, map.buildings);
const clear = (side, distance) => getClearOffset(map, map.buildings, side, distance);
const { bystanders, scooters } = createBystanders(map, paths, clear);
const animals = placeAnimals(map);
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
      ({ does }) => !['sell', 'sit', 'browse'].includes(does)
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

describe('animals', () => {
  const { dogs, cows } = animals;

  it('are there, in the same places for everybody', () => {
    expect(dogs.length).toBeGreaterThan(3);
    expect(cows.length).toBeGreaterThan(0);
    expect(placeAnimals(loadMap())).toEqual(animals);
  });

  it('sleep on the footpath, away from passengers and people', () => {
    for (const dog of dogs) {
      const offset = Math.abs(road.nearest(dog.x, dog.z).offset);
      expect(offset).toBeGreaterThan(STREET.roadHalfWidth + 0.4);
      expect(offset).toBeLessThan(STREET.boundaryOffset);
      expect(getNearest(dog, spots)).toBeGreaterThan(1.5);
      expect(
        getNearest(
          dog,
          bystanders.map(({ place }) => place)
        )
      ).toBeGreaterThan(1);
    }
  });

  it('stand where neither traffic, parked vehicles nor passengers are', () => {
    const parked = [...layout.parkedCars, ...layout.parkedScooters];
    const { crossers } = createRoadCrossers(road, layout, map.crossings);
    for (const cow of cows) {
      expect(getNearest(cow, parked)).toBeGreaterThan(2);
      expect(getNearest(cow, spots)).toBeGreaterThan(4);
      if (cow.side === null) continue;
      const inner = ANIMALS.cow.offset - ANIMALS.cow.size.halfWidth;
      expect(inner).toBeGreaterThan(TRAFFIC.halfWidth + 1);
      for (const { home } of crossers) {
        expect(Math.abs(home - cow.distance)).toBeGreaterThan(1.5);
      }
    }
  });

  it('look up at a horn only if they are dogs near it', () => {
    const { update, honk, getLifted, group } = createAnimals(animals);
    update(dogs[1], 13);
    for (let i = 0; i < 40; i++) update(dogs[1], 0.05);
    honk(dogs[1]);
    for (let i = 0; i < 20; i++) update(dogs[1], 0.05);
    expect(getLifted()[1]).toBe(1);
    expect(group.children[0].count).toBeGreaterThan(0);
    // One draw call each for bodies and heads.
    expect(group.children.length).toBe(4);
    const triangles = group.children.map(
      ({ geometry }) => geometry.attributes.position.count / 3
    );
    expect(triangles.reduce((sum, count) => sum + count)).toBeLessThan(3200);
  });
});

it('people far away are cheap', () => {
  for (const { geometry } of createDistantModels()) {
    expect(geometry.index.count / 3).toBeLessThan(330);
  }
});
