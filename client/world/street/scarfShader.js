// How a scarf wound round a head creases, and what is printed on it. Used by clothShader.js, which
// has the numbers of the prints.
export const SCARF_FRAGMENT = /* glsl */ `
bool isScarf() { return vDress.x > PLAIN_SCARF - 0.5 && vDress.x < STRIPED_SCARF + 0.5; }

// Pulled tight, so creases run slanting round the face and more steeply over the head. The numbers
// that multiply the angle are whole, or a seam would show at the back.
float getScarfFolds(vec3 spot, float uneven) {
  float around = atan(spot.x, 0.01 - spot.z);
  float face = crease(spot.y * 210.0 - around * 7.0 + uneven * 0.9);
  float crown = crease(spot.y * 130.0 + around * 11.0 + uneven * 1.2);
  float broad = crease(spot.y * 88.0 + around * 3.0 + uneven);
  return 0.0034 * mix(face, crown, smoothstep(1.63, 1.68, spot.y)) + 0.0022 * broad;
}

float pickNumber(vec2 cell) { return fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.5); }

// The print is pale on a dark scarf and dark on a pale one. Once it is finer than a pixel it turns
// into its average, because it would flicker.
vec3 printScarf(vec3 cloth) {
  if (isMadeOf(PLAIN_SCARF)) return cloth;
  float around = atan(vRest.x, 0.01 - vRest.z) / 6.2831853 + 0.5;
  float pixel = length(fwidth(vRest));
  float isPale = step(0.3, dot(cloth, vec3(0.3, 0.6, 0.1)));
  vec3 ink = mix(vec3(0.68, 0.6, 0.47), vec3(0.3, 0.035, 0.08), isPale);
  float print;
  float average;
  float size;
  if (isMadeOf(STRIPED_SCARF)) {
    size = 0.03;
    average = 0.42;
    float across = abs(fract(vRest.y / size + around * 3.0) - 0.5) * 2.0;
    print = smoothstep(0.6, 0.68, across) + smoothstep(0.1, 0.04, abs(across - 0.3));
  } else if (isMadeOf(DOTTED_SCARF)) {
    // Bandhani: rows of small tied dots.
    size = 0.019;
    average = 0.16;
    vec2 cell = vec2(around * 28.0, vRest.y / size);
    cell.x += 0.5 * mod(floor(cell.y), 2.0);
    print = smoothstep(0.27, 0.2, length(fract(cell) - 0.5));
  } else {
    // Small flowers with five petals, each turned its own way, and a leaf between them.
    size = 0.027;
    average = 0.22;
    vec2 cell = vec2(around * 20.0, vRest.y / size);
    cell.x += 0.5 * mod(floor(cell.y), 2.0);
    float number = pickNumber(vec2(mod(floor(cell.x), 20.0), floor(cell.y)));
    vec2 spot = fract(cell) - 0.5 - 0.17 * vec2(cos(number * 40.0), sin(number * 40.0));
    float petals = 0.24 + 0.08 * cos(atan(spot.y, spot.x) * 5.0 + number * 6.0);
    float reach = length(spot);
    print = smoothstep(petals + 0.04, petals - 0.03, reach) * smoothstep(0.05, 0.09, reach);
  }
  float isFine = smoothstep(0.16, 0.5, pixel / size);
  return mix(cloth, ink, 0.75 * mix(min(print, 1.0), average, isFine));
}
`;
