// Keeps the photos of real surroundings, one for each time of day, that light the street and show
// in reflections. Each is fetched when its time is first shown.
// `load(name)` promises the light of a photo, `createPlain(name)` makes an even light for while
// there is none, and `show(light, name)` puts one of them on the street. A light can be disposed.
export function createSurroundings({ load, createPlain, show }) {
  const loaded = new Map();
  const loading = new Map();
  let chosen = null;
  let plain = null;
  let isHeld = false;

  // Fetches a photo. Without it the street is only plainer, so failing does not stop the game, and
  // the next time that it is chosen it is tried again.
  function prepare(name) {
    if (loaded.has(name)) return Promise.resolve();
    if (!loading.has(name)) {
      const attempt = load(name)
        .then((light) => loaded.set(name, light))
        .catch((error) => console.warn(`The ${name} surroundings did not load.`, error))
        .finally(() => loading.delete(name));
      loading.set(name, attempt);
    }
    return loading.get(name);
  }

  // Replaces the plain light if the photo for it has come.
  function showLoaded() {
    if (isHeld || !plain || !loaded.has(chosen)) return;
    show(loaded.get(chosen), chosen);
    plain.dispose();
    plain = null;
  }

  // Shows the surroundings of a time of day, plain ones at first if the photo is not there yet.
  async function choose(name) {
    chosen = name;
    const before = plain;
    plain = loaded.has(name) ? null : createPlain(name);
    show(plain ?? loaded.get(name), name);
    before?.dispose();
    await prepare(name);
    // By now another time may have been chosen, and then its own photo is what counts.
    showLoaded();
  }

  // Holds back a photo that comes late, because reflections must not change while driving.
  function setHeld(isOn) {
    isHeld = isOn;
    showLoaded();
  }

  return { prepare, choose, setHeld };
}
