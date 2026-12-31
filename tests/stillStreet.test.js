import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { box, createInstances, mergeColoured } from '../client/geometry.js';
import { createNearbyOnly } from '../client/world/street/nearbyOnly.js';
import { gatherStillThings } from '../client/world/street/stillStreet.js';
import { enableShadows } from '../client/world/sun.js';
import { weatherMaterial } from '../client/world/weathering.js';

const plain = (options) => new THREE.MeshStandardMaterial(options);
const cube = (x, z) => box(1, 1, 1, x, 0.5, z);

// Gathers some meshes that stand in one group. Returns the group, the street and all meshes of the street.
async function gather(...objects) {
  const group = new THREE.Group().add(...objects);
  enableShadows(group);
  const street = await gatherStillThings([group]);
  const drawn = [];
  street.traverse((object) => object.isMesh && drawn.push(object));
  return { group, street, drawn };
}

const countPoints = ({ geometry }) => geometry.attributes.position.count;

function lookFrom(street, x, z) {
  const camera = new THREE.PerspectiveCamera(48, 2, 0.3, 320);
  camera.position.set(x, 3, z);
  camera.updateMatrixWorld();
  street.update(camera);
}

describe('gatherStillThings', () => {
  it('draws plain things of any colour that stand together in one mesh', async () => {
    const { group, drawn } = await gather(
      new THREE.Mesh(cube(5, 5), plain({ color: 0xff0000, roughness: 0.4 })),
      new THREE.Mesh(
        cube(8, 5),
        weatherMaterial(plain({ color: 0x00ff00 }), { grime: 0.6 })
      ),
      mergeColoured({ blue: 0x0000ff }, [{ blue: [cube(11, 5)] }])
    );
    expect(group.children).toHaveLength(0);
    expect(drawn).toHaveLength(1);
    const { color, finish, pointWear } = drawn[0].geometry.attributes;
    expect(countPoints(drawn[0])).toBe(3 * 36);
    expect([color.getX(0), color.getY(36), color.getZ(72)]).toEqual([1, 1, 1]);
    expect(finish.getX(0)).toBeCloseTo(0.4, 2);
    expect(pointWear.getX(0)).toBe(0);
    expect(pointWear.getX(36)).toBeCloseTo(0.6, 2);
  });

  it('puts copies in their places and splits them by square', async () => {
    const model = mergeColoured({ post: 0x555555 }, [{ post: [cube(0, 0)] }]);
    const places = [
      { x: 10, z: 10, yaw: Math.PI / 2 },
      { x: 1000, z: 10 }
    ];
    const { drawn } = await gather(createInstances(model, places));
    expect(drawn).toHaveLength(2);
    const middles = drawn.map(({ geometry }) =>
      Math.round(geometry.boundingSphere.center.x)
    );
    expect(middles.sort((a, b) => a - b)).toEqual([10, 1000]);
  });

  it('leaves alone what needs a material of its own', async () => {
    const lamp = plain({ emissive: 0xffffff });
    const { group, drawn } = await gather(
      new THREE.Mesh(cube(5, 5), lamp),
      new THREE.Mesh(cube(5, 5), plain({ transparent: true })),
      new THREE.Mesh(cube(5, 5), new THREE.MeshBasicMaterial())
    );
    expect(group.children).toHaveLength(2);
    expect(drawn.map(({ material }) => material)).toEqual([lamp]);
  });

  it('hides squares that are out of view, and small things that are far away', async () => {
    const small = createNearbyOnly([new THREE.Mesh(cube(10, 10), plain())], 45);
    const { street, drawn } = await gather(small, new THREE.Mesh(cube(12, 10), plain()));
    expect(drawn).toHaveLength(2);
    const countShown = () => {
      let count = 0;
      street.traverseVisible(({ isMesh }) => (count += isMesh ? 1 : 0));
      return count;
    };
    lookFrom(street, 10, 40);
    expect(countShown()).toBe(2);
    lookFrom(street, 10, 150);
    expect(countShown()).toBe(1);
    // It is behind the camera now.
    lookFrom(street, 10, -200);
    expect(countShown()).toBe(0);
  });
});
