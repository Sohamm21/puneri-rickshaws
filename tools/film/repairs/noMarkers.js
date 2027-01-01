import * as THREE from 'three';

// The signs that the game puts above passengers and at their destination help players, and have no place in a film.
const createNothing = () => ({
  group: new THREE.Group(),
  update() {},
  show() {},
  setVisible() {}
});

export const createFareMarkers = createNothing;
export const createDestinationMarker = createNothing;
