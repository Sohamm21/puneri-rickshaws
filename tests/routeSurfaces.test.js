import { describe, expect, it } from 'vitest';
import { createRouteSurfaces } from '../client/world/routes/surfaces.js';
import { findArms } from '../client/world/routes/markings.js';
import { loadMap } from '../shared/maps/index.js';

// Metres that something may reach over the edge of the tar, because it is made of straight pieces.
const TOLERANCE = 0.6;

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
      const isBeside = distance > 0 && distance < path.length;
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
