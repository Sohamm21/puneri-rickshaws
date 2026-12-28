import * as THREE from 'three';
import { createGlowPoints } from '../world/glowPoints.js';
import { HEADLIGHT } from './front.js';

const LAMPS = [-1, 1].map((side) => ({
  x: side * HEADLIGHT.x,
  y: HEADLIGHT.y,
  z: HEADLIGHT.z
}));
// The beam starts higher than the lamp, because from so low it would hardly light the road.
const BEAM_HEIGHT = 1.5;
const COLOUR = 0xffe2ac;
const BEAM = { strength: 110, reach: 42, angle: 0.5, softness: 0.9, decay: 1.4 };
// Metres ahead at which the middle of the beam meets the road.
const AIM = 11;
const GLOW_SIZE = 1.1;

// Glow of both headlights for when it gets dark. One beam lights the road for the two of them,
// because every extra light slows down the whole picture. Add `group` to the rickshaw.
export function createHeadlight() {
  const beam = new THREE.SpotLight(
    COLOUR,
    0,
    BEAM.reach,
    BEAM.angle,
    BEAM.softness,
    BEAM.decay
  );
  beam.position.set(0, BEAM_HEIGHT, HEADLIGHT.z);
  beam.target.position.set(0, 0, -AIM);
  const glow = createGlowPoints({ count: LAMPS.length, colour: COLOUR, size: GLOW_SIZE });
  glow.show(LAMPS);
  const group = new THREE.Group();
  group.add(beam, beam.target, glow.points);

  // From 0 by day to 1 at night. The beam stays among the lights by day, without strength: another
  // number of lights makes three.js build every shader again, which stops the picture for seconds.
  function setNightfall(amount) {
    glow.points.visible = amount > 0;
    beam.intensity = BEAM.strength * amount;
    glow.setStrength(amount);
  }

  setNightfall(0);
  return { group, setNightfall };
}
