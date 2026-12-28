const CELL = 40;

// Finds the outlines near a place without looking at all of them. `add` takes anything with an
// `outline`, and `near` returns everything that may be within `reach` metres.
export function createOutlineIndex() {
  const cells = new Map();

  function forEachCell(minX, maxX, minZ, maxZ, visit) {
    for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++) {
      for (let j = Math.floor(minZ / CELL); j <= Math.floor(maxZ / CELL); j++) {
        visit(`${i},${j}`);
      }
    }
  }

  function add(building) {
    const [xs, zs] = [0, 1].map((axis) => building.outline.map((corner) => corner[axis]));
    forEachCell(
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...zs),
      Math.max(...zs),
      (key) => {
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(building);
      }
    );
  }

  function near(x, z, reach) {
    const found = new Set();
    forEachCell(x - reach, x + reach, z - reach, z + reach, (key) =>
      cells.get(key)?.forEach((building) => found.add(building))
    );
    return [...found];
  }

  return { add, near };
}
