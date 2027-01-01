import * as THREE from 'three';
import { createGlowPoints } from '../world/glowPoints.js';
import { createLampReader, setHeadlampBeam } from '../world/upperBeams.js';
import { HEADLAMP } from './measures.js';

const COLOUR = 0xffe8bd;
// `y` is how high it starts, and `aim` how many metres ahead its middle meets the road.
const BEAM = {
  strength: 100,
  reach: 42,
  angle: 0.46,
  softness: 0.9,
  decay: 1.4,
  y: 1.4,
  aim: 12
};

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
  if (hasBeam) group.add(beam, beam.target);
  let nightfall = 0;

  // Where the lamp is on the bike, as { y, z }.
  function setPlace({ y, z }) {
    glow.points.position.set(0, y, z);
    beam.position.set(0, BEAM.y, z);
  }

  // From 0 by day to 1 at night. The beam stays among the lights by day, without strength: another
  // number of lights makes three.js build every shader again, which stops the picture for seconds.
  function setNightfall(amount) {
    nightfall = amount;
    glow.points.visible = amount > 0;
    setUpperBeam(0);
    glow.setStrength(amount);
  }

  // Raises and strengthens the beam, from 0 to 1. The glow of it is in upperBeams.js.
  function setUpperBeam(flash) {
    setHeadlampBeam(beam, BEAM, nightfall, flash);
  }

  glow.show([{ x: 0, y: 0, z: 0 }]);
  setPlace(HEADLAMP);
  setNightfall(0);
  return {
    group,
    setPlace,
    setNightfall,
    setUpperBeam,
    getLamps: createLampReader(group, [glow.points.position])
  };
}
