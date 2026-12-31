import { Matrix4, Quaternion, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createSoftShadows } from '../client/world/softShadows.js';
import { loadMap } from '../shared/maps/index.js';
import { createTraffic } from '../shared/traffic/traffic.js';

// The picture of a patch needs a page.
vi.mock('../client/canvasTexture.js', () => ({ createCanvasTexture: () => null }));

const map = loadMap();
const { parkedScooters } = map.layout;

// Where the patches of a mesh lie, and how large they are.
function readPatches(mesh) {
  const matrix = new Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, matrix);
    const [position, scale] = [new Vector3(), new Vector3()];
    matrix.decompose(position, new Quaternion(), scale);
    return { position, scale };
  });
}

function create({ traffic = { vehicles: [] }, people = [] } = {}) {
  const shadows = createSoftShadows({
    map,
    traffic,
    accidents: {
      riders: { riders: [], getPlacement: () => null },
      scooters: { getPlaces: () => [] }
    },
    scooters: parkedScooters,
    getPlacesNear: () => people
  });
  const [still, moving] = shadows.group.children;
  return { ...shadows, still, moving };
}

describe('the patches below everything without shadows', () => {
  it('lie on the ground below every parked scooter, and go with it', () => {
    const { still, moveScooter } = create();
    expect(still.count).toBeGreaterThan(parkedScooters.length);
    readPatches(still)
      .slice(0, parkedScooters.length)
      .forEach(({ position: { x, y, z } }, i) => {
        expect(x).toBeCloseTo(parkedScooters[i].x, 3);
        expect(z).toBeCloseTo(parkedScooters[i].z, 3);
        const lift = y - map.surfaceHeightAt(x, z);
        expect(lift).toBeGreaterThan(0);
        expect(lift).toBeLessThan(0.1);
      });
    const { x, z } = parkedScooters[3];
    const position = new Vector3(x + 2, 0, z);
    moveScooter({ index: 3, position, rotation: new Quaternion() });
    const moved = readPatches(still)[3].position;
    expect(Math.abs(moved.x - x - 2)).toBeLessThan(0.3);
  });

  it('are below all near vehicles but cars, which have their own', () => {
    const traffic = createTraffic(map.road);
    const { moving, update } = create({ traffic });
    const others = traffic.vehicles.filter(
      ({ kind, isAway }) => kind !== 'car' && !isAway
    );
    const viewer = traffic.getPlacement(others[0]);
    update({ viewer, progress: 1, people: [] });
    const near = others.filter((vehicle) => {
      const { x, z } = traffic.getPlacement(vehicle, 1);
      return Math.hypot(x - viewer.x, z - viewer.z) < 45;
    });
    expect(moving.count).toBe(near.length);
  });

  it('grow slowly on the way nearer, and go away with somebody who fades out', () => {
    const viewer = map.road.at(map.road.spawn);
    const getSize = (away, visibility = 1) => {
      const place = { x: viewer.x, z: viewer.z + away, yaw: 0, visibility };
      const { moving, update } = create({
        people: [{ person: { height: 1, build: 1 }, place }]
      });
      update({ viewer, progress: 1, people: [] });
      return readPatches(moving)[0]?.scale.x ?? 0;
    };
    let before = getSize(80);
    expect(before).toBe(0);
    for (let away = 80; away > 10; away--) {
      const now = getSize(away);
      expect(now - before).toBeLessThan(0.1);
      before = now;
    }
    expect(before).toBeGreaterThan(0.6);
    expect(getSize(5, 0.3)).toBeCloseTo(before * 0.3);
    expect(getSize(5, 0)).toBe(0);
  });
});
