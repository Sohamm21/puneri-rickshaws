import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WORLD } from '../../shared/config.js';

export function createScene(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fc7e8);

  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
  );

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);

  // Gives paint, chrome and glass something to reflect.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();

  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x4a4a4a, 0.8);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff8ec, 2);
  sunLight.position.set(10, 20, 10);
  scene.add(sunLight);

  const groundGeometry = new THREE.PlaneGeometry(WORLD.groundSize, WORLD.groundSize);
  const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x44474b, roughness: 1 });
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Placeholder until the road exists: without it there is no sense of speed.
  const grid = new THREE.GridHelper(WORLD.groundSize, WORLD.groundSize / 5, 0x888888, 0x6a6a6a);
  grid.position.y = 0.01;
  scene.add(grid);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { scene, camera, renderer };
}
