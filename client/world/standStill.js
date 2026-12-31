// Works out once where everything below `root` is, and saves doing it again for every picture. Only for things that
// never get another position, rotation or scale. Copies of an instanced mesh may still move. Returns `root`.
export function standStill(root) {
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    object.matrixAutoUpdate = false;
  });
  return root;
}
