import * as THREE from 'three';
import { createGlowPoints } from '../world/glowPoints.js';
import { HEADLAMP } from './measures.js';

const COLOUR = 0xffe8bd;
const BEAM = { strength: 100, reach: 42, angle: 0.46, softness: 0.9, decay: 1.4, y: 1.4 };
// Metres ahead at which the middle of the beam meets the road.
const AIM = 12;

// Glow of the headlamp, and its light on the road if `hasBeam`, for when it gets dark. Goes with the
// handlebar.
export function createHeadlamp(hasBeam) {
  const group = new THREE.Group();
  const glow = createGlowPoints({ count: 1, colour: COLOUR, size: 0.95 });
  group.add(glow.points);
  const beam = new THREE.SpotLight(
    COLOUR,
    0,
    BEAM.reach,
    BEAM.angle,
    BEAM.softness,
    BEAM.decay
  );
  beam.target.position.set(0, 0, -AIM);
  if (hasBeam) group.add(beam, beam.target);

  // Where the lamp is on the bike, as { y, z }.
  function setPlace({ y, z }) {
    glow.points.position.set(0, y, z);
    beam.position.set(0, BEAM.y, z);
  }

  // From 0 by day to 1 at night. The beam stays among the lights by day, without strength: another
  // number of lights makes three.js build every shader again, which stops the picture for seconds.
  function setNightfall(amount) {
    glow.points.visible = amount > 0;
    beam.intensity = BEAM.strength * amount;
    glow.setStrength(amount);
  }

  glow.show([{ x: 0, y: 0, z: 0 }]);
  setPlace(HEADLAMP);
  setNightfall(0);
  return { group, setPlace, setNightfall };
}
