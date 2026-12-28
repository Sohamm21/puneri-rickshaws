import * as THREE from 'three';
import { PEOPLE } from '../../../shared/config.js';
import { getPotholeDepth } from '../../../shared/street/potholes.js';
import { getBreakerHeight } from '../../../shared/street/speedBreakers.js';
import {
  getAirHeight,
  getLooseness,
  getRestingHeight,
  STANDING_CENTRE
} from '../../../shared/people/fallenPerson.js';
import { createRouteWalkers } from '../routes/walkers.js';
import { findGround, followGround } from './groundContact.js';
import { createPedestrians } from './pedestrians.js';
import { createPersonModel, PERSON_KINDS } from './personModel.js';
import { createVariants, pickVariant } from './variants.js';

// Cotton that has been washed and sunned many times.
const CLOTHES_COLOURS = [
  0xc6c0b2, 0x7c8d9c, 0x2f3b4c, 0x6b3a37, 0x65664a, 0x85837c, 0x9c7f4e, 0xa07c76,
  0x41594d, 0x5a4456, 0x3a3b3e, 0xa9b0ad
].map((value) => new THREE.Color(value));
const UP = new THREE.Vector3(0, 1, 0);
// Metres, for someone whose `height` is 1.
const MODEL_HEIGHT = 1.7;
// Metres that somebody and most of their shadow stretch from their middle, when the sun is low.
const PERSON_REACH = 6;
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
const viewMatrix = new THREE.Matrix4();
const view = new THREE.Frustum();
const bounds = new THREE.Sphere(new THREE.Vector3(), PERSON_REACH);

// What the camera can see.
function getView(camera) {
  viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  return view.setFromProjectionMatrix(viewMatrix);
}

// Whether somebody who stands at x, y, z, or their shadow, may be in the picture.
function isInView(seen, x, y, z) {
  bounds.center.set(x, y, z);
  return seen.intersectsSphere(bounds);
}

// Holds the meshes of the people, and calls `onDraw` with the camera before they are drawn. It
// passes for a THREE.LOD, and is no THREE.Group, for the reasons given in detailedInstances.js.
class CrowdGroup extends THREE.Object3D {
  constructor(meshes, onDraw) {
    super();
    this.isLOD = true;
    this.autoUpdate = true;
    this.update = onDraw;
    this.add(...meshes);
  }
}

// The colour of the clothes of somebody with a look of personLook.js.
export function getClothesColour({ shirt, shade }) {
  return shirt ?? CLOTHES_COLOURS[Math.floor(shade * CLOTHES_COLOURS.length)];
}

// Turns a falling person about the middle of their body, over towards where they were thrown.
// `slope` is how much the ground raises their head. `position` and `rotation` are changed.
export function applyFall(fall, member, slope, position, rotation) {
  const { direction } = fall;
  const lean = fall.lean - slope * Math.sin(fall.lean);
  toppleAxis.set(direction.z, 0, -direction.x);
  rotation.premultiply(topple.setFromAxisAngle(toppleAxis, lean));
  feet.set(0, -STANDING_CENTRE * member.height, 0).applyQuaternion(rotation);
  position.y += getAirHeight(fall) + getRestingHeight(fall.lean, member);
  position.add(feet);
}

// One mesh for everybody who shares a model. Each frame it holds only the people whose distance
// from the viewer is between `from` and `to`, and who are in the view `seen` if that is given.
// There is room for `spare` people who are added to `members` later.
export function createCrowd(kind, members, { isDetailed, from, to, spare = 0 }) {
  const capacity = members.length + spare;
  const { geometry, material, shadowMaterial } = createPersonModel(kind, { isDetailed });
  const gaits = createInstanceAttribute(capacity, 4);
  const clothes = createInstanceAttribute(capacity, 3);
  const looks = createInstanceAttribute(capacity, 2);
  const loose = createInstanceAttribute(capacity, 4);
  const hands = createInstanceAttribute(capacity, 1);
  geometry.setAttribute('gait', gaits);
  geometry.setAttribute('look', looks);
  geometry.setAttribute('clothes', clothes);
  geometry.setAttribute('loose', loose);
  geometry.setAttribute('hand', hands);

  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.customDepthMaterial = shadowMaterial;
  // They move, so a fixed bounding box would hide people who are on screen.
  mesh.frustumCulled = false;
  mesh.count = 0;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  function update({ x: viewerX, z: viewerZ }, seen = null) {
    let count = 0;
    for (const { person: member, getPlacement } of members) {
      if (count === capacity) break;
      const { x, y = 0, z, yaw, slope = 0, fall, visibility = 1 } = getPlacement(member);
      if (visibility === 0) continue;
      const away = Math.hypot(x - viewerX, z - viewerZ);
      if (away < from || away >= to) continue;
      if (seen && !isInView(seen, x, y, z)) continue;
      position.set(x, y, z);
      rotation.setFromAxisAngle(UP, yaw);
      if (fall) applyFall(fall, member, slope, position, rotation);
      const { limp, flail } = fall ? getLooseness(fall) : { limp: 0, flail: 0 };
      loose.setXYZW(count, limp, fall?.pose ?? 0, flail, visibility);
      scale.set(member.build, member.height, member.build);
      mesh.setMatrixAt(count, matrix.compose(position, rotation, scale));
      gaits.setXYZW(
        count,
        // Large numbers lose too much precision on the graphics card.
        member.stride % (Math.PI * 2),
        member.pace,
        member.isOnPhone && !fall ? 1 : 0,
        member.run
      );
      hands.setX(count, member.hand ?? 0);
      looks.setXY(count, member.pattern, member.skinTone);
      getClothesColour(member).toArray(clothes.array, count * 3);
      count++;
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    gaits.needsUpdate = true;
    clothes.needsUpdate = true;
    looks.needsUpdate = true;
    loose.needsUpdate = true;
    hands.needsUpdate = true;
  }

  return { mesh, update };
}

// Everybody on foot. `roadCrossers` are those who cross the road, from shared/people/roadCrossers.js
// or network/crosserSource.js. `onWalkerKnockdown` is called when the player on this page knocks over
// somebody on the footpath of a route.
export function createPeople(
  map,
  buildings,
  roadCrossers,
  { onWalkerKnockdown = () => {} } = {}
) {
  const { potholes, speedBreakers, surfaceHeightAt } = map;
  const walkers = createPedestrians(map, buildings);
  const routeWalkers = createRouteWalkers(map, { onKnockdown: onWalkerKnockdown });

  // Crossers step up onto the footpath. Everyone else stays on level ground.
  function getCrosserPlacement(crosser) {
    const place = roadCrossers.getPlacement(crosser);
    const { height: y, slope } = crosser.ground ?? findGround(getGroundHeight, place);
    return { ...place, y, slope };
  }

  // Walkers of the routes stay on level ground too, unless they were thrown off the footpath.
  function getRouteWalkerPlacement(walker) {
    const { place, ground } = walker;
    if (!place.fall) return place;
    const { height: y, slope } = ground ?? findGround(getGroundHeight, place);
    return { ...place, y, slope };
  }

  function getGroundHeight(x, z) {
    return (
      surfaceHeightAt(x, z) -
      getPotholeDepth(potholes, x, z) +
      getBreakerHeight(speedBreakers, x, z)
    );
  }

  // Keeps every crosser's feet, or whole body after a fall, on the ground.
  function updateGround(dt) {
    for (const walker of routeWalkers.fallen) {
      const found = findGround(getGroundHeight, walker.place);
      walker.ground = followGround(walker.ground, found, dt);
    }
    for (const crosser of roadCrossers.crossers) {
      const found = findGround(getGroundHeight, roadCrossers.getPlacement(crosser));
      crosser.ground = followGround(crosser.ground, found, dt);
    }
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
  // Everybody who shares a model. Those of the routes join their list only while they are near, so
  // that the rest of the network costs nothing.
  const casts = createVariants(PERSON_KINDS, everyone, (kind, members) => ({
    members,
    ownCount: members.length,
    crowds: DETAIL_LEVELS.map((level) =>
      createCrowd(kind, members, { ...level, spare: PEOPLE.routes.mostPerModel })
    )
  }));
  const crowds = casts.flatMap((cast) => cast.crowds);
  const routeMembers = new Map(
    routeWalkers.walkers.map((person) => [
      person,
      { person, getPlacement: getRouteWalkerPlacement, variant: person.look }
    ])
  );
  let viewer = { x: 0, z: 0 };
  const group = new CrowdGroup(
    crowds.map(({ mesh }) => mesh),
    (camera) => {
      const seen = getView(camera);
      for (const crowd of crowds) crowd.update(viewer, seen);
    }
  );

  // Puts the walkers of the routes who are near on the lists of those who are drawn.
  function showNearWalkers() {
    for (const { members, ownCount } of casts) members.length = ownCount;
    for (const walker of routeWalkers.near) {
      pickVariant(casts, walker.look).members.push(routeMembers.get(walker));
    }
  }

  // Everybody who can be near the player.
  function getPresent() {
    return casts.flatMap(({ members }) => members);
  }

  // Moves everyone on by one frame. `rickshaw` is the driving state of the player on this screen.
  function update(rickshaw, dt, vehicles) {
    walkers.update(dt);
    routeWalkers.update(rickshaw, dt);
    showNearWalkers();
    roadCrossers.update([rickshaw], dt, vehicles);
    updateGround(dt);
    viewer = rickshaw;
  }

  // Everyone within `reach` metres of a place, also those who fell, as { person, place }.
  function getPlacesNear({ x, z }, reach) {
    return getPresent()
      .map(({ person, getPlacement }) => ({ person, place: getPlacement(person) }))
      .filter(({ place }) => Math.hypot(place.x - x, place.z - z) < reach);
  }

  // Everyone on their feet within `reach` metres of a place, and how high their head is.
  function getPeopleNear({ x, z }, reach) {
    const near = [];
    for (const { person, variant, getPlacement } of getPresent()) {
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

  // Lets everyone in front of a rickshaw, given as a driving state, hear its horn.
  function honk(rickshaw) {
    roadCrossers.honk(rickshaw);
    routeWalkers.honk(rickshaw);
  }

  // Everyone lying where a wheel could go over them.
  function getPeopleOnRoad() {
    return [...roadCrossers.getPeopleOnRoad(), ...routeWalkers.getPeopleOnRoad()];
  }

  return {
    group,
    update,
    honk,
    getPlacesNear,
    getPeopleNear,
    getPeopleOnRoad,
    getPeopleInTraffic: roadCrossers.getPeopleInTraffic
  };
}
