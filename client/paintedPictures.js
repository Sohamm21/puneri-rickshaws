// Some pictures take a slow phone seconds to paint, and they are always the same. So `npm run paint-pictures` paints
// them once, and the page loads them from public/painted/. tools/pictureFiles.js has the list.
//
// A picture is { width, height, layers }, where a layer has four values from 0 to 255 for every pixel. In a file, the
// channels of a layer follow each other as differences to the row before, which packs far smaller. Nothing is lost.
const CHANNELS = 4;
// Whole numbers of 32 bits at the start: the mark, the width, the height, the number of layers, and which of these
// are stored as colours.
const HEADER = 5;
const HEADER_BYTES = HEADER * 4;
const GREEN = 1;
// Red and blue are mostly close to green, so in a colour only the difference to it is stored.
const FOLLOWS_GREEN = [true, false, true, false];
// Milliseconds until the page stops waiting for a file and paints.
const LONGEST_WAIT = 20000;

export const getPictureAddress = (name) => `/painted/${name}.bin`;

// Turns a picture into bytes. `mark` is a number that the page has to know to read it, and `colourLayers` has a bit
// for each layer that is stored as colours.
export function joinPicture({ width, height, layers }, mark, colourLayers) {
  const pixels = width * height;
  const bytes = new Uint8Array(HEADER_BYTES + layers.length * pixels * CHANNELS);
  const header = new DataView(bytes.buffer);
  [mark, width, height, layers.length, colourLayers].forEach((value, i) =>
    header.setUint32(i * 4, value, true)
  );
  let at = HEADER_BYTES;
  layers.forEach((layer, i) => {
    const isColour = (colourLayers >> i) & 1;
    for (let channel = 0; channel < CHANNELS; channel++) {
      const read = (pixel) =>
        layer[pixel * CHANNELS + channel] -
        (isColour && FOLLOWS_GREEN[channel] ? layer[pixel * CHANNELS + GREEN] : 0);
      for (let pixel = 0; pixel < pixels; pixel++) {
        bytes[at++] = read(pixel) - (pixel < width ? 0 : read(pixel - width));
      }
    }
  });
  return bytes;
}

// The opposite of joinPicture. Returns null if the bytes are cut off or have another mark.
export function splitPicture(bytes, mark) {
  if (bytes.length < HEADER_BYTES) return null;
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const [foundMark, width, height, count, colourLayers] = Array.from(
    { length: HEADER },
    (_, i) => header.getUint32(i * 4, true)
  );
  const layerBytes = width * height * CHANNELS;
  if (foundMark !== mark || bytes.length !== HEADER_BYTES + count * layerBytes) {
    return null;
  }
  const rowBytes = width * CHANNELS;
  let at = HEADER_BYTES;
  const layers = Array.from({ length: count }, (_, i) => {
    const layer = new Uint8Array(layerBytes);
    for (let channel = 0; channel < CHANNELS; channel++) {
      for (let to = channel; to < rowBytes; to += CHANNELS) layer[to] = bytes[at++];
      for (let to = rowBytes + channel; to < layerBytes; to += CHANNELS) {
        layer[to] = bytes[at++] + layer[to - rowBytes];
      }
    }
    if ((colourLayers >> i) & 1) {
      for (let to = 0; to < layerBytes; to += CHANNELS) {
        layer[to] += layer[to + GREEN];
        layer[to + 2] += layer[to + GREEN];
      }
    }
    return layer;
  });
  return { width, height, layers };
}

// Whether the address of the page has ?paint in it, for whoever changes how something is painted.
const isPaintingAsked = () => new URLSearchParams(location.search).has('paint');

// Loads a picture by its name. Returns null if there is none that fits, if it takes too long or if the browser is too
// old to unpack it. Whoever needs the picture then paints it.
export async function loadPicture(name, mark = 0) {
  // There is no page in the tests.
  if (!globalThis.location || isPaintingAsked()) return null;
  try {
    const response = await fetch(getPictureAddress(name), {
      signal: AbortSignal.timeout(LONGEST_WAIT)
    });
    if (!response.ok) throw new Error(`the server replied ${response.status}`);
    const unpacked = response.body.pipeThrough(new DecompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(unpacked).arrayBuffer());
    const picture = splitPicture(bytes, mark);
    if (!picture) throw new Error('it is old, run `npm run paint-pictures`');
    return picture;
  } catch (error) {
    console.warn(`The picture ${name} is painted here:`, error.message);
    return null;
  }
}
