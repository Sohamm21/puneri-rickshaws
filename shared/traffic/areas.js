// Sorts things on the map into square areas of `size` metres, so that whoever looks for something close by
// does not have to go through all of them. `getPlace` gives the { x, z } of a thing.
export function sortByArea(things, size, getPlace) {
  const areas = new Map();
  const getKey = (column, row) => column * 100_003 + row;
  for (const thing of things) {
    const { x, z } = getPlace(thing);
    const key = getKey(Math.floor(x / size), Math.floor(z / size));
    if (areas.has(key)) areas.get(key).push(thing);
    else areas.set(key, [thing]);
  }

  // Everything that can be within `size` metres of a place, and some that is further away.
  return function findNear({ x, z }) {
    const [column, row] = [Math.floor(x / size), Math.floor(z / size)];
    const found = [];
    for (let i = column - 1; i <= column + 1; i++) {
      for (let j = row - 1; j <= row + 1; j++) {
        const area = areas.get(getKey(i, j));
        if (area) found.push(...area);
      }
    }
    return found;
  };
}
