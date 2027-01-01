import { createMap as createGameMap } from '../../../shared/street/createMap.js';

// The map of the game without what stands in the way of a shot, as a film crew clears a street. page/main.js puts it into
// `window.filmClears` as { trees, lamps, … }, each with names such as 'E575': the side, and the metres along the road.
export function createMap(...definition) {
  const map = createGameMap(...definition);
  for (const [kind, names] of Object.entries(window.filmClears ?? {}))
    map.layout[kind] = map.layout[kind].filter(({ x, z }) => {
      const { distance, offset } = map.road.nearest(x, z);
      return !names.includes(`${offset < 0 ? 'W' : 'E'}${Math.round(distance)}`);
    });
  return map;
}
