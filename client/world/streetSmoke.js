import * as THREE from 'three';
import { SMOKE } from '../../shared/config.js';
import { createExhaustSmoke } from '../rickshaw/exhaustSmoke.js';
import { createSmokeView } from '../rickshaw/smokeView.js';
import { createBlackSmoke } from './blackSmoke.js';

// All smoke on the street: that of the engine of the player's auto, and the black smoke of all bikes.
export function createStreetSmoke() {
  const exhaust = createExhaustSmoke();
  const black = createBlackSmoke();
  const views = [
    createSmokeView(exhaust.puffs),
    createSmokeView(black.puffs, SMOKE.puffs.most)
  ];
  const group = new THREE.Group().add(...views.map(({ mesh }) => mesh));

  // Call once per frame with how the player's vehicle is drawn, how hard its engine coughs while it is being started, and
  // whether it `isSmoking` at all.
  function update(state, dt, { cranking, isSmoking }) {
    if (isSmoking) exhaust.update(state, dt, cranking);
    // Lets the old smoke drift off without making any more.
    else exhaust.update({ ...state, speed: 0 }, dt);
    black.update(dt);
    for (const view of views) view.update();
  }

  return { group, update, addCloud: black.addCloud, addWisps: black.addWisps };
}
