import * as THREE from 'three';
import { changeShader } from '../shaderChanges.js';

const FOLDER = '/textures';

// Real surfaces, scanned. `size` is how many metres one picture covers, across and up. `average`
// is the picture's mean colour, which is taken out so that each material keeps its own colour.
// `contrast` and `relief` say how strongly the scan's colours and bumps show.
export const SCANS = {
  asphalt: { size: [1.125, 2.25], average: 0x5b5a55, contrast: 0.9, relief: 1 },
  paving: { size: [1.8, 1.8], average: 0x7f7466, contrast: 1, relief: 1 },
  plaster: { size: [2, 2], average: 0xb0a89c, contrast: 1, relief: 1.2 },
  bark: { size: [1, 1], average: 0x5e563f, contrast: 0.75, relief: 1 }
};

const FRAGMENT_SETUP = /* glsl */ `
#include <common>
uniform sampler2D scanColour;
uniform sampler2D scanNormal;
uniform sampler2D scanRoughness;
uniform vec2 scanSize;
uniform vec3 scanAverage;
uniform float scanContrast;
uniform float scanRelief;
`;

// The colour waits until the roughness is known, because that tells glass and steel from wall.
const FRAGMENT_COLOUR = /* glsl */ `
#include <roughnessmap_fragment>
vec2 scanSpot = weatherSpot / scanSize;
float scanShare = smoothstep(0.55, 0.75, roughnessFactor);
#ifdef POINT_WEAR
  // Only some of the shapes in the mesh have the scan.
  scanShare *= vPointCoat.x;
#endif
vec3 scanTint = texture2D(scanColour, scanSpot).rgb / scanAverage;
diffuseColor.rgb *= mix(vec3(1.0), scanTint, scanContrast * scanShare);
roughnessFactor *= mix(1.0, texture2D(scanRoughness, scanSpot).g, scanShare);
`;

// The picture lies along the world's axes, in the same way as weatherSpot.
const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
{
  vec3 scanSlope = texture2D(scanNormal, scanSpot).xyz * 2.0 - 1.0;
  scanSlope.xy *= scanRelief * scanShare;
  vec3 worldTilt = isFlat ? vec3(scanSlope.x, 0.0, scanSlope.y)
    : weatherFacing.x > weatherFacing.z ? vec3(0.0, scanSlope.yx) : vec3(scanSlope.xy, 0.0);
  normal = normalize(normal * scanSlope.z + mat3(viewMatrix) * worldTilt);
}
`;

async function loadTexture(loader, name, colorSpace) {
  const texture = await loader.loadAsync(`${FOLDER}/${name}.jpg`);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = colorSpace;
  return texture;
}

async function loadScan(loader, name) {
  const [colour, normal, roughness] = await Promise.all([
    loadTexture(loader, `${name}-colour`, THREE.SRGBColorSpace),
    loadTexture(loader, `${name}-normal`, THREE.NoColorSpace),
    loadTexture(loader, `${name}-roughness`, THREE.NoColorSpace)
  ]);
  return { colour, normal, roughness };
}

// Fetches the pictures of every scan, by name. Without them the street only looks plainer, so a
// failed download does not stop the game.
export async function loadScans() {
  const loader = new THREE.TextureLoader();
  try {
    const names = Object.keys(SCANS);
    const loaded = await Promise.all(names.map((name) => loadScan(loader, name)));
    return Object.fromEntries(names.map((name, i) => [name, loaded[i]]));
  } catch (error) {
    console.warn('The scanned surfaces did not load, so plain ones are used.', error);
    return null;
  }
}

// Says which scan a material should get once the pictures are there. Returns the material.
export function chooseScan(material, name) {
  material.userData.scan = name;
  return material;
}

function addScan(material, name, { colour, normal, roughness }) {
  const { size, average, contrast, relief } = SCANS[name];
  const uniforms = {
    scanColour: { value: colour },
    scanNormal: { value: normal },
    scanRoughness: { value: roughness },
    scanSize: { value: new THREE.Vector2(...size) },
    scanAverage: { value: new THREE.Color(average) },
    scanContrast: { value: contrast },
    scanRelief: { value: relief }
  };
  changeShader(material, 'scan', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_SETUP)
      .replace('#include <roughnessmap_fragment>', FRAGMENT_COLOUR)
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL);
  });
}

// Puts the scans on every material in a group that chose one. The group must be weathered first,
// because the scans are placed with the positions that weathering works out.
export function applyScans(group, scans) {
  const materials = new Set();
  group.traverse(({ material }) => {
    if (material?.userData?.scan) materials.add(material);
  });
  for (const material of materials) {
    const { scan } = material.userData;
    addScan(material, scan, scans[scan]);
  }
}
