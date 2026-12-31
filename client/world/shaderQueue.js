import { patientPause } from '../patientPause.js';

// Milliseconds between two looks at how far the graphics card is.
const CHECK_PAUSE = 15;
// So many shaders are begun together where the page cannot see when a single one is ready. Whatever else the page wants
// from the graphics card meanwhile, such as drawing the menu, may have to wait for all of them.
const MOST_AT_ONCE = 3;

const wait = () => new Promise((resolve) => setTimeout(resolve, CHECK_PAUSE));

const isDrawn = ({ isMesh, isPoints, isLine, isSprite }) =>
  isMesh || isPoints || isLine || isSprite;

// Lists everything below `root` that has a shape.
export function listDrawn(root) {
  const drawn = [];
  root.traverse((object) => {
    if (isDrawn(object)) drawn.push(object);
  });
  return drawn;
}

// Things that look alike in this need the same shaders.
const describeShaders = ({ material, isInstancedMesh, instanceColor }) =>
  [material]
    .flat()
    .map(({ uuid }) => `${uuid} ${Boolean(isInstancedMesh)} ${Boolean(instanceColor)}`)
    .join();

// Settles once the graphics card has worked through everything that it was given until now, without stopping the page.
// Some go on with the shaders after that.
async function waitForCard(gl) {
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  // There is none once the picture is lost.
  if (!mark) return;
  gl.flush();
  while (gl.getSyncParameter(mark, gl.SYNC_STATUS) === gl.UNSIGNALED) await wait();
  gl.deleteSync(mark);
}

// Lets the graphics card prepare shaders while the page goes on with other work, such as building the rest of the street.
//
// `add(root)` takes everything below `root`, hidden or not, that it does not know yet. By then its materials must be
// finished, and all lights, the surroundings and the haze must be in the scene, because the shaders depend on them.
// `finish(onProgress)` settles once all are ready, and tells the share of them until then, from 0 to 1.
export function createShaderQueue(renderer, scene, camera) {
  const gl = renderer.getContext();
  const { programs } = renderer.info;
  // Some phones, as the Galaxy S8, cannot tell when a shader is ready. They stop the page once it asks for one that is
  // not, so there it asks as late as possible.
  const canAsk = renderer.extensions.has('KHR_parallel_shader_compile');
  const known = new Set();
  const waiting = [];
  let isWorking = false;
  let work = Promise.resolve();

  function begin(object) {
    // The lights come from the scene, so this must not count them again.
    const alone = { traverse: (visit) => visit(object), traverseVisible: () => {} };
    renderer.compile(alone, camera, scene);
  }

  async function prepareAll() {
    isWorking = true;
    while (waiting.length > 0) {
      waiting.splice(0, canAsk ? 1 : MOST_AT_ONCE).forEach(begin);
      if (!canAsk) await waitForCard(gl);
      await patientPause();
    }
    isWorking = false;
  }

  function add(root) {
    for (const object of listDrawn(root)) {
      const key = describeShaders(object);
      if (known.has(key)) continue;
      known.add(key);
      waiting.push(object);
    }
    if (!isWorking) work = prepareAll();
  }

  // Waits for one shader after the other, with a pause for the page after each.
  async function askForEach(onProgress) {
    for (const [i, program] of [...programs].entries()) {
      program.getUniforms();
      onProgress?.((i + 1) / programs.length);
      await patientPause();
    }
  }

  // Looks again and again until all are ready.
  async function watchAll(onProgress) {
    const countWaiting = () => programs.filter((program) => !program.isReady()).length;
    for (let left = countWaiting(); left > 0; left = countWaiting()) {
      onProgress?.(1 - left / programs.length);
      await wait();
    }
  }

  async function finish(onProgress) {
    await work;
    await (canAsk ? watchAll : askForEach)(onProgress);
  }

  return { add, finish };
}
