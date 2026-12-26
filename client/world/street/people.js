import * as THREE from 'three';
import { PEOPLE } from '../../../shared/config.js';
import { createPedestrians } from './pedestrians.js';
import { createRoadCrossers } from './roadCrossers.js';
import { createPersonModel, PERSON_KINDS } from './personModel.js';
import { createVariants } from './variants.js';
import { createWalkingShadowMaterial } from './walkCycle.js';

const CLOTHES_COLOURS = [
  0xb5483f, 0x35618a, 0xd8d3c6, 0x3f7d6d, 0xc58b36, 0x7a4a76, 0x55606b, 0xc77f8c, 0x6f8248
].map((value) => new THREE.Color(value));
const UP = new THREE.Vector3(0, 1, 0);
const SIDEWAYS = new THREE.Vector3(1, 0, 0);
// Half a body's thickness, so someone lying down is on the road and not in it.
const LYING_HEIGHT = 0.14;
// Radians of the walk cycle per metre, so feet do not slide.
const STRIDE = 4.2;
const DETAIL_LEVELS = [
  { isDetailed: true, from: 0, to: PEOPLE.detailDistance },
  { isDetailed: false, from: PEOPLE.detailDistance, to: PEOPLE.viewDistance }
];

function createInstanceAttribute(count, size) {
  const attribute = new THREE.InstancedBufferAttribute(
    new Float32Array(count * size),
    size
  );
  return attribute.setUsage(THREE.DynamicDrawUsage);
}

// One mesh for everybody who shares a model. Each frame it holds only the people whose distance
// from the viewer is between `from` and `to`.
function createCrowd(kind, members, { isDetailed, from, to }) {
  const { geometry, material } = createPersonModel(kind, { isDetailed });
  const gaits = createInstanceAttribute(members.length, 3);
  const clothes = createInstanceAttribute(members.length, 3);
  const looks = createInstanceAttribute(members.length, 2);
  geometry.setAttribute('gait', gaits);
  geometry.setAttribute('look', looks);
  geometry.setAttribute('clothes', clothes);

  const mesh = new THREE.InstancedMesh(geometry, material, members.length);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.customDepthMaterial = createWalkingShadowMaterial();
  // They move, so a fixed bounding box would hide people who are on screen.
  mesh.frustumCulled = false;
  mesh.count = 0;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const fall = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  function update({ x: viewerX, z: viewerZ }) {
    let count = 0;
    for (const { person: member, getPlacement } of members) {
      const { x, y = 0, z, yaw, lean = 0 } = getPlacement(member);
      const away = Math.hypot(x - viewerX, z - viewerZ);
      if (away < from || away >= to) continue;
      position.set(x, y + lean * LYING_HEIGHT, z);
      rotation.setFromAxisAngle(UP, yaw);
      if (lean > 0) {
        rotation.multiply(fall.setFromAxisAngle(SIDEWAYS, (lean * Math.PI) / 2));
      }
      scale.set(member.build, member.height, member.build);
      mesh.setMatrixAt(count, matrix.compose(position, rotation, scale));
      gaits.setXYZ(
        count,
        member.travelled * STRIDE,
        member.pace,
        member.isOnPhone ? 1 : 0
      );
      looks.setXY(count, member.pattern, member.skinTone);
      const colour = Math.floor(member.shade * CLOTHES_COLOURS.length);
      CLOTHES_COLOURS[colour].toArray(clothes.array, count * 3);
      count++;
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    gaits.needsUpdate = true;
    clothes.needsUpdate = true;
    looks.needsUpdate = true;
  }

  return { mesh, update };
}

export function createPeople(map, buildings, onKnockdown) {
  const { road, layout, crossings, surfaceHeightAt } = map;
  const walkers = createPedestrians(road, buildings, layout.openings);
  const roadCrossers = createRoadCrossers(road, layout, crossings, onKnockdown);

  // Crossers step up onto the footpath. Everyone else stays on level ground.
  function getCrosserPlacement(crosser) {
    const place = roadCrossers.getPlacement(crosser);
    return { ...place, y: surfaceHeightAt(place.x, place.z) };
  }

  const everyone = [
    ...walkers.pedestrians.map((person) => ({
      person,
      getPlacement: walkers.getPlacement
    })),
    ...roadCrossers.crossers.map((person) => ({
      person,
      getPlacement: getCrosserPlacement
    }))
  ].map((member) => ({ ...member, variant: member.person.look }));
  const crowds = createVariants(PERSON_KINDS, everyone, (kind, members) =>
    DETAIL_LEVELS.map((level) => createCrowd(kind, members, level))
  ).flat();
  const group = new THREE.Group();
  group.add(...crowds.map(({ mesh }) => mesh));

  function update(rickshaw, dt) {
    walkers.update(dt);
    roadCrossers.update(rickshaw, dt);
    for (const crowd of crowds) crowd.update(rickshaw);
  }

  return { group, update };
}
