import { describe, expect, it } from 'vitest';
import { createEdgeLines, placeBeside } from '../client/world/routes/edgeLines.js';
import { createRouteSurfaces } from '../client/world/routes/surfaces.js';
import { findArms } from '../client/world/routes/markings.js';
import { loadMap } from '../shared/maps/index.js';

// Metres that something may reach over the edge of the tar, because it is made of straight pieces.
const TOLERANCE = 0.6;
// The most that a kerb may turn from one piece to the next, in radians.
const MOST_TURN = 0.6;

describe('the ground of the roads around FC Road', () => {
  const map = loadMap();
  const { network } = map;
  const { routes } = network;
  const kinds = Object.fromEntries(routes.map(({ id, kind }) => [id, kind]));
  const triangles = [];
  createRouteSurfaces(map).traverse(({ geometry }) => {
    if (!geometry) return;
    const { position, color, tarWear } = geometry.attributes;
    for (let i = 0; i < position.count; i += 3) {
      const corners = [0, 1, 2].map((j) => ({
        x: position.getX(i + j),
        y: position.getY(i + j),
        z: position.getZ(i + j)
      }));
      const mean = (axis) => corners.reduce((sum, corner) => sum + corner[axis], 0) / 3;
      const middle = { x: mean('x'), y: mean('y'), z: mean('z') };
      const height = Math.max(...corners.map(({ y }) => y));
      triangles.push({
        middle,
        height,
        isTar: Boolean(tarWear),
        isPaint: Boolean(color)
      });
    }
  });

  // The routes that have their tar at a place, not counting its outermost edge, by their direction there.
  const findTar = ({ x, z }) =>
    routes.flatMap(({ path, kerbHalfWidth }) => {
      const { distance, offset } = path.nearest(x, z);
      const isBeside = distance > TOLERANCE && distance < path.length - TOLERANCE;
      const isOnTar = isBeside && Math.abs(offset) < kerbHalfWidth - TOLERANCE;
      return isOnTar ? [path.at(distance).yaw] : [];
    });

  it('has no footpath or kerb on the tar of any route', () => {
    const raised = triangles.filter(({ height }) => height > 0.09);
    expect(raised.length).toBeGreaterThan(1000);
    expect(raised.filter(({ middle }) => findTar(middle).length > 0)).toEqual([]);
  });

  it('has no lines where two routes cross', () => {
    const isCrossing = (yaws) =>
      yaws.some((yaw) => Math.abs(Math.sin(yaw - yaws[0])) > 0.55);
    const lines = triangles.filter(({ height, isPaint }) => isPaint && height < 0.09);
    expect(lines.length).toBeGreaterThan(1000);
    expect(lines.filter(({ middle }) => isCrossing(findTar(middle)))).toEqual([]);
  });

  describe('the kerbs', () => {
    const { runs, corners } = createEdgeLines(network);
    // Every kerb with the footpath on its right, those of the strips in short pieces.
    const strips = runs.map((run) => {
      const { path, kerbHalfWidth } = routes[run.index];
      const count = Math.ceil(run.to - run.from);
      const line = Array.from({ length: count + 1 }, (_, i) => {
        const along = run.from + ((run.to - run.from) * i) / count;
        return placeBeside(path, along, run.side, kerbHalfWidth);
      });
      return run.side === 1 ? line : line.reverse();
    });
    const lines = [...strips, ...corners.map(({ kerb }) => kerb)];
    const getTurn = ([a, b, c]) => {
      const before = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const after = Math.atan2(c[1] - b[1], c[0] - b[0]);
      return Math.abs(Math.atan2(Math.sin(after - before), Math.cos(after - before)));
    };
    const isNear = (place, [x, z], reach) =>
      Math.hypot(place[0] - x, place[1] - z) < reach;
    const isOnOthers = ([x, z]) =>
      [0, 1, 2, 3].some((i) =>
        network.isOnOthers(x + Math.cos(i * 1.57), z + Math.sin(i * 1.57), 'all')
      );

    it('go on without a loose end', () => {
      const loose = lines.flatMap((line) => [
        ...(lines.some((other) => isNear(other[0], line.at(-1), 0.6))
          ? []
          : [line.at(-1)]),
        ...(lines.some((other) => isNear(other.at(-1), line[0], 0.6)) ? [] : [line[0]])
      ]);
      expect(corners.length).toBeGreaterThan(40);
      expect(corners.filter(({ isOpen }) => isOpen)).toEqual([]);
      // The rest meets the kerbs of the main road and its lanes.
      expect(loose.filter((place) => !isOnOthers(place))).toEqual([]);
    });

    it('have no kink', () => {
      const kinks = corners.flatMap(({ from, to, kerb }) => {
        const before = strips[runs.indexOf(from)]?.at(-2);
        const after = strips[runs.indexOf(to)]?.[1];
        const whole = [before, ...kerb, after].filter(Boolean);
        return whole.slice(2).flatMap((next, i) => {
          const turn = getTurn([whole[i], whole[i + 1], next]);
          return turn > MOST_TURN ? [{ place: whole[i + 1], turn }] : [];
        });
      });
      expect(kinks).toEqual([]);
    });

    it('stand wherever a footpath meets the tar', () => {
      const missing = [];
      const step = 0.4;
      const points = lines.flatMap((line) =>
        line.slice(1).flatMap(([x, z], i) => {
          const [fromX, fromZ] = line[i];
          const count = Math.ceil(Math.hypot(x - fromX, z - fromZ) / step);
          return Array.from({ length: count + 1 }, (_, j) => [
            fromX + ((x - fromX) * j) / count,
            fromZ + ((z - fromZ) * j) / count
          ]);
        })
      );
      for (const { path, junctions } of routes) {
        for (const { from, to } of junctions) {
          const middle = path.at((from + to) / 2);
          const nearby = points.filter((place) =>
            isNear(place, [middle.x, middle.z], 40)
          );
          for (let x = middle.x - 18; x < middle.x + 18; x += step) {
            for (let z = middle.z - 18; z < middle.z + 18; z += step) {
              if (network.getRouteGround(x, z) !== 'footpath') continue;
              const isAtTar = [
                [step, 0],
                [-step, 0],
                [0, step],
                [0, -step]
              ].some(([dx, dz]) => network.getRouteGround(x + dx, z + dz) === 'tar');
              if (!isAtTar || isOnOthers([x, z])) continue;
              if (!nearby.some((place) => isNear(place, [x, z], 2 * step))) {
                missing.push([x, z]);
              }
            }
          }
        }
      }
      expect(missing).toEqual([]);
    });
  });

  it('has all tar at one height', () => {
    const heights = triangles.filter(({ isTar }) => isTar).map(({ height }) => height);
    expect(new Set(heights).size).toBe(1);
  });

  it('has crossings where the big roads meet the streets', () => {
    const armsOf = (id) =>
      findArms(
        routes.find((route) => route.id === id),
        kinds
      );
    expect(armsOf('gholeRoad')[0].startsBig).toBe(true);
    for (const id of ['gholeRoad', 'shiroleRoad', 'modernCollegeRoad', 'shivajiRoad']) {
      expect(armsOf(id).at(-1).endsBig, id).toBe(true);
    }
    expect(armsOf('vazePath').some((arm) => arm.startsBig || arm.endsBig)).toBe(false);
  });
});
