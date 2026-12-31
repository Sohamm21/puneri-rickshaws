import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { CAMERA, WORLD } from '../../shared/config.js';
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
import { enableSimpleReflections } from './simpleReflections.js';
import { createSurroundings } from './surroundings.js';
import { createSurroundingsLight } from './surroundingsLight.js';
import { createBreaks } from '../steps.js';
import { balanceLight, createPlainPicture, getTurn } from './surroundingsPicture.js';
import { weatherMaterial } from './weathering.js';

// Phones are often used in bright light, where dark tar and shade are hard to see.
const EXPOSURE = { usual: 1.12, phone: 1.34 };

function createRenderer(container, { hasShadows }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = isPhoneOrTablet() ? EXPOSURE.phone : EXPOSURE.usual;
  enableSmoothShadows();
  enableAerialPerspective();
  enableLampLight();
  enableSimpleReflections();
  renderer.shadowMap.enabled = hasShadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  return renderer;
}

// Turns a picture of the surroundings into light for all materials, with the brightness and colour that
// daylight.js wants at this time of day.
function renderSurroundings(renderer, generator, picture, name) {
  const { surroundings, light } = DAYLIGHT[name];
  balanceLight(picture.image, surroundings);
  picture.needsUpdate = true;
  const turn = getTurn(surroundings.sunAcross, light.from);
  return createSurroundingsLight(renderer, generator, picture, turn);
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

// Sky, light, camera and renderer, with the numbers of quality.js.
export function createScene(container, quality) {
  const scene = new THREE.Scene();
  // It never moves itself. Otherwise the renderer would place everything in it anew for every picture.
  scene.matrixAutoUpdate = false;
  // Its colours come from setHaze, and setQuality says where it ends.
  scene.fog = new THREE.Fog(0xffffff, 60);
  const camera = new THREE.PerspectiveCamera(CAMERA.verticalFov, 1, CAMERA.near);
  const renderer = createRenderer(container, quality);
  let sharpness = null;
  const sun = createSun(scene, quality);

  addGround(scene);

  let lens = { ...CAMERA, ...CAMERA.usualFrame };

  function fitToWindow() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = getVerticalFov(lens, camera.aspect);
    camera.near = lens.near;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // Whether the sun has had shadows on this page, and the shaders for them are there.
  const hasShadowShaders = () => renderer.shadowMap.enabled;

  // Turns the shadows of the sun on or off. The first time that they are on, all shaders have to be prepared again.
  function setShadows(isOn) {
    if (isOn) renderer.shadowMap.enabled = true;
    // Nothing is drawn into the picture of the shadows while they are off.
    renderer.shadowMap.autoUpdate = isOn;
    sun.setShadows(isOn);
  }

  // Changes how far one can see and how sharp the picture is, also while the street is shown.
  function setQuality({ viewDistance, mostSharpness }) {
    // Haze hides the street before it is cut off there, which keeps phones from drawing all of it.
    scene.fog.far = viewDistance;
    camera.far = viewDistance;
    sharpness = createSharpness({
      screen: window.devicePixelRatio,
      most: isPhoneOrTablet() ? mostSharpness.phone : mostSharpness.usual,
      onChange: (ratio) => renderer.setPixelRatio(ratio)
    });
    renderer.setPixelRatio(sharpness.getRatio());
    fitToWindow();
  }
  setQuality(quality);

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
  // Whether things are lit by the full surroundings or the cheap ones, and what lights them now.
  let hasFullReflections = quality.hasFullSurfaces;
  let shownLight = null;
  const surroundings = createSurroundings({
    async load(name) {
      const takeBreak = createBreaks();
      const picture = await loader.loadAsync(`/surroundings/${name}.hdr`);
      await takeBreak();
      const light = renderSurroundings(renderer, generator, picture, name);
      await takeBreak();
      light.prepare(hasFullReflections);
      return light;
    },
    createPlain: (name) =>
      renderSurroundings(renderer, generator, createPlainPicture(), name),
    show(light) {
      shownLight = light;
      light.show(scene, hasFullReflections);
    }
  });

  // Changes between the two kinds of light from the surroundings. The first time, all shaders have to be prepared again.
  function setReflections(isFull) {
    if (isFull === hasFullReflections) return;
    hasFullReflections = isFull;
    shownLight?.show(scene, isFull);
  }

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
    setQuality,
    hasShadowShaders,
    setShadows,
    setReflections,
    watchSpeed: (frameTime) => sharpness.watch(frameTime),
    setTimeOfDay,
    prepareTimeOfDay,
    holdSurroundings: surroundings.setHeld
  };
}
