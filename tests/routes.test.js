import { describe, expect, it } from 'vitest';
import { addStreetColliders } from '../client/world/streetColliders.js';
import { STREET } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { isOnStreet } from '../shared/moveRules.js';

const CELL = 0.5;
// About half the width of a rickshaw.
const ROOM = 0.6;
const AREA = { x: -400, z: -1900, columns: 3400, rows: 4200 };

// Everything with a wall as a picture from above, in which 1 is too close to one.
function drawWalls(map) {
  const cells = new Uint8Array(AREA.columns * AREA.rows);
  addStreetColliders(
    {
      createCollider({ shape, translation, rotation }) {
        const { x: halfWidth, z: halfLength } = shape.halfExtents;
        const yaw = 2 * Math.atan2(rotation.y, rotation.w);
        const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
        const reach = Math.hypot(halfWidth, halfLength) + ROOM;
        const columnAt = (x) => Math.floor((x - AREA.x) / CELL);
        const rowAt = (z) => Math.floor((z - AREA.z) / CELL);
        const lastColumn = columnAt(translation.x + reach);
        const lastRow = rowAt(translation.z + reach);
        for (let i = columnAt(translation.x - reach); i <= lastColumn; i++) {
          for (let j = rowAt(translation.z - reach); j <= lastRow; j++) {
            const dx = AREA.x + i * CELL - translation.x;
            const dz = AREA.z + j * CELL - translation.z;
            const isInside =
              Math.abs(dx * cos - dz * sin) < halfWidth + ROOM &&
              Math.abs(dx * sin + dz * cos) < halfLength + ROOM;
            if (isInside) cells[j * AREA.columns + i] = 1;
          }
        }
      }
    },
    map
  );
  return cells;
}

// Fills the picture with 2 wherever somebody can drive from `start`, and lists every tenth place.
function driveEverywhere(cells, start) {
  const cellAt = ({ x, z }) =>
    Math.round((z - AREA.z) / CELL) * AREA.columns + Math.round((x - AREA.x) / CELL);
  const open = [cellAt(start)];
  cells[open[0]] = 2;
  const places = [];
  for (let count = 0; open.length > 0; count++) {
    const cell = open.pop();
    if (count % 10 === 0) {
      places.push({
        x: AREA.x + (cell % AREA.columns) * CELL,
        z: AREA.z + Math.floor(cell / AREA.columns) * CELL
      });
    }
    for (const step of [1, -1, AREA.columns, -AREA.columns]) {
      if (cells[cell + step] !== 0) continue;
      cells[cell + step] = 2;
      open.push(cell + step);
    }
  }
  return { places, isReached: (place) => cells[cellAt(place)] === 2 };
}

describe('the roads around FC Road', () => {
  const map = loadMap();
  const { routes } = map.network;
  const { places, isReached } = driveEverywhere(
    drawWalls(map),
    map.road.at(map.road.spawn)
  );

  it.each(routes.map((route) => [route.id, route]))(
    '%s can be driven from one end to the other',
    (_, { path }) => {
      for (let along = 2; along < path.length - 2; along += 3) {
        expect(isReached(path.at(along)), `${along} m`).toBe(true);
      }
    }
  );

  it('have no gap in their walls', () => {
    expect(places.length).toBeGreaterThan(15000);
    expect(places.filter(({ x, z }) => !isOnStreet(map, x, z))).toEqual([]);
  });

  it('meet the main road without a step', () => {
    const heightAt = (distance, offset) => {
      const { x, z } = map.road.at(distance, offset);
      return map.surfaceHeightAt(x, z);
    };
    for (const end of [0, map.road.length]) {
      for (const offset of [-3, 0, 3]) {
        for (let away = -2; away < 14; away += 0.2) {
          const distance = end === 0 ? away : end - away;
          const step = heightAt(distance + 0.2, offset) - heightAt(distance, offset);
          expect(Math.abs(step)).toBeLessThan(0.02);
        }
      }
    }
    expect(heightAt(400, 0)).toBeCloseTo(STREET.tar.middleHeight, 3);
  });
});
