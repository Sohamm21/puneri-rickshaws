import * as THREE from 'three';

// Metres the glow is drawn nearer than it is, so the bodywork behind the lamp does not cut it.
const NEARER = 0.15;
const TEXTURE_SIZE = 32;

// How far the bright middle reaches, as a share of the glow. A halo has none.
const CORE = 0.32;
const glowTextures = new Map();

// White dot, as large as `core`, with a soft glow around it.
function createGlowTexture(core) {
  const pixels = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4).fill(255);
  for (let i = 0; i < TEXTURE_SIZE * TEXTURE_SIZE; i++) {
    const x = ((i % TEXTURE_SIZE) + 0.5) / TEXTURE_SIZE - 0.5;
    const y = (Math.floor(i / TEXTURE_SIZE) + 0.5) / TEXTURE_SIZE - 0.5;
    const away = Math.min(1, Math.hypot(x, y) * 2);
    const glow = away < core ? 1 : 0.6 * (1 - (away - core) / (1 - core)) ** 2;
    pixels[i * 4 + 3] = Math.round(glow * 255);
  }
  const texture = new THREE.DataTexture(pixels, TEXTURE_SIZE, TEXTURE_SIZE);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Keeps the glow in the same spot on the screen, but in front of the lamp it belongs to.
function drawNearer(shader) {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    /* glsl */ `
#include <project_vertex>
float shareLeft = 1.0 - min(0.5, ${NEARER} / length(mvPosition.xyz));
vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * shareLeft, 1.0);
gl_Position.z = nearer.z / nearer.w * gl_Position.w;
`
  );
}

function getGlowTexture(core) {
  if (!glowTextures.has(core)) glowTextures.set(core, createGlowTexture(core));
  return glowTextures.get(core);
}

// The glow around up to `count` lamps of one colour, in one draw call. `size` is in metres. With
// `isHalo` it is only the soft shine in the air, without a bright middle. With `isAdded` it brightens what
// is behind it instead of covering it.
export function createGlowPoints({
  count,
  colour,
  size,
  isHalo = false,
  isAdded = false
}) {
  const places = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  places.setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry().setAttribute('position', places);
  const material = new THREE.PointsMaterial({
    color: colour,
    size,
    map: getGlowTexture(isHalo ? 0 : CORE),
    transparent: true,
    depthWrite: false,
    blending: isAdded ? THREE.AdditiveBlending : THREE.NormalBlending,
    // Haze would add its own colour, in the whole square of the picture.
    fog: !isAdded,
    toneMapped: false
  });
  material.onBeforeCompile = drawNearer;
  const points = new THREE.Points(geometry, material);
  // The lamps move, so a fixed bounding box would hide them.
  points.frustumCulled = false;
  points.visible = false;

  // Moves the glow to these lamps, given as { x, y, z } in the world. The list can be reused.
  function show(lamps, lampCount = lamps.length) {
    for (let i = 0; i < lampCount; i++)
      places.setXYZ(i, lamps[i].x, lamps[i].y, lamps[i].z);
    geometry.setDrawRange(0, lampCount);
    points.visible = lampCount > 0;
    places.needsUpdate = true;
  }

  // How strong the glow is, from 0 to 1.
  function setStrength(strength) {
    material.opacity = strength;
  }

  return { points, show, setStrength };
}
