import { VEHICLE_LIGHTS } from '../../shared/config.js';
import { createBrakeLight } from '../../shared/traffic/brakeLight.js';
import { createGlowPoints } from './glowPoints.js';

const { tail: TAIL, own: OWN } = VEHICLE_LIGHTS;

// The glow of the tail lamps of the player's own vehicle at `lamps`, a list of { x, y, z } on the model, when
// it gets dark. Brighter while it brakes or stands. Add `points` to what the lamps are fixed to.
export function createTailGlow(lamps) {
  const glow = createGlowPoints({
    count: lamps.length,
    colour: TAIL.brakeColour,
    size: OWN.size,
    isHalo: true,
    isAdded: true
  });
  glow.show(lamps);
  const readBrake = createBrakeLight();
  let nightfall = 0;

  // From 0 by day to 1 at night.
  function setNightfall(amount) {
    nightfall = amount;
    glow.points.visible = amount > 0;
  }

  function update(speed, dt) {
    const isBraking = readBrake(speed, dt);
    glow.setStrength(nightfall * (isBraking ? OWN.braking : OWN.driving));
  }

  setNightfall(0);
  return { points: glow.points, setNightfall, update };
}
