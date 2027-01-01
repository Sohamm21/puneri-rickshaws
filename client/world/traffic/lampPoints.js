import * as THREE from 'three';
import { VEHICLE_LIGHTS } from '../../../shared/config.js';

const { points: POINTS } = VEHICLE_LIGHTS;
const TEXTURE_SIZE = 32;
// How far the bright middle reaches, as a share of the glow.
const CORE = 0.12;

// White dot with a soft glow around it.
function createGlowTexture() {
  const pixels = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4).fill(255);
  for (let i = 0; i < TEXTURE_SIZE * TEXTURE_SIZE; i++) {
    const x = ((i % TEXTURE_SIZE) + 0.5) / TEXTURE_SIZE - 0.5;
    const y = (Math.floor(i / TEXTURE_SIZE) + 0.5) / TEXTURE_SIZE - 0.5;
    const away = Math.min(1, Math.hypot(x, y) * 2);
    const glow = away < CORE ? 1 : 0.7 * (1 - (away - CORE) / (1 - CORE)) ** 2.2;
    pixels[i * 4 + 3] = Math.round(glow * 255);
  }
  const texture = new THREE.DataTexture(pixels, TEXTURE_SIZE, TEXTURE_SIZE);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Gives every lamp its own size, never smaller than a few pixels, and only lets it shine the way it faces.
// Like glowPoints.js, it is drawn a little nearer than it is, so the bodywork does not cut it. Towards the road it fades,
// because the road would cut a large glow along a hard line.
function shapeGlow(shader) {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
attribute float glowSize;
attribute vec2 facing;
attribute float aboveRoad;
varying vec2 vAboveRoad;`
    )
    .replace(
      '#include <project_vertex>',
      /* glsl */ `
#include <project_vertex>
float shareLeft = 1.0 - min(0.5, ${POINTS.nearer.toFixed(2)} / length(mvPosition.xyz));
vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * shareLeft, 1.0);
gl_Position.z = nearer.z / nearer.w * gl_Position.w;
vec2 toViewer = normalize(cameraPosition.xz - transformed.xz);
vColor *= smoothstep(-0.05, 0.45, dot(toViewer, facing));
// The metres from the road to the lamp, and from the top of the glow to its bottom.
vAboveRoad = vec2(aboveRoad, size * glowSize / projectionMatrix[1][1]);
`
    )
    .replace('gl_PointSize = size;', 'gl_PointSize = size * glowSize;')
    .replace(
      '#include <logdepthbuf_vertex>',
      `gl_PointSize = max(gl_PointSize, ${POINTS.leastPixels.toFixed(1)});\n#include <logdepthbuf_vertex>`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vAboveRoad;')
    .replace(
      '#include <color_fragment>',
      /* glsl */ `
#include <color_fragment>
float height = vAboveRoad.x - (gl_PointCoord.y - 0.5) * vAboveRoad.y;
diffuseColor.rgb *= smoothstep(0.05, 0.9, height / vAboveRoad.x);
`
    );
}

// The glow of up to `count` lamps of any colour, in one draw call. `points` go into the street without being
// moved. The haze does not dim them, because a lamp is seen through it from far away.
export function createLampPoints(count) {
  const geometry = new THREE.BufferGeometry();
  const addAttribute = (name, size) => {
    const attribute = new THREE.BufferAttribute(new Float32Array(count * size), size);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    return attribute;
  };
  const places = addAttribute('position', 3);
  const colours = addAttribute('color', 3);
  const facings = addAttribute('facing', 2);
  const sizes = addAttribute('glowSize', 1);
  const heights = addAttribute('aboveRoad', 1);
  const material = new THREE.PointsMaterial({
    size: 1,
    map: createGlowTexture(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false
  });
  material.onBeforeCompile = shapeGlow;
  const points = new THREE.Points(geometry, material);
  // The lamps move, so a fixed bounding box would hide them.
  points.frustumCulled = false;
  points.renderOrder = 1;
  let drawn = 0;

  // Forgets the lamps of the last picture.
  function clear() {
    drawn = 0;
  }

  // Adds a lamp at `place`, `height` metres above the road, that shines towards `facing` { x, z }.
  function add(place, { colour, size, strength, facing, height }) {
    places.setXYZ(drawn, place.x, place.y, place.z);
    colours.setXYZ(drawn, colour.r * strength, colour.g * strength, colour.b * strength);
    facings.setXY(drawn, facing.x, facing.z);
    heights.setX(drawn, height);
    sizes.setX(drawn++, size);
  }

  // Shows the lamps that were added.
  function show() {
    geometry.setDrawRange(0, drawn);
    points.visible = drawn > 0;
    for (const attribute of [places, colours, facings, sizes, heights])
      attribute.needsUpdate = true;
  }

  return { points, clear, add, show };
}
