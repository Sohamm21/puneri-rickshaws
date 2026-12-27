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
const EXPOSURE = 17;
const EYE_HEIGHT = 2;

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

// What sunlight passes from outside down to a height. The sun is high enough to take the air as
// flat layers.
function getAirAbove(height, sunHeight) {
  const ozoneAbove = OZONE.halfDepth * clamp(1 - height / (OZONE.middle * 2), 0, 1);
  return {
    air: (AIR.thinning * airAt(height)) / sunHeight,
    dust: (DUST.thinning * dustAt(height)) / sunHeight,
    ozone: ozoneAbove / sunHeight
  };
}

// The colour of sunlight that reaches the street, with its strongest part at 1.
export function getSunColour(sun) {
  const left = getTransmittance(getAirAbove(0, sun.y));
  return left.map((value) => value / Math.max(...left));
}

// How far it is through the air to the top of it, on a round earth.
function getDistanceToTop(upward) {
  const start = GROUND_RADIUS + EYE_HEIGHT;
  const along = start * upward;
  return -along + Math.sqrt(along ** 2 + (GROUND_RADIUS + TOP) ** 2 - start ** 2);
}

// The light that comes from a `direction` in the sky when the sun is towards `sun`. Both are
// { x, y, z } of length 1. Below the horizon it is the same as at the horizon.
function getSkyLight(direction, sun) {
  const upward = Math.max(0, direction.y);
  const flat = Math.sqrt((1 - upward ** 2) / Math.max(1e-6, 1 - direction.y ** 2));
  const cosine = direction.x * flat * sun.x + upward * sun.y + direction.z * flat * sun.z;
  const bounced = BOUNCED_SHARE / (4 * Math.PI);
  const phase = { air: airPhase(cosine) + bounced, dust: dustPhase(cosine) + bounced };
  const end = getDistanceToTop(upward);
  const passed = { air: 0, dust: 0, ozone: 0 };
  const light = [0, 0, 0];
  let before = 0;
  for (let i = 1; i <= STEPS; i++) {
    // Short steps near the eye, where the air is thickest.
    const after = end * (i / STEPS) ** 3;
    const length = after - before;
    const middle = before + length / 2;
    const height =
      Math.sqrt(
        (GROUND_RADIUS + EYE_HEIGHT) ** 2 +
          middle ** 2 +
          2 * (GROUND_RADIUS + EYE_HEIGHT) * middle * upward
      ) - GROUND_RADIUS;
    const here = { air: airAt(height), dust: dustAt(height), ozone: ozoneAt(height) };
    for (const kind in passed) passed[kind] += (here[kind] * length) / 2;
    const above = getAirAbove(height, sun.y);
    const left = getTransmittance({
      air: passed.air + above.air,
      dust: passed.dust + above.dust,
      ozone: passed.ozone + above.ozone
    });
    for (const kind in passed) passed[kind] += (here[kind] * length) / 2;
    for (let c = 0; c < 3; c++) {
      light[c] +=
        left[c] *
        length *
        (AIR.scattering[c] * here.air * phase.air +
          DUST.scattering[c] * here.dust * phase.dust);
    }
    before = after;
  }
  return light;
}

// From light to a colour for the screen. Bright light runs into white softly, as on film.
function toScreen(light) {
  return light.map((value) => (1 - Math.exp(-value * EXPOSURE)) ** (1 / 2.2));
}

// The colour of the sky on the screen, from 0 to 1.
export function getSkyColour(direction, sun) {
  return toScreen(getSkyLight(direction, sun));
}

// The sky at the horizon as { away, side, towards }: with the sun behind, beside and in front.
export function getHorizonColours(sun) {
  const flat = Math.hypot(sun.x, sun.z);
  const [x, z] = [sun.x / flat, sun.z / flat];
  return {
    away: getSkyColour({ x: -x, y: 0, z: -z }, sun),
    side: getSkyColour({ x: -z, y: 0, z: x }, sun),
    towards: getSkyColour({ x, y: 0, z }, sun)
  };
}

// The horizon's colour for `cosine`, from -1 with the sun behind to 1 with it in front. The
// shader in aerialPerspective.js does the same, so that far buildings end up exactly as the sky.
export function blendHorizon({ away, side, towards }, cosine) {
  return side.map((middle, i) => {
    const slope = (towards[i] - away[i]) / 2;
    const bend = (towards[i] + away[i]) / 2 - middle;
    return middle + slope * cosine + bend * cosine ** 2;
  });
}

// The upper half of the sky as rows of colours from the top down to the horizon, on a picture
// that goes all the way round. Returns a function that gives the colour at { across, down }, both
// from 0 to 1. The sky changes slowly, so a coarse grid is enough.
export function createSkyGrid(sun, columns = 96, rows = 48) {
  // More rows near the horizon, where the colour changes fastest.
  const elevationAt = (row) => (Math.PI / 2) * (1 - row / rows) ** 2;
  const grid = Array.from({ length: rows + 1 }, (_, row) =>
    Array.from({ length: columns }, (_, column) => {
      const turn = (column / columns - 0.5) * Math.PI * 2;
      const elevation = elevationAt(row);
      const flat = Math.cos(elevation);
      return getSkyColour(
        { x: Math.cos(turn) * flat, y: Math.sin(elevation), z: Math.sin(turn) * flat },
        sun
      );
    })
  );
  return ({ across, down }) => {
    const row = rows * (1 - Math.sqrt(clamp(1 - down, 0, 1)));
    const top = Math.min(rows - 1, Math.floor(row));
    const column = across * columns;
    const left = Math.floor(column) % columns;
    const right = (left + 1) % columns;
    const share = column - Math.floor(column);
    return [0, 1, 2].map((c) =>
      lerp(
        lerp(grid[top][left][c], grid[top][right][c], share),
        lerp(grid[top + 1][left][c], grid[top + 1][right][c], share),
        row - top
      )
    );
  };
}
