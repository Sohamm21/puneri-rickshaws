import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';
import { changeShader } from '../../shaderChanges.js';

const ALPHA_TEST = 0.4;

// A slightly different green for every tree, from where it stands.
const VERTEX_COLOUR = /* glsl */ `
#include <color_vertex>
#ifdef USE_INSTANCING
  float treeHue = fract(sin(dot(floor(instanceMatrix[3].xz), vec2(12.9898, 78.233))) * 437.585);
  vColor.rgb *= mix(vec3(0.82, 0.92, 0.86), vec3(1.14, 1.06, 0.88), treeHue);
#endif
`;

// Small copies of the picture mix leaves with the black of the gaps and lose their thin parts.
// This gives the leaves their own colour back, and keeps a distant tree as full as a near one.
const FRAGMENT_MAP = /* glsl */ `
#include <map_fragment>
{
  float share = max(diffuseColor.a, 0.15);
  diffuseColor.rgb /= share;
  vec2 texels = vec2(textureSize(map, 0));
  float shrink = max(length(dFdx(vMapUv) * texels), length(dFdy(vMapUv) * texels));
  diffuseColor.a *= 1.0 + clamp(log2(max(shrink, 1.0)), 0.0, 4.0) * 0.13;
}
`;

// A card is lit the same from both sides.
const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_begin>
normal = normalize(vNormal);
`;

// Sunlight that comes through the leaves, strongest when looking towards the sun. Leaves hardly
// shine, or a low sun would turn them white.
const FRAGMENT_LIGHT = /* glsl */ `
#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  reflectedLight.directSpecular *= 0.15;
  float against = max(dot(-geometryViewDir, directLight.direction), 0.0);
  reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(0.75, 1.1, 0.4)
    * RECIPROCAL_PI * (0.25 + 0.5 * against * against);
}
#endif
`;

// Leaves with soft edges that let some light through. Drawn without blending, which phones find slow.
export function createLeafMaterial(texture, tint) {
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    color: tint,
    vertexColors: true,
    alphaTest: ALPHA_TEST,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 1
  });
  return changeShader(material, 'leaves', (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      VERTEX_COLOUR
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', FRAGMENT_MAP)
      .replace('#include <normal_fragment_begin>', FRAGMENT_NORMAL)
      .replace('#include <lights_fragment_end>', FRAGMENT_LIGHT);
  });
}

const CARD_CORNERS = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0.5, 0.5],
  [-0.5, 0.5]
];
const CARD_TRIANGLES = [0, 1, 2, 0, 2, 3];

// Flat leaf cards at { x, y, z, size }, turned at random. Their light comes from the direction
// away from `centre`, which makes the whole clump look round. `thinBy` keeps one card in that many
// and makes them larger, so a distant tree keeps its outline.
export function createLeafCards(cards, centre, random, thinBy = 1) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colours = [];
  const furthest = Math.max(
    ...cards.map(({ x, y, z }) => Math.hypot(x - centre.x, y - centre.y, z - centre.z))
  );
  const corner = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const turn = new THREE.Euler();
  const grow = thinBy ** 0.45;
  cards.forEach(({ x, y, z, size }, i) => {
    turn.set(random() * Math.PI, random() * Math.PI, random() * Math.PI);
    normal.set(x - centre.x, y - centre.y + size * 0.6, z - centre.z).normalize();
    const outwards = Math.hypot(x - centre.x, y - centre.y, z - centre.z) / furthest;
    // Little light reaches the middle of a clump, and some sprigs are drier than others.
    const light = lerp(0.4, 1.15, outwards) * (0.75 + random() * 0.5);
    const dryness = random() * 0.08;
    // Skipped only now, so the cards that stay are turned the same way at every distance.
    if (i % thinBy !== 0) return;
    for (const index of CARD_TRIANGLES) {
      const [across, up] = CARD_CORNERS[index];
      corner.set(across * size * grow, up * size * grow, 0).applyEuler(turn);
      positions.push(corner.x + x, corner.y + y, corner.z + z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(across + 0.5, up + 0.5);
      colours.push(light * (1 + dryness), light, light * (1 - dryness));
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return geometry;
}
