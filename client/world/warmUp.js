import { pause } from '../pause.js';

// Milliseconds between two looks at how far the graphics card is.
const CHECK_PAUSE = 40;
// So many shapes at once keep the page busy for a moment only.
const SLICE_SIZE = 25;

const isDrawn = ({ isMesh, isPoints, isLine, isSprite }) =>
  isMesh || isPoints || isLine || isSprite;

// Lets the graphics card prepare the shaders of everything below `root`, hidden or not, side by side
// and without stopping the page. `onProgress` gets the share that is ready, from 0 to 1.
export async function prepareShaders(
  renderer,
  scene,
  camera,
  { root = scene, onProgress } = {}
) {
  if (root === scene) renderer.compile(scene, camera);
  else renderer.compile(root, camera, scene);
  const { programs } = renderer.info;
  const countWaiting = () => programs.filter((program) => !program.isReady()).length;
  for (let left = countWaiting(); left > 0; left = countWaiting()) {
    onProgress?.(1 - left / programs.length);
    await new Promise((resolve) => setTimeout(resolve, CHECK_PAUSE));
  }
}

// Draws `objects` once, wherever they are and even if they are hidden, and none of `others`.
function drawOnce(renderer, scene, camera, { root, objects, others = [] }) {
  const restore = [];

  // Changes some properties of an object until everything has been drawn.
  function change(object, changed) {
    const before = Object.fromEntries(
      Object.keys(changed).map((name) => [name, object[name]])
    );
    restore.push(() => Object.assign(object, before));
    Object.assign(object, changed);
  }

  root.traverse((object) => {
    // Another light would need other shaders. What hangs below a hidden light is drawn as usual.
    if (object.isLight || object.children.some(({ isLight }) => isLight)) return;
    change(object, { visible: true });
    // This would leave out again what the camera cannot see.
    if (object.isLOD) change(object, { autoUpdate: false });
  });
  for (const object of objects) {
    change(object, { frustumCulled: false });
    if (object.isInstancedMesh) {
      // The renderer measures what it draws and remembers that, which would be the size of one copy.
      change(object, {
        count: Math.min(1, object.instanceMatrix.count),
        boundingSphere: object.boundingSphere
      });
    }
  }
  for (const { layers } of others) change(layers, { mask: 0 });
  renderer.render(scene, camera);
  for (const undo of restore.reverse()) undo();
}

// Lists everything below `root` that has a shape.
function listDrawn(root) {
  const drawn = [];
  root.traverse((object) => {
    if (isDrawn(object)) drawn.push(object);
  });
  return drawn;
}

// Draws everything below `root` once, so that the graphics card has all shapes and pictures before
// the player sees them. Otherwise it gets them the moment they first come into view, which stops
// the picture while driving. Only for a few things: this keeps the page busy.
export function warmUp(renderer, scene, camera, root = scene) {
  drawOnce(renderer, scene, camera, { root, objects: listDrawn(root) });
}

// The same for the whole street, a few things at a time with a pause after each.
export async function warmUpSlowly(renderer, scene, camera, onProgress) {
  const drawn = listDrawn(scene);
  for (let start = 0; start < drawn.length; start += SLICE_SIZE) {
    const objects = drawn.slice(start, start + SLICE_SIZE);
    const chosen = new Set(objects);
    const others = drawn.filter((object) => !chosen.has(object));
    drawOnce(renderer, scene, camera, { root: scene, objects, others });
    onProgress?.((start + objects.length) / drawn.length);
    await pause();
  }
}
