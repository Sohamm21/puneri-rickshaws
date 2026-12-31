import * as THREE from 'three';
import { clamp } from '../../shared/math.js';
import { getCrossfall } from '../../shared/street/roadSurface.js';
import { SCOOTER_FOOTPRINT } from '../../shared/street/scooterParking.js';
import { createPatchMaterial, DRAPED_LIFT } from './contactShadow.js';
import { describePerson, listFixedThings } from './lampCasters.js';
import { getScooterFootprint } from './scooterBody.js';

// How dark a patch is in the middle, from 0 to 1.
const STRENGTH = 0.85;
// A patch is this much larger than what stands on it, and wider by so many metres, because it fades outwards.
const SPREAD = { share: 1.35, metres: 0.6 };
// Metres from the player to where the patches below moving things end. They grow over the last part of the way.
const REACH = { full: 32, end: 45 };
const MOST_MOVING = 256;
// Things that hang higher than this, in metres, leave no patch.
const HIGHEST_BOTTOM = 0.35;
// Half the width in metres from which a patch has to lean with the road.
const WIDE = 0.5;
// Kinds of vehicles with a patch in their own models.
const WITH_OWN_PATCH = ['car'];

const holder = new THREE.Object3D();
holder.rotation.order = 'YXZ';

// Up to `most` soft dark patches in one draw call. `put` lays number `index` below a thing { x, z, yaw, halfWidth,
// halfLength }, with `size` from 0 for none to 1, and `setCount` says how many there are.
function createPatches(material, geometry, most, surfaceHeightAt) {
  const mesh = new THREE.InstancedMesh(geometry, material, most);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // They lie all along the street.
  mesh.frustumCulled = false;

  function put(index, thing, size = 1) {
    const { x, z, yaw, halfWidth, halfLength } = thing;
    const grow = (half) => (2 * half * SPREAD.share + SPREAD.metres) * size;
    const lean = halfWidth > WIDE ? getCrossfall(surfaceHeightAt, thing, halfWidth) : 0;
    holder.position.set(x, surfaceHeightAt(x, z) + DRAPED_LIFT, z);
    holder.rotation.set(0, yaw, lean);
    holder.scale.set(grow(halfWidth), 1, grow(halfLength));
    holder.updateMatrix();
    mesh.setMatrixAt(index, holder.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  function setCount(count) {
    mesh.count = count;
    mesh.visible = count > 0;
  }

  return { mesh, put, setCount };
}

// Soft dark patches below everything on the street, for when the sun and the street lamps throw no shadows. Without
// them everybody would seem to float. Two draw calls: one for what stands still and one for what moves. Takes and
// returns the same as streetShadows.js.
export function createSoftShadows({ map, traffic, accidents, scooters, getPlacesNear }) {
  const { surfaceHeightAt } = map;
  const material = createPatchMaterial(STRENGTH);
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  // The scooters come first, so that each keeps its number.
  const things = [
    ...scooters.map((scooter) => ({ ...scooter, ...SCOOTER_FOOTPRINT })),
    ...listFixedThings(map).filter(({ bottom = 0 }) => bottom < HIGHEST_BOTTOM)
  ];
  const still = createPatches(material, geometry, things.length, surfaceHeightAt);
  things.forEach((thing, i) => still.put(i, thing));
  still.setCount(things.length);
  const moving = createPatches(material, geometry, MOST_MOVING, surfaceHeightAt);
  moving.setCount(0);

  function moveScooter({ index, position, rotation }) {
    still.put(index, getScooterFootprint({ position, rotation }));
  }

  // Everything that moves, or may.
  function listMoving(viewer, progress, people) {
    const vehicles = traffic.vehicles
      .filter(({ kind, isAway }) => !isAway && !WITH_OWN_PATCH.includes(kind))
      .map((vehicle) => {
        const { x, z, yaw } = traffic.getPlacement(vehicle, progress);
        const { halfWidth, halfLength } = vehicle;
        return { x, z, yaw, halfWidth, halfLength };
      });
    const riders = accidents.riders.riders.map((person) => ({
      person,
      place: accidents.riders.getPlacement(person)
    }));
    const bodies = [...getPlacesNear(viewer, REACH.end), ...riders, ...people]
      .filter(({ place }) => (place.visibility ?? 1) > 0)
      .map(({ person, place }) => describePerson(person, place, 0));
    const fallen = accidents.scooters
      .getPlaces(progress)
      .map(({ position, rotation, visibility: strength }) => ({
        ...getScooterFootprint({ position, rotation }),
        strength
      }));
    return [...vehicles, ...bodies, ...fallen];
  }

  function update({ viewer, progress, people }) {
    let count = 0;
    for (const thing of listMoving(viewer, progress, people)) {
      const distance = Math.hypot(thing.x - viewer.x, thing.z - viewer.z);
      const nearness = clamp((REACH.end - distance) / (REACH.end - REACH.full), 0, 1);
      const size = nearness * (thing.strength ?? 1);
      if (size === 0 || count === MOST_MOVING) continue;
      moving.put(count, thing, size);
      count++;
    }
    moving.setCount(count);
  }

  return {
    group: new THREE.Group().add(still.mesh, moving.mesh),
    update,
    moveScooter,
    // The patch of a car is a part of its model.
    moveCars() {}
  };
}
