import { VEHICLE_LIGHTS } from '../../shared/config.js';
import { lerp } from '../../shared/math.js';
import { createGlowPoints } from './glowPoints.js';

const { tail: TAIL, own: OWN } = VEHICLE_LIGHTS;

// The soft red shine round `count` tail lamps that are close to the camera.
export const createTailHalo = (count) =>
  createGlowPoints({
    count,
    colour: TAIL.brakeColour,
    size: OWN.size,
    isHalo: true,
    isAdded: true
  });

// How strong that shine is, by how dark it is from 0 to 1. By day only braking shows.
export const getHaloStrength = (nightfall, isBraking) =>
  isBraking ? lerp(OWN.brakingByDay, OWN.braking, nightfall) : nightfall * OWN.driving;

// The glow of the tail lamps of one vehicle at `lamps`, a list of { x, y, z } on the model: faint when it gets
// dark, and stronger while it brakes. Add `points` to what the lamps are fixed to. The glass is in brakeGlass.js.
export function createTailGlow(lamps) {
  const halo = createTailHalo(lamps.length);
  halo.show(lamps);
  let nightfall = 0;
  let isBraking = false;

  function show() {
    const strength = getHaloStrength(nightfall, isBraking);
    halo.setStrength(strength);
    halo.points.visible = strength > 0;
  }

  // From 0 by day to 1 at night.
  function setNightfall(amount) {
    nightfall = amount;
    show();
  }

  function setBraking(isOn) {
    isBraking = isOn;
    show();
  }

  show();
  return { points: halo.points, setNightfall, setBraking };
}
