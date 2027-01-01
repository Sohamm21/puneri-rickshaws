import * as THREE from 'three';
import { createGlowPoints } from '../world/glowPoints.js';
import { createLampReader, setHeadlampBeam } from '../world/upperBeams.js';
import { HEADLIGHT } from './front.js';

const LAMPS = [-1, 1].map((side) => ({
  x: side * HEADLIGHT.x,
  y: HEADLIGHT.y,
  z: HEADLIGHT.z
}));
// The beam starts higher than the lamp, because from so low it would hardly light the road.
const BEAM_HEIGHT = 1.5;
const COLOUR = 0xffe2ac;
// `aim` is how many metres ahead its middle meets the road.
const BEAM = { strength: 110, reach: 42, angle: 0.5, softness: 0.9, decay: 1.4, aim: 11 };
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
  const glow = createGlowPoints({ count: LAMPS.length, colour: COLOUR, size: GLOW_SIZE });
  glow.show(LAMPS);
  const group = new THREE.Group();
  group.add(beam, beam.target, glow.points);
  let nightfall = 0;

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

  setNightfall(0);
  return { group, setNightfall, setUpperBeam, getLamps: createLampReader(group, LAMPS) };
}
