// How each time of day in shared/timeOfDay.js looks.

const RADIANS = Math.PI / 180;

// Points at the sun, `height` degrees above the horizon and `west` degrees to the left of north,
// which is where the street leads.
function pointAt(height, west) {
  const flat = Math.cos(height * RADIANS);
  return {
    x: -Math.sin(west * RADIANS) * flat,
    y: Math.sin(height * RADIANS),
    z: -Math.cos(west * RADIANS) * flat
  };
}

// `sky` is what atmosphere.js paints, and `clouds` the colour of its clouds.
// `light` casts the shadows. Without a colour it gets that of sunlight through the air.
// `surroundings` is the light from the sky and the street: its strength, and a `tint` over the
// picture of a hazy day that it comes from.
// `nightfall` says how far lamps, signs and windows are lit, from 0 to 1.
export const DAYLIGHT = {
  // Afternoon, with the sun a little west of the street and behind the driver.
  day: {
    sky: { sun: pointAt(43.9, 124.1), exposure: 17 },
    clouds: [255, 255, 255],
    light: { from: pointAt(43.9, 124.1), strength: 4.2 },
    surroundings: { tint: '#ffffff', strength: 0.98 },
    nightfall: 0
  },
  // The sun is low and nearly ahead, so it shines along the street instead of behind the houses.
  golden: {
    sky: { sun: pointAt(11, 28), exposure: 8.5 },
    clouds: [255, 226, 190],
    // A little higher than in the sky, or the trees would keep all of it off the road.
    light: { from: pointAt(17, 24), strength: 7, colour: [1, 0.5, 0.18] },
    surroundings: { tint: '#ffe9d2', strength: 0.95 },
    nightfall: 0.3
  },
  // Just after sunset. What light is left comes from the whole sky, a bit more from the west.
  blue: {
    sky: { sun: pointAt(-4, 31), exposure: 40, glow: [0.0026, 0.0042, 0.008] },
    clouds: [128, 138, 176],
    light: { from: pointAt(50, 31), strength: 0.35, colour: [0.62, 0.78, 1] },
    surroundings: { tint: '#93abdd', strength: 0.75 },
    nightfall: 1
  }
};
