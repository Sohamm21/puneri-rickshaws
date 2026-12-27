// Draws everything once, wherever it is and even if it is hidden, so that the graphics card has
// all shapes, pictures and shaders before the player starts. Otherwise it gets them the moment
// they first come into view, which stops the picture while driving.
export function warmUp(renderer, scene, camera) {
  const restore = [];

  // Changes some properties of an object until everything has been drawn.
  function change(object, changed) {
    const before = Object.fromEntries(
      Object.keys(changed).map((name) => [name, object[name]])
    );
    restore.push(() => Object.assign(object, before));
    Object.assign(object, changed);
  }

  scene.traverse((object) => {
    // Another light would need other shaders. What hangs below a hidden light is drawn as usual.
    if (object.isLight || object.children.some(({ isLight }) => isLight)) return;
    change(object, { visible: true, frustumCulled: false });
    // These would leave out again what the camera cannot see.
    if (object.isLOD) change(object, { autoUpdate: false });
    if (object.isInstancedMesh) {
      change(object, { count: Math.min(1, object.instanceMatrix.count) });
    }
  });
  renderer.render(scene, camera);
  for (const undo of restore.reverse()) undo();
}
