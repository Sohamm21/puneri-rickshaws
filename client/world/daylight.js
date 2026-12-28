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
// `surroundings` is the light from the sky and the street, which comes from a photo of a real place
// in public/surroundings. `above` is the light on a flat surface, and `below` on one that faces
// down, both as linear red, green and blue. `sunAcross` is where the photo has its sun, or its
// brightest lamp, from 0 at the left to 1 at the right. It is turned to the side of our `light`.
// `nightfall` says how far lamps, signs and windows are lit, from 0 to 1.
export const DAYLIGHT = {
  // Afternoon, with the sun a little west of the street and behind the driver.
  day: {
    sky: { sun: pointAt(43.9, 124.1), exposure: 17 },
    clouds: [255, 255, 255],
    light: { from: pointAt(43.9, 124.1), strength: 4.2 },
    surroundings: {
      sunAcross: 0.6,
      above: [0.41, 0.49, 0.528],
      below: [0.201, 0.166, 0.124]
    },
    nightfall: 0
  },
  // The sun is low and nearly ahead, so it shines along the street instead of behind the houses.
  golden: {
    sky: { sun: pointAt(11, 28), exposure: 8.5 },
    clouds: [255, 226, 190],
    // A little higher than in the sky, or the trees would keep all of it off the road.
    light: { from: pointAt(17, 24), strength: 7, colour: [1, 0.5, 0.18] },
    surroundings: {
      sunAcross: 0.584,
      above: [0.398, 0.389, 0.333],
      below: [0.195, 0.133, 0.08]
    },
    nightfall: 0.3
  },
  // Just after sunset. What light is left comes from the whole sky, a bit more from the west.
  blue: {
    sky: { sun: pointAt(-4, 31), exposure: 40, glow: [0.0026, 0.0042, 0.008] },
    clouds: [128, 138, 176],
    light: { from: pointAt(50, 31), strength: 0.35, colour: [0.62, 0.78, 1] },
    surroundings: {
      sunAcross: 0.601,
      above: [0.095, 0.156, 0.294],
      below: [0.049, 0.055, 0.071]
    },
    nightfall: 1
  }
};
