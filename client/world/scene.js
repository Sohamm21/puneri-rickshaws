import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { CAMERA, WORLD } from '../../shared/config.js';
import { enableAerialPerspective, setHaze } from './aerialPerspective.js';
import { DAYLIGHT } from './daylight.js';
import { applyGroundUvs, createDirtTexture } from './groundTextures.js';
import { enableLampLight } from './lampLight.js';
import { setNightfall } from './nightfall.js';
import { enableSmoothShadows } from './smoothShadows.js';
import { createScatteredSky } from './sky.js';
import { createSun } from './sun.js';
import { createSurroundings } from './surroundings.js';
import { balanceLight, createPlainPicture, getTurn } from './surroundingsPicture.js';
import { weatherMaterial } from './weathering.js';

const MAX_PIXEL_RATIO = 2;
const EXPOSURE = 1.12;
// Haze hides the street before it is cut off, which keeps phones from drawing all of it.
const VIEW_DISTANCE = 320;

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

// Turns a picture of the surroundings into light for all materials, from sharp reflections to matt
// ones, with the brightness and colour that daylight.js wants at this time of day.
function renderSurroundings(renderer, picture, name) {
  balanceLight(picture.image, DAYLIGHT[name].surroundings);
  picture.needsUpdate = true;
  const generator = new THREE.PMREMGenerator(renderer);
  const light = generator.fromEquirectangular(picture);
  picture.dispose();
  generator.dispose();
  return light;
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

function getVerticalFov({ verticalFov, maxHorizontalFov }, aspect) {
  const halfWidth = Math.tan(THREE.MathUtils.degToRad(maxHorizontalFov / 2));
  const widest = 2 * THREE.MathUtils.radToDeg(Math.atan(halfWidth / aspect));
  return Math.min(verticalFov, widest);
}

export function createScene(container) {
  const scene = new THREE.Scene();
  // Its colours come from setHaze.
  scene.fog = new THREE.Fog(0xffffff, 60, VIEW_DISTANCE);
  const camera = new THREE.PerspectiveCamera(
    CAMERA.verticalFov,
    1,
    CAMERA.near,
    VIEW_DISTANCE
  );
  const renderer = createRenderer(container);
  const sun = createSun(scene);

  addGround(scene);

  let lens = CAMERA;

  function fitToWindow() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = getVerticalFov(lens, camera.aspect);
    camera.near = lens.near;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  fitToWindow();

  // Changes how wide the camera looks: CAMERA or DRIVER_CAMERA of shared/config.js.
  function setLens(newLens) {
    lens = newLens;
    fitToWindow();
  }
  window.addEventListener('resize', fitToWindow);

  const loader = new RGBELoader();
  const surroundings = createSurroundings({
    load: async (name) =>
      renderSurroundings(
        renderer,
        await loader.loadAsync(`/surroundings/${name}.hdr`),
        name
      ),
    createPlain: (name) => renderSurroundings(renderer, createPlainPicture(), name),
    show(light, name) {
      const { sunAcross } = DAYLIGHT[name].surroundings;
      scene.environment = light.texture;
      scene.environmentRotation.y = getTurn(sunAcross, DAYLIGHT[name].light.from);
    }
  });

  // Changes the sky, the haze and all light to one of the times in daylight.js.
  function setTimeOfDay(name) {
    const { sky, clouds, light, nightfall } = DAYLIGHT[name];
    scene.background?.dispose();
    scene.background = createScatteredSky(sky, clouds);
    setHaze(sky);
    sun.setLight(light);
    surroundings.choose(name);
    setNightfall(nightfall);
  }

  return {
    scene,
    camera,
    renderer,
    sun,
    setLens,
    setTimeOfDay,
    prepareSurroundings: surroundings.prepare,
    holdSurroundings: surroundings.setHeld
  };
}
