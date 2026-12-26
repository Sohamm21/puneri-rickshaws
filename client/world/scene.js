import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WORLD } from '../../shared/config.js';

const MAX_PIXEL_RATIO = 2;
const GRID_SPACING = 5;

function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);
  return renderer;
}

// Gives paint, chrome and glass something to reflect.
function addReflections(scene, renderer) {
  const generator = new THREE.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  generator.dispose();
}

function addLights(scene) {
  const sun = new THREE.DirectionalLight(0xfff8ec, 2);
  sun.position.set(10, 20, 10);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x4a4a4a, 0.8), sun);
}

function addGround(scene) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.groundSize, WORLD.groundSize),
    new THREE.MeshStandardMaterial({ color: 0x44474b, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;

  // Placeholder until the road exists: without it there is no sense of speed.
  const grid = new THREE.GridHelper(
    WORLD.groundSize,
    WORLD.groundSize / GRID_SPACING,
    0x888888,
    0x6a6a6a
  );
  grid.position.y = 0.01;

  scene.add(ground, grid);
}

export function createScene(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fc7e8);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  const renderer = createRenderer(container);

  addReflections(scene, renderer);
  addLights(scene);
  addGround(scene);

  function fitToWindow() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  fitToWindow();
  window.addEventListener('resize', fitToWindow);

  return { scene, camera, renderer };
}
