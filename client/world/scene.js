import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CAMERA, WORLD } from '../../shared/config.js';
import { applyGroundUvs, createDirtTexture } from './groundTextures.js';
import { createSky } from './sky.js';
import { createSun } from './sun.js';

const MAX_PIXEL_RATIO = 2;
// Fog hides the street before it is cut off, which keeps phones from drawing all of it.
const VIEW_DISTANCE = 320;
const HAZE_COLOUR = '#c9d3d6';

function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  return renderer;
}

// Gives paint, chrome and glass something to reflect.
function addReflections(scene, renderer) {
  const generator = new THREE.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  generator.dispose();
}

function addGround(scene) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.groundSize, WORLD.groundSize).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0xa3978a,
      map: createDirtTexture(),
      roughness: 1
    })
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
  scene.background = createSky(HAZE_COLOUR);
  scene.fog = new THREE.Fog(HAZE_COLOUR, 60, VIEW_DISTANCE);
  scene.add(new THREE.HemisphereLight(0xcfe2f2, 0x8a7a66, 1.5));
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
