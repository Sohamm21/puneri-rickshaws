import * as THREE from 'three';
import { createLampCasters } from './lampCasters.js';
import { removeLampShade } from './lampLight.js';
import { createLampShadows } from './lampShadows.js';
import { createSoftShadows } from './softShadows.js';

// The shadows in the light of the street lamps. The sun throws its own, see sun.js.
function createLitShadows({
  map,
  renderer,
  traffic,
  accidents,
  lampHeads,
  getPlacesNear
}) {
  const casters = createLampCasters(map, traffic, accidents, getPlacesNear);
  const shadows = createLampShadows(lampHeads, casters.getFixed());
  return {
    update({ camera, viewer, progress }) {
      shadows.update(renderer, camera, (place, reach) =>
        casters.getMovingNear(place, reach, viewer, progress)
      );
    },
    moveScooter: casters.moveScooter,
    moveCars(moved) {
      if (casters.moveCars(moved)) shadows.showFixed(casters.getFixed());
    },
    // They are drawn into the light and not onto the street, so the last ones would stay.
    setVisible(isOn) {
      if (!isOn) removeLampShade();
    }
  };
}

// Soft patches below everything, which are a part of the street.
function createPatches(street, group) {
  const patches = createSoftShadows(street);
  group.add(patches.group);
  return { ...patches, setVisible: (isOn) => (patches.group.visible = isOn) };
}

// What darkens the ground below everything on the street: real shadows, or without them a soft patch. `scooters` are
// all that are parked, by their number, `lampHeads` the street lamps, and `getPlacesNear` is the one from people.js.
//
// Returns { group, setShadows, update, moveScooter, moveCars }. Call `setShadows` first. Each kind is made when it is
// first needed, and only the one that is shown takes time. Call `update` once per frame, before the street is drawn:
// `viewer` is the driving state that is drawn, `progress` of the way between two physics steps, and `people` are those
// who do not belong to the street, as { person, place }. `moveScooter` and `moveCars` take what `getMoved` in
// parkedScooters.js and parkedCars.js lists.
export function createStreetShadows(street) {
  const group = new THREE.Group();
  const kinds = new Map();
  // Where everything is that was hit, for a kind that comes later.
  const movedScooters = new Map();
  const movedCars = new Map();
  let shown = null;

  function createKind(hasShadows) {
    const kind = hasShadows ? createLitShadows(street) : createPatches(street, group);
    for (const scooter of movedScooters.values()) kind.moveScooter(scooter);
    kind.moveCars([...movedCars.values()]);
    kinds.set(hasShadows, kind);
  }

  return {
    group,
    // Changes between real shadows and soft patches.
    setShadows(isOn) {
      if (!kinds.has(isOn)) createKind(isOn);
      if (shown === kinds.get(isOn)) return;
      shown?.setVisible(false);
      shown = kinds.get(isOn);
      shown.setVisible(true);
    },
    update: (view) => shown.update(view),
    moveScooter(scooter) {
      movedScooters.set(scooter.index, scooter);
      for (const kind of kinds.values()) kind.moveScooter(scooter);
    },
    moveCars(moved) {
      for (const car of moved) movedCars.set(car.index, car);
      for (const kind of kinds.values()) kind.moveCars(moved);
    }
  };
}
