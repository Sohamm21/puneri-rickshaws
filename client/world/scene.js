import * as THREE from 'three';
import { CAMERA, WORLD } from '../../shared/config.js';
import { enableAerialPerspective } from './aerialPerspective.js';
import { applyGroundUvs, createDirtTexture } from './groundTextures.js';
import { enableSmoothShadows } from './smoothShadows.js';
import { createScatteredSky, createSky, drawStreetSkyline } from './sky.js';
import { createSun, SUN_DIRECTION } from './sun.js';
import { weatherMaterial } from './weathering.js';

const MAX_PIXEL_RATIO = 2;
const EXPOSURE = 1.12;
// Haze hides the street before it is cut off, which keeps phones from drawing all of it.
const VIEW_DISTANCE = 320;
// The colours of the light from the sky, which are kept greyer than the sky itself.
const HAZE_COLOUR = '#c9d3d6';
// Light bounced up from the street, in reflections only.
const GROUND_COLOUR = '#7d7263';
// Dusty city air. A clear blue sky here would turn every shadow blue.
const HAZY_ZENITH_COLOUR = '#93a9b5';

function createRenderer(container) {
  // The stencil is for potholes.
  const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  enableSmoothShadows();
  enableAerialPerspective(SUN_DIRECTION);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  return renderer;
}

// Lights everything from the sky and the street around it, and gives paint, chrome and glass something to reflect.
function addReflections(scene, renderer) {
  const generator = new THREE.PMREMGenerator(renderer);
  const sky = createSky(
    HAZE_COLOUR,
    GROUND_COLOUR,
    HAZY_ZENITH_COLOUR,
    drawStreetSkyline
  );
  scene.environment = generator.fromEquirectangular(sky).texture;
  scene.environmentIntensity = 0.98;
  sky.dispose();
  generator.dispose();
}

function addGround(scene) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.groundSize, WORLD.groundSize).rotateX(-Math.PI / 2),
    weatherMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xa3978a,
        map: createDirtTexture(),
        roughness: 1
      }),
      { grime: 0.8 }
    )
  );
  applyGroundUvs(ground.geometry, 5);
  ground.receiveShadow = true;
  scene.add(ground);
}

function getVerticalFov(aspect) {
  const halfWidth = Math.tan(THREE.MathUtils.degToRad(CAMERA.maxHorizontalFov / 2));
  const widest = 2 * THREE.MathUtils.radToDeg(Math.atan(halfWidth / aspect));
  return Math.min(CAMERA.verticalFov, widest);
}

export function createScene(container) {
  const scene = new THREE.Scene();
  scene.background = createScatteredSky(SUN_DIRECTION);
  scene.fog = new THREE.Fog(HAZE_COLOUR, 60, VIEW_DISTANCE);
  const camera = new THREE.PerspectiveCamera(CAMERA.verticalFov, 1, 0.3, VIEW_DISTANCE);
  const renderer = createRenderer(container);
  const sun = createSun(scene);

  addReflections(scene, renderer);
  addGround(scene);

  function fitToWindow() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = getVerticalFov(camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  fitToWindow();
  window.addEventListener('resize', fitToWindow);

  return { scene, camera, renderer, sun };
}
