import { createDrum } from './shapes.js';

const PLACE = 0.44;
const BOLTS = 7;

// Round lid on top of the tank with a ring of bolts and the flap of its lock. `tank` is the surface.
export function createFillerCap(tank, segments = 32) {
  const [, top, z] = tank(0, PLACE);
  // Drums lie along x, so they are turned to stand on the tank.
  const place = (geometry, right = 0, back = 0) =>
    geometry
      .rotateZ(Math.PI / 2)
      .translate(right, 0, back)
      .translate(0, top, z);
  const bolts = Array.from({ length: BOLTS }, (_, i) => {
    const angle = (i / BOLTS) * Math.PI * 2;
    return place(
      createDrum(0.0032, 0.006, 0.0085, 6),
      Math.sin(angle) * 0.045,
      Math.cos(angle) * 0.045
    );
  });
  return {
    metalDark: [place(createDrum(0.054, -0.02, 0.0045, segments, 0.002))],
    gloss: [place(createDrum(0.036, 0, 0.0085, segments - 4, 0.002))],
    black: [place(createDrum(0.02, 0, 0.0135, 6, 0.002), 0, 0.004)],
    steel: bolts
  };
}
