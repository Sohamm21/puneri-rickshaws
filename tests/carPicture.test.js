import { describe, expect, it } from 'vitest';
import { MOST_PLATES, PLATE_SIZE } from '../client/world/street/carAtlas.js';
import { DRIVING_CAR_LOOKS, PARKED_CAR_LOOKS } from '../client/world/street/carLooks.js';
import { getCarBody, listPlates, paintCar } from '../client/world/street/carPicture.js';
import { CAR_SHAPES } from '../client/world/street/carShapes.js';
import { layOutNumber } from '../client/world/street/platePaint.js';

const LOOKS = [...PARKED_CAR_LOOKS, ...DRIVING_CAR_LOOKS];

describe('number plates', () => {
  it('differ from car to car, and are yellow for taxis', () => {
    expect(new Set(LOOKS.map(({ number }) => number)).size).toBe(LOOKS.length);
    expect(listPlates('compactSedan').some(({ isTaxi }) => isTaxi)).toBe(true);
  });

  it.each(LOOKS.map(({ number }) => number))('%s fits with room to spare', (number) => {
    const points = layOutNumber(number).flat();
    const across = points.map(([x]) => x);
    expect(Math.max(...across)).toBeLessThan(PLATE_SIZE.width / 2 - 0.02);
    expect(Math.min(...across)).toBeCloseTo(-Math.max(...across), 1);
    for (const [, y] of points) {
      expect(Math.abs(y)).toBeLessThan(PLATE_SIZE.height / 2 - 0.01);
    }
  });
});

describe.each(Object.keys(CAR_SHAPES))('the picture of a %s', (name) => {
  const picture = paintCar(name, 0.5);
  const { atlas, shape, rear } = getCarBody(name);

  // Colour and share of paint at a place in metres.
  function read(region, x, y) {
    const [u, v] = atlas.getUv(region, x, y);
    const column = Math.floor(u * picture.width);
    const row = Math.floor(v * picture.height);
    const at = (row * picture.width + column) * 4;
    return [...picture.colours.slice(at, at + 4)];
  }

  it('has a place for every number plate', () => {
    expect(listPlates(name).length).toBeLessThanOrEqual(MOST_PLATES);
  });

  it('leaves the doors to the paint, and has dark glass above them', () => {
    const z = shape.sideGlass.post - 0.4;
    expect(read('side', z, 0.66)[3]).toBeGreaterThan(200);
    const [red, green, blue, paint] = read('side', z, shape.belt + 0.15);
    expect(Math.max(red, green, blue)).toBeLessThan(90);
    expect(paint).toBeLessThan(10);
  });

  it('has red tail lamps', () => {
    const { brake, outline } = rear.lamp;
    const limit = (axis, choose) => choose(...outline.map((point) => point[axis]));
    const x =
      (Math.max(brake[0][0], limit(0, Math.min)) +
        Math.min(brake[1][0], limit(0, Math.max))) /
      2;
    const [red, green, , paint] = read('tailLamp', x, (brake[0][1] + brake[2][1]) / 2);
    expect(red).toBeGreaterThan(green * 3);
    expect(paint).toBeLessThan(10);
  });

  it('is flat where nothing stands out', () => {
    const at = (Math.floor(picture.height * 0.4) * picture.width + 20) * 4;
    expect(picture.details[at]).toBeGreaterThan(110);
    expect(picture.details[at]).toBeLessThan(146);
  });
});
