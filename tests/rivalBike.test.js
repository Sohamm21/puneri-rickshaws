import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRivals } from '../client/world/rivals/index.js';
import { BIKE, RIVALS } from '../shared/config.js';

const context = new Proxy(
  {},
  {
    get: (_, name) =>
      name === 'measureText' ? () => ({ width: 50 }) : () => ({ addColorStop() {} }),
    set: () => true
  }
);
const camera = {
  position: { x: 0, y: 2, z: 5, distanceTo: () => 5 },
  projectionMatrix: { elements: [1, 0, 0, 0, 0, 1] }
};
const NEWS = { name: 'Raju', horn: 'chicken', horns: 0, bangs: 0, falls: 0, fallSide: 0 };
const STEP = 0.05;
const onBang = vi.fn();
let rivals;
let now = 0;

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  rivals = createRivals({
    getRoadHeight: () => 0,
    getGroundHeight: () => 0,
    getFreeWay: (place, direction, reach) => reach,
    onHorn() {},
    onBang
  });
  await rivals.addBikes(async () => {});
});
afterAll(() => vi.unstubAllGlobals());

// Lets a rival on a bike stand at `x` for some seconds, with something new about them.
function run(seconds, news = {}, x = 0) {
  for (let left = seconds; left > 0; left -= STEP) {
    now += STEP;
    const move = { time: Math.round(now * 1000), x: x * 100, z: 0, yaw: 0 };
    const player = { id: 'a', vehicle: 'bike', ...NEWS, ...news };
    Object.assign(move, { speed: 0, steer: 0, tilt: 0 });
    rivals.receive([{ ...player, move }], now, { x: 3, z: 0 });
    rivals.update(now, STEP, { x: 3, z: 0, yaw: 0, halfWidth: 0.6, halfLength: 1.3 });
    rivals.draw(camera, 800, STEP);
  }
}

// Triangles of everything that is drawn.
function countTriangles() {
  let triangles = 0;
  rivals.group.traverseVisible(({ isMesh, count = 1, geometry }) => {
    if (isMesh)
      triangles += (count * (geometry.index ?? geometry.attributes.position).count) / 3;
  });
  return triangles;
}
const findShown = (name) => {
  let found = null;
  rivals.group.traverseVisible((object) => {
    if (object.name === name) found = object;
  });
  return found;
};

describe('the bike of a rival', () => {
  it('has the size of a bike, and is a simple one from far away', () => {
    run(0.5);
    expect(rivals.getStates()[0].halfWidth).toBe(BIKE.halfWidth);
    expect(findShown('rider')).not.toBeNull();
    const near = countTriangles();
    expect(near).toBeLessThan(26_000);
    run(0.5, {}, RIVALS.bikeDetail + 10);
    expect(countTriangles()).toBeLessThan(near / 3);
    run(0.5);
  });

  it('bangs once for each time that the server counted', () => {
    run(0.5, { bangs: 1 });
    expect(onBang).toHaveBeenCalledOnce();
    expect(onBang.mock.lastCall[0].distance).toBeCloseTo(3);
  });

  it('goes over without its rider, who then climbs back on', () => {
    run(1, { bangs: 1, falls: 1, fallSide: 1 });
    expect(findShown('chassis').rotation.z).toBeLessThan(-1);
    expect(findShown('rider')).toBeNull();
    expect(findShown('returningRider')).not.toBeNull();
    run(BIKE.fall.downTime, { bangs: 1, falls: 1, fallSide: 1 });
    expect(Math.abs(findShown('chassis').rotation.z)).toBeLessThan(0.2);
    expect(findShown('rider')).not.toBeNull();
    expect(findShown('returningRider')).toBeNull();
  });

  it('gets another body and helmet with its look', () => {
    const news = { bangs: 1, falls: 1, fallSide: 1 };
    const getShape = () => findShown('frontSuspension').children[0].geometry;
    const classic = getShape();
    run(0.2, { ...news, look: { auto: 'classic', bike: 'electric' } });
    expect(getShape()).not.toBe(classic);
    run(0.2, { ...news, look: { auto: 'classic', bike: 'classic' } });
    expect(getShape()).toBe(classic);
    expect(rivals.prepareLook({ bike: 'royal' })).toBe(true);
    expect(rivals.prepareLook({ bike: 'royal' })).toBe(false);
  });

  it('is gone when its player leaves', () => {
    rivals.receive([], now, { x: 0, z: 0 });
    rivals.draw(camera, 800, STEP);
    expect(countTriangles()).toBe(0);
  });
});
