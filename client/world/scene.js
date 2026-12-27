import * as THREE from 'three';
import { CAMERA, WORLD } from '../../shared/config.js';
import { enableAerialPerspective, setHaze } from './aerialPerspective.js';
import { DAYLIGHT } from './daylight.js';
import { applyGroundUvs, createDirtTexture } from './groundTextures.js';
import { enableLampLight } from './lampLight.js';
import { setNightfall } from './nightfall.js';
import { enableSmoothShadows } from './smoothShadows.js';
import { createScatteredSky, createSky } from './sky.js';
import { createSun } from './sun.js';
import { weatherMaterial } from './weathering.js';

const MAX_PIXEL_RATIO = 2;
const EXPOSURE = 1.12;
// Haze hides the street before it is cut off, which keeps phones from drawing all of it.
const VIEW_DISTANCE = 320;
// The colours of the light from the sky by day, which are kept greyer than the sky itself.
const SURROUNDINGS = {
  horizon: '#c9d3d6',
  // Light bounced up from the street.
  ground: '#7d7263',
  // Dusty city air. A clear blue sky here would turn every shadow blue.
  zenith: '#93a9b5'
};

function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  enableSmoothShadows();
  enableAerialPerspective();
  enableLampLight();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  return renderer;
}

// Makes the picture that lights everything from the sky and the street around it, and that gives
// paint, chrome and glass something to reflect.
function renderSurroundings(renderer, tint) {
  const generator = new THREE.PMREMGenerator(renderer);
  const sky = createSky({ ...SURROUNDINGS, tint });
  const surroundings = generator.fromEquirectangular(sky);
  sky.dispose();
  generator.dispose();
  return surroundings;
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
  // Its colours come from setHaze.
  scene.fog = new THREE.Fog(0xffffff, 60, VIEW_DISTANCE);
  const camera = new THREE.PerspectiveCamera(CAMERA.verticalFov, 1, 0.3, VIEW_DISTANCE);
  const renderer = createRenderer(container);
  const sun = createSun(scene);

  addGround(scene);

  function fitToWindow() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = getVerticalFov(camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  fitToWindow();
  window.addEventListener('resize', fitToWindow);

  let surroundings = null;

  // Changes the sky, the haze and all light to one of the times in daylight.js.
  function setTimeOfDay(name) {
    const { sky, clouds, light, surroundings: around, nightfall } = DAYLIGHT[name];
    scene.background?.dispose();
    scene.background = createScatteredSky(sky, clouds);
    setHaze(sky);
    sun.setLight(light);
    surroundings?.dispose();
    surroundings = renderSurroundings(renderer, around.tint);
    scene.environment = surroundings.texture;
    scene.environmentIntensity = around.strength;
    setNightfall(nightfall);
  }

  return { scene, camera, renderer, sun, setTimeOfDay };
}
