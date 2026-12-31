import { loadPicture } from '../../paintedPictures.js';

// The names of the files with the pictures of the ground. The grit is the same on every map.
export const GRIT_FILE = 'ground/grit';
export const getGroundFiles = (mapId) => ({
  mix: `ground/${mapId}-mix`,
  holes: `ground/${mapId}-holes`
});

// A number that changes with the length of the road and with every pothole, to the centimetre. It keeps a file that
// was painted for another map from showing holes where none are felt.
export function getMapMark({ road, lanes, potholes }) {
  const sizes = potholes.flatMap(
    ({ distance, offset, halfWidth, halfLength, depth, shape }) => [
      distance,
      offset,
      halfWidth,
      halfLength,
      depth,
      shape
    ]
  );
  return [road.length, lanes.length, ...sizes].reduce(
    (mark, size) => (Math.imul(mark, 31) + Math.round(size * 100)) >>> 0,
    7
  );
}

// Loads one of them as { data, width, height }, or as undefined if it has to be painted.
async function loadGroundPicture(name, mark) {
  const picture = await loadPicture(name, mark);
  if (!picture) return undefined;
  const { width, height, layers } = picture;
  return { data: layers[0], width, height };
}

// Loads the pictures of a map as { mix, holes, grit }.
export async function loadGroundPictures(map) {
  const files = getGroundFiles(map.id);
  const mark = getMapMark(map);
  const [mix, holes, grit] = await Promise.all([
    loadGroundPicture(files.mix, mark),
    loadGroundPicture(files.holes, mark),
    loadGroundPicture(GRIT_FILE)
  ]);
  return { mix, holes, grit };
}
