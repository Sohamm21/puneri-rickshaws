import { clamp, lerp } from '../../shared/math.js';

// Atmospheric scattering: the colour of the sky worked out from sunlight that bounces off air
// and dust on its way to the eye. Colours are [red, green, blue] and lengths are metres.
//
// Air molecules scatter blue light most, which makes the sky blue. Dust scatters all colours
// alike and mostly forwards, which makes the horizon pale and the sky glow around the sun.
const AIR = { scattering: [5.8e-6, 13.5e-6, 33.1e-6], thinning: 8000 };
// Several times as much as in clean air, because this is a city.
const DUST = { scattering: [2.9e-5, 2.75e-5, 2.5e-5], thinning: 1200, forwardness: 0.72 };
// Dust also swallows a little light, and ozone high up swallows green and red.
const DUST_EXTINCTION = 1.12;
const OZONE = {
  absorption: [0.65e-6, 1.88e-6, 0.085e-6],
  middle: 25000,
  halfDepth: 15000
};
// Light that bounced more than once comes from everywhere, so the shade is not black.
const BOUNCED_SHARE = 0.75;

const GROUND_RADIUS = 6_360_000;
const TOP = 60_000;
const STEPS = 40;
const SUN_STEPS = 32;
const SUN_TABLE = { heights: 48, angles: 96, lowest: -0.15 };
const EYE_HEIGHT = 2;
const NO_GLOW = [0, 0, 0];
// Steps between the colours of getHorizonColours.
export const HORIZON_STEPS = 12;

const airAt = (height) => Math.exp(-height / AIR.thinning);
const dustAt = (height) => Math.exp(-height / DUST.thinning);
const ozoneAt = (height) =>
  Math.max(0, 1 - Math.abs(height - OZONE.middle) / OZONE.halfDepth);

// Share of the light scattered by this much, from the cosine of the angle it turns.
const airPhase = (cosine) => (3 / (16 * Math.PI)) * (1 + cosine ** 2);
function dustPhase(cosine) {
  const g = DUST.forwardness;
  return (1 - g ** 2) / (4 * Math.PI * (1 + g ** 2 - 2 * g * cosine) ** 1.5);
}

// How much light is left after passing { air, dust, ozone }, which are amounts along a line.
function getTransmittance({ air, dust, ozone }) {
  return AIR.scattering.map((scattering, i) =>
    Math.exp(
      -scattering * air -
        DUST.scattering[i] * DUST_EXTINCTION * dust -
        OZONE.absorption[i] * ozone
    )
  );
}

// How far it is to the top of the air from `radius`, the distance to the middle of the earth.
// `upward` is the cosine of the angle to straight up.
function getDistanceToTop(radius, upward) {
  const along = radius * upward;
  return -along + Math.sqrt(along ** 2 + (GROUND_RADIUS + TOP) ** 2 - radius ** 2);
}

// The share of each colour of sunlight that reaches a height, for the cosine of the angle between
// the sun and straight up. The round earth can be in the way, which is what makes it night.
function measureSunlight(height, sunHeight) {
  const radius = GROUND_RADIUS + height;
  const isBehindEarth =
    sunHeight < 0 && radius * Math.sqrt(1 - sunHeight ** 2) < GROUND_RADIUS;
  if (isBehindEarth) return [0, 0, 0];
  const length = getDistanceToTop(radius, sunHeight) / SUN_STEPS;
  const passed = { air: 0, dust: 0, ozone: 0 };
  for (let i = 0; i < SUN_STEPS; i++) {
    const along = (i + 0.5) * length;
    const at =
      Math.sqrt(radius ** 2 + along ** 2 + 2 * radius * along * sunHeight) -
      GROUND_RADIUS;
    passed.air += airAt(at) * length;
    passed.dust += dustAt(at) * length;
    passed.ozone += ozoneAt(at) * length;
  }
  return getTransmittance(passed);
}

let sunlightTable = null;

// `measureSunlight` from a table, because the sky asks for it a hundred thousand times. Rows are
// closer together near the ground, and columns near the horizon.
function getSunlight(height, sunHeight) {
  const { heights, angles, lowest } = SUN_TABLE;
  sunlightTable ??= Array.from({ length: heights + 1 }, (_, row) =>
    Array.from({ length: angles + 1 }, (_, column) =>
      measureSunlight(TOP * (row / heights) ** 2, lerp(lowest, 1, (column / angles) ** 2))
    )
  );
  const row = heights * Math.sqrt(clamp(height / TOP, 0, 1));
  const column = angles * Math.sqrt(clamp((sunHeight - lowest) / (1 - lowest), 0, 1));
  const low = Math.min(heights - 1, Math.floor(row));
  const left = Math.min(angles - 1, Math.floor(column));
  return [0, 1, 2].map((c) =>
    lerp(
      lerp(sunlightTable[low][left][c], sunlightTable[low][left + 1][c], column - left),
      lerp(
        sunlightTable[low + 1][left][c],
        sunlightTable[low + 1][left + 1][c],
        column - left
      ),
      row - low
    )
  );
}

// The colour of sunlight that reaches the street, with its strongest part at 1. The sun must be
// above the horizon.
export function getSunColour(sun) {
  const left = measureSunlight(0, sun.y);
  return left.map((value) => value / Math.max(...left));
}

// The light that comes from a `direction` in the sky when the sun is towards `sun`. Both are
// { x, y, z } of length 1. Below the horizon it is the same as at the horizon. The `glow` is light
// that already bounced around the sky and comes from all sides; after sunset it is most of what is
// left, and the reason dusk is blue.
function getSkyLight(direction, { sun, glow = NO_GLOW }) {
  const upward = Math.max(0, direction.y);
  const flat = Math.sqrt((1 - upward ** 2) / Math.max(1e-6, 1 - direction.y ** 2));
  const across = direction.x * flat * sun.x + direction.z * flat * sun.z;
  const cosine = across + upward * sun.y;
  const bounced = BOUNCED_SHARE / (4 * Math.PI);
  const phase = { air: airPhase(cosine) + bounced, dust: dustPhase(cosine) + bounced };
  const start = GROUND_RADIUS + EYE_HEIGHT;
  const end = getDistanceToTop(start, upward);
  const passed = { air: 0, dust: 0, ozone: 0 };
  const light = [0, 0, 0];
  let before = 0;
  for (let i = 1; i <= STEPS; i++) {
    // Short steps near the eye, where the air is thickest.
    const after = end * (i / STEPS) ** 3;
    const length = after - before;
    const middle = before + length / 2;
    const radius = Math.sqrt(start ** 2 + middle ** 2 + 2 * start * middle * upward);
    const height = radius - GROUND_RADIUS;
    const here = { air: airAt(height), dust: dustAt(height), ozone: ozoneAt(height) };
    for (const kind in passed) passed[kind] += (here[kind] * length) / 2;
    const left = getTransmittance(passed);
    for (const kind in passed) passed[kind] += (here[kind] * length) / 2;
    // Far along the view the ground has curved away, so the sun stands at another height there.
    const sunlight = getSunlight(height, (start * sun.y + middle * cosine) / radius);
    for (let c = 0; c < 3; c++) {
      light[c] +=
        left[c] *
        length *
        (AIR.scattering[c] * here.air * (sunlight[c] * phase.air + glow[c]) +
          DUST.scattering[c] * here.dust * (sunlight[c] * phase.dust + glow[c]));
    }
    before = after;
  }
  return light;
}

// From light to a colour for the screen. Bright light runs into white softly, as on film.
function toScreen(light, exposure) {
  return light.map((value) => (1 - Math.exp(-value * exposure)) ** (1 / 2.2));
}

// The colour of the sky on the screen, from 0 to 1. A sky is { sun, exposure, glow }, where the
// exposure says how far a camera opens up for it.
export function getSkyColour(direction, sky) {
  return toScreen(getSkyLight(direction, sky), sky.exposure);
}

// The colours along the horizon, from the one below the sun to the opposite one. They are closer
// together near the sun, where they change fastest.
export function getHorizonColours(sky) {
  const { sun } = sky;
  const flat = Math.hypot(sun.x, sun.z);
  const [x, z] = [sun.x / flat, sun.z / flat];
  return Array.from({ length: HORIZON_STEPS + 1 }, (_, i) => {
    const turn = 2 * Math.asin(i / HORIZON_STEPS);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return getSkyColour({ x: x * cos - z * sin, y: 0, z: z * cos + x * sin }, sky);
  });
}

// One of the horizon's colours, for the cosine of the angle to the sun as seen on a map. The
// shader in aerialPerspective.js does the same, so far buildings end up exactly as the sky.
export function pickHorizonColour(colours, cosine) {
  const place = Math.sqrt((1 - cosine) / 2) * HORIZON_STEPS;
  const i = Math.min(HORIZON_STEPS - 1, Math.floor(place));
  return colours[i].map((value, c) => lerp(value, colours[i + 1][c], place - i));
}

// The upper half of the sky as rows of colours from the top down to the horizon, on a picture
// that goes all the way round. Returns a function that gives the colour at { across, down }, both
// from 0 to 1. The sky changes slowly, so a coarse grid is enough. Whoever asks for many colours can pass
// the same array for each `colour`.
export function createSkyGrid(sky, columns = 96, rows = 48) {
  // More rows near the horizon, where the colour changes fastest.
  const elevationAt = (row) => (Math.PI / 2) * (1 - row / rows) ** 2;
  const grid = Array.from({ length: rows + 1 }, (_, row) =>
    Array.from({ length: columns }, (_, column) => {
      const turn = (column / columns - 0.5) * Math.PI * 2;
      const elevation = elevationAt(row);
      const flat = Math.cos(elevation);
      return getSkyColour(
        { x: Math.cos(turn) * flat, y: Math.sin(elevation), z: Math.sin(turn) * flat },
        sky
      );
    })
  );
  return ({ across, down }, colour = [0, 0, 0]) => {
    const row = rows * (1 - Math.sqrt(clamp(1 - down, 0, 1)));
    const top = Math.min(rows - 1, Math.floor(row));
    const column = across * columns;
    const left = Math.floor(column) % columns;
    const right = (left + 1) % columns;
    const share = column - Math.floor(column);
    for (let c = 0; c < 3; c++) {
      colour[c] = lerp(
        lerp(grid[top][left][c], grid[top][right][c], share),
        lerp(grid[top + 1][left][c], grid[top + 1][right][c], share),
        row - top
      );
    }
    return colour;
  };
}
