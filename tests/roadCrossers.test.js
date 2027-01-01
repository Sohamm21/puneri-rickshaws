import { describe, expect, it } from 'vitest';
import { isCrossable } from '../shared/people/crosserPlaces.js';
import { createRoadCrossers } from '../shared/people/roadCrossers.js';
import { PEOPLE, RICKSHAW } from '../shared/config.js';
import { loadWholeRoad } from './wholeRoad.js';
import { angleDifference } from '../shared/math.js';

const FRAME = 1 / 30;
const FAR_AWAY = { x: 5000, z: 5000, yaw: 0, speed: 0 };
const { waitOffset } = PEOPLE.crossing;

describe('people crossing the road', () => {
  const { road, layout, crossings } = loadWholeRoad();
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
      update([FAR_AWAY], FRAME);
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
    for (let along = road.start; along < 900; along += 14 * FRAME) {
      update([{ ...road.at(along, lane), speed: RICKSHAW.maxSpeed }], FRAME);
      for (const crosser of crossers) if (crosser.fall) hit.add(crosser);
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
    expect(accidents).toBeGreaterThan(1);
  });

  it('are thrown when hit at speed, lie still, then disappear without getting up', () => {
    let knockdowns = 0;
    const people = createRoadCrossers(road, layout, crossings, {
      onKnockdown: () => knockdowns++
    });
    const [crosser] = people.crossers;
    startCrossing(crosser, 0);
    const { distance } = crosser;
    const rickshaw = { ...road.at(distance - 1.5, 0), speed: 10 };
    people.update([rickshaw], FRAME);
    expect(knockdowns).toBe(1);

    const parked = { ...rickshaw, speed: 0 };
    for (let time = 0; time < 4; time += FRAME) people.update([parked], FRAME);
    const { fall, visibility } = people.getPlacement(crosser);
    expect(fall.lean).toBeCloseTo(Math.PI / 2);
    expect(people.getPeopleOnRoad()).toHaveLength(1);
    expect(visibility).toBe(1);
    expect(crosser.distance - distance).toBeGreaterThan(1.5);
    expect(crosser.distance - distance).toBeLessThan(8);

    for (let time = 0; time < 60; time += FRAME) people.update([parked], FRAME);
    expect(people.getPlacement(crosser).visibility).toBe(0);
    expect(people.getPeopleOnRoad()).toHaveLength(0);
    expect(knockdowns).toBe(1);
  });

  it('are replaced by someone else only once the rickshaw is far away', () => {
    const { crossers, update } = create();
    const [crosser] = crossers;
    startCrossing(crosser, 0);
    update([{ ...road.at(crosser.distance, 0), speed: 10 }], FRAME);
    for (let time = 0; time < 35; time += FRAME) update([FAR_AWAY], FRAME);
    expect(crosser.fall).toBe(null);
    expect(crosser.distance).toBeCloseTo(crosser.home, 1);
  });

  // Drives at everyone who is not looking, one at a time, and counts who gets hit.
  function countHits(isHonking) {
    const distracted = create()
      .crossers.map(({ isDistracted }, i) => (isDistracted ? i : null))
      .filter((i) => i !== null);
    return distracted.filter((i) => {
      const people = create();
      const crosser = people.crossers[i];
      startCrossing(crosser, -2);
      const speed = 8;
      const from = crosser.distance - 20;
      const drive = (along) => ({ ...road.at(from + along, 0), speed });
      if (isHonking) people.honk(drive(0));
      for (let along = 0; along < 24; along += speed * FRAME) {
        people.update([drive(along)], FRAME);
      }
      return crosser.fall !== null;
    }).length;
  }

  it('look up when a rickshaw honks, and get out of the way', () => {
    const hitInSilence = countHits(false);
    expect(hitInSilence).toBeGreaterThan(2);
    expect(countHits(true)).toBeLessThan(hitInSilence / 2);
  });

  it('never twitch, even when a rickshaw keeps honking at them', () => {
    const { crossers, update, honk } = create();
    let before = crossers.map(({ pace, turn, run }) => ({ pace, turn, run }));
    let sharpest = 0;
    for (let i = 0, along = 30; along < 850; i++, along += 8 / 60) {
      const rickshaw = { ...road.at(along, -2 + 1.5 * Math.sin(i / 70)), speed: 8 };
      if (i % 20 === 0) honk(rickshaw);
      update([rickshaw], 1 / 60);
      crossers.forEach(({ fall, pace, turn, run }, person) => {
        const last = before[person];
        if (!fall) {
          const change = Math.max(
            Math.abs(pace - last.pace),
            Math.abs(run - last.run),
            Math.abs(angleDifference(turn, last.turn))
          );
          sharpest = Math.max(sharpest, change);
        }
      });
      before = crossers.map(({ pace, turn, run }) => ({ pace, turn, run }));
    }
    expect(sharpest).toBeLessThan(0.3);
  });

  it('are only nudged aside by a slow rickshaw', () => {
    const { crossers, update } = create();
    const [crosser] = crossers;
    startCrossing(crosser, 0);
    update([{ ...road.at(crosser.distance, 0), speed: 2 }], FRAME);
    expect(crosser.fall).toBe(null);
  });

  it('stop short when a rickshaw is about to pass in front of them', () => {
    const { crossers, update } = create();
    const crosser = crossers.find(
      ({ isDistracted, speed }) => !isDistracted && speed > 1.4
    );
    startCrossing(crosser, -3);
    const rickshaw = { ...road.at(crosser.distance - 10, 0), speed: 10 };
    update([rickshaw], FRAME);
    expect(crosser.offset).toBe(-3);
    expect(crosser.pace).toBe(0);
  });

  it.each([0, 0.5, Math.PI / 2])('walk round a stopped rickshaw turned by %f', (turn) => {
    const { crossers, update, getPlacement } = create();
    const [crosser] = crossers;
    startCrossing(crosser, -4);
    const place = road.at(crosser.distance, 0);
    const rickshaw = { ...place, yaw: place.yaw + turn, speed: 0 };
    let closest = Infinity;
    let fastest = 0;
    let before = getPlacement(crosser);
    for (let time = 0; time < 14 && !crosser.isWaiting; time += FRAME) {
      update([rickshaw], FRAME);
      const now = getPlacement(crosser);
      closest = Math.min(closest, measureGap(rickshaw, now));
      fastest = Math.max(fastest, Math.hypot(now.x - before.x, now.z - before.z) / FRAME);
      before = now;
    }
    expect(crosser.offset).toBeCloseTo(waitOffset, 1);
    // Nobody is moved round it with a jump.
    expect(fastest).toBeLessThan(4);
    expect(closest).toBeGreaterThan(0.25);
  });

  it('are the same people in the same order for the same seed', () => {
    const list = (seed) =>
      createRoadCrossers(road, layout, crossings, { seed }).crossers.map(
        ({ id, home, look }) => ({ id, home, look })
      );
    expect(list(5)).toEqual(list(5));
    expect(list(5)).not.toEqual(list(6));
    expect(list(5).map(({ id }) => id)).toEqual(list(5).map((_, i) => i));
  });

  it.each([0, 1])('give way to rickshaw %i of two', (index) => {
    const { crossers, update } = create();
    const crosser = crossers.find(
      ({ isDistracted, speed }) => !isDistracted && speed > 1.4
    );
    startCrossing(crosser, -3);
    const rickshaws = [FAR_AWAY, FAR_AWAY];
    rickshaws[index] = { ...road.at(crosser.distance - 10, 0), speed: 10 };
    update(rickshaws, FRAME);
    expect(crosser.plan).toBe('stop');
    expect(crosser.offset).toBe(-3);
  });

  it('are knocked over by a second rickshaw too, which is named', () => {
    const knockdowns = [];
    const { crossers, update } = createRoadCrossers(road, layout, crossings, {
      onKnockdown: (knockdown) => knockdowns.push(knockdown)
    });
    const [first] = crossers;
    const second = crossers.find(({ home }) => Math.abs(home - first.home) > 50);
    startCrossing(first, 0);
    startCrossing(second, 0);
    const driveAt = ({ distance }) => ({ ...road.at(distance - 1.5, 0), speed: 10 });
    const rickshaws = [driveAt(first), driveAt(second)];
    update(rickshaws, FRAME);
    const hits = knockdowns.map(({ rickshawIndex, crosser }) => [
      rickshawIndex,
      crosser.id
    ]);
    expect(hits).toHaveLength(2);
    expect(hits).toContainEqual([0, first.id]);
    expect(hits).toContainEqual([1, second.id]);
  });

  it('stay down while any rickshaw is still near', () => {
    const { crossers, update } = create();
    const [crosser] = crossers;
    startCrossing(crosser, 0);
    const hitter = { ...road.at(crosser.distance, 0), speed: 10 };
    update([FAR_AWAY, hitter], FRAME);
    const parked = { ...hitter, speed: 0 };
    for (let time = 0; time < 35; time += FRAME) update([FAR_AWAY, parked], FRAME);
    expect(crosser.fall).not.toBe(null);
    update([FAR_AWAY, FAR_AWAY], FRAME);
    expect(crosser.fall).toBe(null);
  });

  it('walk round two rickshaws that stand nose to tail', () => {
    const { crossers, update } = create();
    const [crosser] = crossers;
    startCrossing(crosser, -4);
    const { distance } = crosser;
    const rickshaws = [-0.5, 2.6].map((along) => ({
      ...road.at(distance + along, 0),
      speed: 0
    }));
    for (let time = 0; time < 20 && !crosser.isWaiting; time += FRAME) {
      update(rickshaws, FRAME);
    }
    expect(crosser.isWaiting).toBe(true);
    expect(crosser.offset).toBeCloseTo(waitOffset, 1);
  });
});
