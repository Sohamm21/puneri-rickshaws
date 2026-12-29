import { prepareShaders, warmUp } from '../warmUp.js';
import { createRivals } from './index.js';

// Builds the other players when a room first needs them, so that driving alone costs nothing extra, and shows
// them once the graphics card is ready. `getNightfall` says how dark it is now, and `options` are those of
// createRivals.
export function createRivalStage({ renderer, scene, camera, getNightfall, ...options }) {
  let rivals = null;
  // When the autos and the bikes can be shown.
  let autosReady = null;
  let bikesReady = null;

  // Keeps something new hidden until nothing has to stop for it.
  async function prepareGroup(group) {
    group.visible = false;
    await prepareShaders(renderer, scene, camera, { root: group });
    group.visible = true;
    warmUp(renderer, scene, camera, group);
  }

  async function addAutos() {
    rivals = createRivals(options);
    rivals.setNightfall(getNightfall());
    scene.add(rivals.group);
    await prepareGroup(rivals.group);
  }

  async function addBikes() {
    await autosReady;
    await rivals.addBikes(prepareGroup);
    rivals.setNightfall(getNightfall());
  }

  // Gets the autos of the others ready, and with `hasBikes` their bikes as well. Does nothing more if that has
  // been done.
  async function prepare({ hasBikes }) {
    autosReady ??= addAutos();
    if (hasBikes) bikesReady ??= addBikes();
    await Promise.all([autosReady, bikesReady]);
  }

  // Shows the other players as listed by roomConnection.js, or nobody. `viewer` is where they are heard.
  function receive(players, viewer) {
    if (players.length > 0) autosReady ??= addAutos();
    rivals?.receive(players, performance.now() / 1000, viewer);
  }

  return {
    prepare,
    receive,
    update: (...news) => rivals?.update(...news),
    getStates: () => rivals?.getStates() ?? [],
    getBodies: () => rivals?.getBodies() ?? [],
    getPeopleOnRoad: () => rivals?.getPeopleOnRoad() ?? [],
    knock: (id, velocity) => rivals?.knock(id, velocity),
    draw: (...view) => rivals?.draw(...view),
    setNightfall: (amount) => rivals?.setNightfall(amount)
  };
}
