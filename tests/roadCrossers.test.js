import { describe, expect, it } from 'vitest';
import { createRoadCrossers, isCrossable } from '../client/world/street/roadCrossers.js';
import { PEOPLE, RICKSHAW, STREET } from '../shared/config.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';

const FRAME = 1 / 30;
const FAR_AWAY = { x: 5000, z: 5000, yaw: 0, speed: 0 };
const { waitOffset } = PEOPLE.crossing;

describe('people crossing the road', () => {
  const { road, layout, crossings } = loadFcRoad();
  const create = () => createRoadCrossers(road, layout, crossings);

  function startCrossing(crosser, offset) {
    Object.assign(crosser, { isWaiting: false, direction: 1, offset });
  }

  function measureGap({ x, z, yaw }, place) {
    const dx = place.x - x;
    const dz = place.z - z;
    const across = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
    const ahead = Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw));
    return Math.max(across - RICKSHAW.halfWidth, ahead - RICKSHAW.halfLength);
  }

  it('use the zebra crossings and also cross in between', () => {
    const { crossers } = create();
    const isAtZebra = ({ home }) =>
      crossings.some((crossing) => Math.abs(crossing - home) < 2);
    expect(crossers.filter(isAtZebra).length).toBeGreaterThan(10);
    expect(crossers.filter((crosser) => !isAtZebra(crosser)).length).toBeGreaterThan(5);
    for (const { home } of crossers) expect(isCrossable(layout, home)).toBe(true);
  });

  it('everyone reaches the other side when the road is clear', () => {
    const { crossers, update } = create();
    const startSides = crossers.map(({ offset }) => Math.sign(offset));
    const hasCrossed = crossers.map(() => false);
    for (let time = 0; time < 60; time += FRAME) {
      update(FAR_AWAY, FRAME);
      crossers.forEach(({ offset }, i) => {
        if (offset * startSides[i] < -waitOffset + 0.1) hasCrossed[i] = true;
      });
    }
    expect(hasCrossed.every(Boolean)).toBe(true);
  });

  // Drives the whole road at full speed and returns everyone who was knocked over.
  function driveThrough(people, lane) {
    const { crossers, update } = people;
    const hit = new Set();
    for (let along = STREET.startDistance; along < 900; along += 14 * FRAME) {
      update({ ...road.at(along, lane), speed: RICKSHAW.maxSpeed }, FRAME);
      for (const crosser of crossers) if (crosser.fallenFor !== null) hit.add(crosser);
    }
    return hit;
  }

  it('dodge a rickshaw at full speed, except some who are not looking', () => {
    let accidents = 0;
    for (const lane of [-3, -1, 0, 1, 3]) {
      const people = create();
      const hit = driveThrough(people, lane);
      for (const crosser of hit) expect(crosser.isDistracted).toBe(true);
      expect(hit.size).toBeLessThan(people.crossers.length / 4);
      accidents += hit.size;
    }
    expect(accidents).toBeGreaterThan(2);
  });

  it('fall over when hit at speed, then get up and carry on', () => {
    let knockdowns = 0;
    const people = createRoadCrossers(road, layout, crossings, () => knockdowns++);
    const [crosser] = people.crossers;
    startCrossing(crosser, 0);
    people.update({ ...road.at(crosser.distance, 0), speed: 10 }, FRAME);
    expect(knockdowns).toBe(1);
    for (let time = 0; time < 1; time += FRAME) people.update(FAR_AWAY, FRAME);
    expect(people.getPlacement(crosser).lean).toBe(1);
    for (let time = 0; time < 14 && !crosser.isWaiting; time += FRAME) {
      people.update(FAR_AWAY, FRAME);
    }
    expect(crosser.fallenFor).toBe(null);
    expect(Math.abs(crosser.offset)).toBeCloseTo(waitOffset, 1);
  });

  it('are only nudged aside by a slow rickshaw', () => {
    const { crossers, update } = create();
    const [crosser] = crossers;
    startCrossing(crosser, 0);
    update({ ...road.at(crosser.distance, 0), speed: 2 }, FRAME);
    expect(crosser.fallenFor).toBe(null);
  });

  it('stop short when a rickshaw is about to pass in front of them', () => {
    const { crossers, update } = create();
    const crosser = crossers.find(({ isDistracted }) => !isDistracted);
    startCrossing(crosser, -3);
    const rickshaw = { ...road.at(crosser.distance - 10, 0), speed: 10 };
    update(rickshaw, FRAME);
    expect(crosser.offset).toBe(-3);
    expect(crosser.pace).toBe(0);
  });

  it('walk round a rickshaw that has stopped in front of them', () => {
    const { crossers, update, getPlacement } = create();
    const [crosser] = crossers;
    startCrossing(crosser, -4);
    const rickshaw = { ...road.at(crosser.distance, 0), speed: 0 };
    let closest = Infinity;
    for (let time = 0; time < 14 && !crosser.isWaiting; time += FRAME) {
      update(rickshaw, FRAME);
      closest = Math.min(closest, measureGap(rickshaw, getPlacement(crosser)));
    }
    expect(crosser.offset).toBeCloseTo(waitOffset, 1);
    expect(closest).toBeGreaterThan(0.25);
  });
});
