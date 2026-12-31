import { Frustum, Group, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createStreet } from '../client/world/street/index.js';
import {
  createInfillBuildings,
  findFrontage,
  placeFamousShops,
  placeOrdinaryShops
} from '../client/world/street/frontages.js';
import { createLeafTexture } from '../client/world/street/leafTextures.js';
import { createLandmarks } from '../client/world/street/landmarks.js';
import { createLaneBuildings } from '../client/world/street/laneScenery.js';
import { isNearLane } from '../shared/street/lanes.js';
import { isInsideOutline } from '../shared/street/outlines.js';
import { createTrafficView } from '../client/world/traffic/trafficView.js';
import { getMapModels } from '../client/maps/index.js';
import { loadMap } from '../shared/maps/index.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const MAX_TRIANGLES_IN_VIEW = 410_000;
const VIEW_DISTANCE = 320;

// Node has no canvas, so drawing calls on textures are ignored.
function createFakeCanvas() {
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get: () => () => gradient, set: () => true });
  return { getContext: () => context };
}

// Counts only what the camera would draw, because each stretch of street is its own mesh.
function countTrianglesInView(group, { x, z, yaw }) {
  const camera = new PerspectiveCamera(48, 2, 0.3, VIEW_DISTANCE);
  camera.position.set(x, 3.4, z);
  camera.rotation.y = yaw;
  camera.updateMatrixWorld();
  const view = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  );
  let triangles = 0;
  group.updateMatrixWorld();
  // Picks what is in view and how detailed it is, which the renderer would normally do.
  group.traverse((object) => object.isLOD && object.update(camera));
  group.traverseVisible((object) => {
    const { isMesh, geometry, count = 1, frustumCulled } = object;
    if (!isMesh || (frustumCulled && !view.intersectsObject(object))) return;
    const corners = geometry.index?.count ?? geometry.attributes.position.count;
    triangles += (corners / 3) * count;
  });
  return triangles;
}

describe('street', () => {
  const map = loadMap();

  beforeAll(() => vi.stubGlobal('document', { createElement: createFakeCanvas }));
  afterAll(() => vi.unstubAllGlobals());

  it('stays within the triangle budget for phones all along the road', async () => {
    const street = await createStreet(map);
    const traffic = createTraffic(map.road);
    const trafficView = await createTrafficView(traffic, map.surfaceHeightAt);
    const everything = new Group().add(street.group, trafficView.group);
    for (let distance = map.road.start; distance < map.road.end; distance += 20) {
      const viewer = map.road.at(distance);
      street.update(viewer, 0.1);
      traffic.update(0.1);
      trafficView.update(1, 0.1);
      const triangles = countTrianglesInView(everything, viewer);
      expect(triangles).toBeGreaterThan(10_000);
      expect(triangles).toBeLessThan(MAX_TRIANGLES_IN_VIEW);
    }
  });

  it('keeps the modelled famous places off the footpath and the lanes', () => {
    const famous = placeFamousShops(map.buildings, map);
    const { group } = createLandmarks(
      famous,
      getMapModels(map.id).landmarks,
      map.road,
      createLeafTexture()
    );
    const modelled = famous.filter(({ hasOwnBuilding }) => hasOwnBuilding);
    expect(group.children).toHaveLength(modelled.length);
    group.updateMatrixWorld(true);
    const corner = new Vector3();
    group.traverse(({ isMesh, geometry, matrixWorld }) => {
      if (!isMesh) return;
      const { position } = geometry.attributes;
      for (let i = 0; i < position.count; i += 7) {
        corner.fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
        // Signs and roofs may hang over people's heads.
        if (corner.y > 2.4) continue;
        const { offset } = map.road.nearest(corner.x, corner.z);
        expect(Math.abs(offset)).toBeGreaterThan(10.3);
        expect(isNearLane(map.lanes, corner.x, corner.z, 0)).toBe(false);
      }
    });
  });

  it('turns every shop to face the road, outside the drivable area', () => {
    const famous = placeFamousShops(map.buildings, map);
    const ordinary = placeOrdinaryShops(map.buildings, map, famous);
    expect(ordinary.length).toBeGreaterThan(40);
    for (const { x, z, yaw, distance } of [...famous, ...ordinary]) {
      const centre = map.road.at(distance);
      const facing = Math.sin(yaw) * (centre.x - x) + Math.cos(yaw) * (centre.z - z);
      expect(facing).toBeGreaterThan(0);
      expect(Math.abs(map.road.nearest(x, z).offset)).toBeGreaterThan(9);
    }
  });

  it('keeps every building off the open lanes', () => {
    const front = [...map.buildings, ...createInfillBuildings(map)];
    const buildings = [...front, ...createLaneBuildings(map.lanes, front, map.network)];
    for (const { path, end, halfWidth } of map.lanes) {
      for (let along = 0; along < (end ?? path.length); along += 2) {
        for (const offset of [-halfWidth, 0, halfWidth].map((edge) => edge * 0.98)) {
          const { x, z } = path.at(along, offset);
          const isBlocked = buildings.some(({ outline }) =>
            isInsideOutline(outline, x, z)
          );
          expect(isBlocked).toBe(false);
        }
      }
    }
  });

  it('finds the nearest wall beside the road', () => {
    const outline = [
      [12, -20],
      [20, -20],
      [20, -40],
      [12, -40]
    ];
    const road = { at: (distance, offset) => ({ x: offset, z: -distance }) };
    const frontage = findFrontage([{ outline }], road, 'east', 30);
    expect(frontage.along).toBeCloseTo(3);
    expect(findFrontage([{ outline }], road, 'west', 30)).toBeNull();
  });
});
