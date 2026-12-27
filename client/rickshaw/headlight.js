import * as THREE from 'three';
import { createGlowPoints } from '../world/glowPoints.js';

const LAMP = { x: 0, y: 0.74, z: -1.3 };
// The beam starts higher than the lamp, because from so low it would hardly light the road.
const BEAM_HEIGHT = 1.5;
const COLOUR = 0xffe2ac;
const BEAM = { strength: 110, reach: 42, angle: 0.5, softness: 0.9, decay: 1.4 };
// Metres ahead at which the middle of the beam meets the road.
const AIM = 11;
const GLOW_SIZE = 1.5;

// The rickshaw's one headlight, for when it gets dark. Add `group` to the rickshaw.
export function createHeadlight() {
  const beam = new THREE.SpotLight(
    COLOUR,
    0,
    BEAM.reach,
    BEAM.angle,
    BEAM.softness,
    BEAM.decay
  );
  beam.position.set(LAMP.x, BEAM_HEIGHT, LAMP.z);
  beam.target.position.set(0, 0, -AIM);
  const glow = createGlowPoints({ count: 1, colour: COLOUR, size: GLOW_SIZE });
  glow.show([LAMP]);
  const group = new THREE.Group();
  group.add(beam, beam.target, glow.points);

  // A light that is not visible costs nothing, so by day the street is as fast as without it.
  function setNightfall(amount) {
    group.visible = amount > 0;
    beam.intensity = BEAM.strength * amount;
    glow.setStrength(amount);
  }

  setNightfall(0);
  return { group, setNightfall };
}
