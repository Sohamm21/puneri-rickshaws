import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { CAMERA, SHARPNESS, WORLD } from '../../shared/config.js';
import { isPhoneOrTablet } from '../input/touchScreen.js';
import { enableAerialPerspective, setHaze } from './aerialPerspective.js';
import { DAYLIGHT } from './daylight.js';
import { applyGroundUvs, createDirtTexture } from './groundTextures.js';
import { enableLampLight } from './lampLight.js';
import { setNightfall } from './nightfall.js';
import { createSharpness } from './sharpness.js';
import { enableSmoothShadows } from './smoothShadows.js';
import { createScatteredSky } from './sky.js';
import { createSun } from './sun.js';
import { createSurroundings } from './surroundings.js';
import { createBreaks } from '../steps.js';
import { balanceLight, createPlainPicture, getTurn } from './surroundingsPicture.js';
import { weatherMaterial } from './weathering.js';

// Phones are often used in bright light, where dark tar and shade are hard to see.
const EXPOSURE = { usual: 1.12, phone: 1.34 };
// Haze hides the street before it is cut off, which keeps phones from drawing all of it.
const VIEW_DISTANCE = 320;

function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = isPhoneOrTablet() ? EXPOSURE.phone : EXPOSURE.usual;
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
function renderSurroundings(generator, picture, name) {
  balanceLight(picture.image, DAYLIGHT[name].surroundings);
  picture.needsUpdate = true;
  const light = generator.fromEquirectangular(picture);
  picture.dispose();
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
  const sharpness = createSharpness({
    screen: window.devicePixelRatio,
    most: isPhoneOrTablet() ? SHARPNESS.mostOnPhone : SHARPNESS.most,
    onChange: (ratio) => renderer.setPixelRatio(ratio)
  });
  renderer.setPixelRatio(sharpness.getRatio());
  const sun = createSun(scene);

  addGround(scene);

  let lens = { ...CAMERA, ...CAMERA.usualFrame };

  function fitToWindow() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = getVerticalFov(lens, camera.aspect);
    camera.near = lens.near;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  fitToWindow();

  // Changes how wide the camera looks: DRIVER_CAMERA of shared/config.js, or CAMERA with one of its frames.
  function setLens(newLens) {
    lens = newLens;
    fitToWindow();
  }
  window.addEventListener('resize', fitToWindow);

  const loader = new RGBELoader();
  // Kept, because its own shaders take long to build.
  const generator = new THREE.PMREMGenerator(renderer);
  // The skies that have been painted, or are being painted, by the time of day.
  const skies = new Map();
  const surroundings = createSurroundings({
    async load(name) {
      const takeBreak = createBreaks();
      const picture = await loader.loadAsync(`/surroundings/${name}.hdr`);
      await takeBreak();
      return renderSurroundings(generator, picture, name);
    },
    createPlain: (name) => renderSurroundings(generator, createPlainPicture(), name),
    show(light, name) {
      const { sunAcross } = DAYLIGHT[name].surroundings;
      scene.environment = light.texture;
      scene.environmentRotation.y = getTurn(sunAcross, DAYLIGHT[name].light.from);
    }
  });

  function paintSky(name) {
    if (!skies.has(name)) {
      const { sky, clouds } = DAYLIGHT[name];
      skies.set(name, createScatteredSky(sky, clouds));
    }
    return skies.get(name);
  }

  // Gets everything ready for one of the times in daylight.js without showing it. Returns its sky.
  async function prepareTimeOfDay(name) {
    const [sky] = await Promise.all([paintSky(name), surroundings.prepare(name)]);
    return sky;
  }

  // Changes the sky, the haze and all light to a time of day, with what prepareTimeOfDay returned.
  function setTimeOfDay(name, background) {
    const { sky, light, nightfall } = DAYLIGHT[name];
    scene.background = background;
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
    watchSpeed: sharpness.watch,
    setTimeOfDay,
    prepareTimeOfDay,
    holdSurroundings: surroundings.setHeld
  };
}
