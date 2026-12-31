// The light of the lamps of a room is worked out once for every point, so it costs nothing while driving.

// The share of a lamp's light that comes back from walls and tables, whatever way a surface faces.
const BOUNCED = 0.34;
// Metres from a lamp at which its light stops getting much brighter, squared.
const SOFTNESS = 0.55;

// Returns what gives the light [red, green, blue] on a surface at `point` that faces along `normal`, both { x, y, z }.
// Each lamp is { x, y, z, colour, power }.
export function createLampLight(lamps) {
  return (point, normal) => {
    const light = [0, 0, 0];
    for (const { x, y, z, colour, power } of lamps) {
      const [dx, dy, dz] = [x - point.x, y - point.y, z - point.z];
      const squared = dx * dx + dy * dy + dz * dz;
      const facing =
        (dx * normal.x + dy * normal.y + dz * normal.z) / Math.sqrt(squared + 0.001);
      const amount =
        (power * (BOUNCED + (1 - BOUNCED) * Math.max(0, facing))) / (SOFTNESS + squared);
      for (let i = 0; i < 3; i++) light[i] += colour[i] * amount;
    }
    return light;
  };
}

// The lamps of a room and those outside its walls, which light only their own side of the plane z = `wall`.
export function createParted(insideLamps, outsideLamps, wall) {
  const [inside, outside] = [insideLamps, outsideLamps].map(createLampLight);
  return (point, normal) => (point.z < wall ? inside : outside)(point, normal);
}

// Returns what gives the share of the light of the sky that reaches a point. `getDepth` says how many metres it is behind
// the open front, `reach` how far the light gets and `least` what is left of it at the back.
export function createDayShare(getDepth, { reach = 1.7, least = 0.3, top = 3 } = {}) {
  return (point) => {
    const depth = Math.max(0, getDepth(point));
    const height = Math.max(0, Math.min(1, (top - point.y) / 1.2));
    return least + (1 - least) * Math.exp(-depth / reach) * (0.55 + 0.45 * height);
  };
}
