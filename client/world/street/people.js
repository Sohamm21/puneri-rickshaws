import * as THREE from 'three';
import { PEOPLE } from '../../../shared/config.js';
import { getLooseness, STANDING_CENTRE } from './fallenPerson.js';
import { createPedestrians } from './pedestrians.js';
import { createRoadCrossers } from './roadCrossers.js';
import { createPersonModel, PERSON_KINDS } from './personModel.js';
import { createVariants, pickVariant } from './variants.js';
import { createWalkingShadowMaterial } from './walkCycle.js';

const CLOTHES_COLOURS = [
  0xb5483f, 0x35618a, 0xd8d3c6, 0x3f7d6d, 0xc58b36, 0x7a4a76, 0x55606b, 0xc77f8c, 0x6f8248
].map((value) => new THREE.Color(value));
const UP = new THREE.Vector3(0, 1, 0);
// Radians of the walk cycle per metre, so feet do not slide.
const STRIDE = 4.2;
// Metres, for someone whose `height` is 1.
const MODEL_HEIGHT = 1.7;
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

const toppleAxis = new THREE.Vector3();
const topple = new THREE.Quaternion();
const feet = new THREE.Vector3();

// Turns a falling person about the middle of their body, over towards where they were thrown.
function applyFall({ height, lean, direction }, bodyHeight, position, rotation) {
  toppleAxis.set(direction.z, 0, -direction.x);
  rotation.premultiply(topple.setFromAxisAngle(toppleAxis, lean));
  feet.set(0, -STANDING_CENTRE * bodyHeight, 0).applyQuaternion(rotation);
  position.y += height;
  position.add(feet);
}

// One mesh for everybody who shares a model. Each frame it holds only the people whose distance
// from the viewer is between `from` and `to`.
function createCrowd(kind, members, { isDetailed, from, to }) {
  const { geometry, material } = createPersonModel(kind, { isDetailed });
  const gaits = createInstanceAttribute(members.length, 3);
  const clothes = createInstanceAttribute(members.length, 3);
  const looks = createInstanceAttribute(members.length, 2);
  const loose = createInstanceAttribute(members.length, 4);
  geometry.setAttribute('gait', gaits);
  geometry.setAttribute('look', looks);
  geometry.setAttribute('clothes', clothes);
  geometry.setAttribute('loose', loose);

  const mesh = new THREE.InstancedMesh(geometry, material, members.length);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.customDepthMaterial = createWalkingShadowMaterial();
  // They move, so a fixed bounding box would hide people who are on screen.
  mesh.frustumCulled = false;
  mesh.count = 0;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  function update({ x: viewerX, z: viewerZ }) {
    let count = 0;
    for (const { person: member, getPlacement } of members) {
      const { x, y = 0, z, yaw, fall, visibility = 1 } = getPlacement(member);
      if (visibility === 0) continue;
      const away = Math.hypot(x - viewerX, z - viewerZ);
      if (away < from || away >= to) continue;
      position.set(x, y, z);
      rotation.setFromAxisAngle(UP, yaw);
      if (fall) applyFall(fall, member.height, position, rotation);
      const { limp, flail } = fall ? getLooseness(fall) : { limp: 0, flail: 0 };
      loose.setXYZW(count, limp, fall?.pose ?? 0, flail, visibility);
      scale.set(member.build, member.height, member.build);
      mesh.setMatrixAt(count, matrix.compose(position, rotation, scale));
      gaits.setXYZ(
        count,
        member.travelled * STRIDE,
        member.pace,
        member.isOnPhone && !fall ? 1 : 0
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
    loose.needsUpdate = true;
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

  function update(rickshaw, dt, vehicles) {
    walkers.update(dt);
    roadCrossers.update(rickshaw, dt, vehicles);
    for (const crowd of crowds) crowd.update(rickshaw);
  }

  // Everyone on their feet within `reach` metres of a place, and how high their head is.
  function getPeopleNear({ x, z }, reach) {
    const near = [];
    for (const { person, variant, getPlacement } of everyone) {
      const place = getPlacement(person);
      if (place.fall || Math.hypot(place.x - x, place.z - z) > reach) continue;
      near.push({
        x: place.x,
        z: place.z,
        yaw: place.yaw,
        height: (place.y ?? 0) + person.height * MODEL_HEIGHT,
        isWoman: Boolean(pickVariant(PERSON_KINDS, variant).isWoman)
      });
    }
    return near;
  }

  const { honk, getPeopleOnRoad, getPeopleInTraffic } = roadCrossers;
  return { group, update, honk, getPeopleNear, getPeopleOnRoad, getPeopleInTraffic };
}
