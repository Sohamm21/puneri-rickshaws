import * as THREE from 'three';
import { createPaintBoard } from './paintBoard.js';

const ANISOTROPY = 8;
// Phones have little memory and small screens, so they get pictures of half the size.
const SMALL_SCREEN = 500;

// Paints a picture in steps, `size` times as large as its `atlas` says. `painters` has a function for every area to
// paint, by its name. The result is { width, height, colours, details }, where the details are the slope across and
// up, the roughness and the metalness of every pixel.
export function* paintAreasInSteps(atlas, painters, size) {
  const board = createPaintBoard(atlas.width * size, atlas.height * size);
  const details = new Uint8ClampedArray(board.width * board.height * 4).fill(128);
  for (const [name, place] of atlas.listAreas(size)) {
    const area = board.createArea(place);
    painters[name]?.(area);
    area.finish(details);
    yield;
  }
  return { width: board.width, height: board.height, colours: board.colours, details };
}

// Does all steps at once, and returns the picture.
export function finishSteps(steps) {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

function createTexture(pixels, { width, height }, colorSpace) {
  const texture = new THREE.DataTexture(new Uint8Array(pixels.buffer), width, height);
  Object.assign(texture, {
    colorSpace,
    anisotropy: ANISOTROPY,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    needsUpdate: true
  });
  return texture;
}

function getSize() {
  const { screen } = globalThis;
  return !screen || Math.min(screen.width, screen.height) < SMALL_SCREEN ? 0.5 : 1;
}

// Keeps the pictures of vehicles by name, as textures { colours, details } for carMaterial.js.
// `paintInSteps(name, size)` gives the steps that paint one.
export function createPictureStore(paintInSteps) {
  const pictures = new Map();

  function keep(name, picture) {
    pictures.set(name, {
      colours: createTexture(picture.colours, picture, THREE.SRGBColorSpace),
      details: createTexture(picture.details, picture, THREE.NoColorSpace)
    });
  }

  // The picture of that name, painted now if `prepare` has not.
  function get(name) {
    if (!pictures.has(name)) keep(name, finishSteps(paintInSteps(name, getSize())));
    return pictures.get(name);
  }

  // Paints pictures with many breaks, so that the page does not freeze.
  async function prepare(names, pause) {
    for (const name of names) {
      if (pictures.has(name)) continue;
      const steps = paintInSteps(name, getSize());
      let step = steps.next();
      while (!step.done) {
        await pause();
        step = steps.next();
      }
      keep(name, step.value);
    }
  }

  return { get, prepare };
}
