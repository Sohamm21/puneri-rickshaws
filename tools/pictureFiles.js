import { gunzipSync, gzipSync } from 'node:zlib';
import {
  getPictureAddress,
  joinPicture,
  splitPicture
} from '../client/paintedPictures.js';
import { CAR_FILES, paintCar } from '../client/world/street/carPicture.js';
import { paintGrit } from '../client/world/street/gritTexture.js';
import { paintGroundMix } from '../client/world/street/groundMix.js';
import {
  getGroundFiles,
  getMapMark,
  GRIT_FILE
} from '../client/world/street/groundPictures.js';
import { SMALL_SIZE } from '../client/world/street/pictureStore.js';
import { paintHoles } from '../client/world/street/potholeAtlas.js';
import { paintTempo, TEMPO_FILE } from '../client/world/traffic/tempoPicture.js';
import { loadMap, MAPS } from '../shared/maps/index.js';

const fromGround = ({ data, width, height }) => ({ width, height, layers: [data] });
const fromVehicle = ({ colours, details, width, height }) => ({
  width,
  height,
  layers: [colours, details]
});

// The pictures of the ground of one map.
function listGround(mapId) {
  const map = loadMap(mapId);
  const mark = getMapMark(map);
  const files = getGroundFiles(mapId);
  return [
    { name: files.mix, mark, paint: () => fromGround(paintGroundMix(map)) },
    { name: files.holes, mark, paint: () => fromGround(paintHoles(map.potholes)) }
  ];
}

// Every picture that is painted ahead, as { name, mark, paint }.
export const PICTURE_FILES = [
  ...Object.keys(MAPS).flatMap(listGround),
  { name: GRIT_FILE, mark: 0, paint: () => fromGround(paintGrit()) },
  ...Object.entries(CAR_FILES).map(([shape, name]) => ({
    name,
    mark: 0,
    paint: () => fromVehicle(paintCar(shape, SMALL_SIZE))
  })),
  { name: TEMPO_FILE, mark: 0, paint: () => fromVehicle(paintTempo(SMALL_SIZE)) }
];

// Where the file of a picture is on this computer.
export const getPicturePath = (name) =>
  new URL(`../public${getPictureAddress(name)}`, import.meta.url);

// Packs a picture. Whether a layer is smaller as colours is simply tried out.
export function packPicture(picture, mark) {
  const { width, height, layers } = picture;
  const pack = (some, colourLayers) =>
    gzipSync(joinPicture({ width, height, layers: some }, mark, colourLayers), {
      level: 9
    });
  const colourLayers = layers.reduce(
    (bits, layer, i) =>
      pack([layer], 1).length < pack([layer], 0).length ? bits | (1 << i) : bits,
    0
  );
  return pack(layers, colourLayers);
}

export const unpackPicture = (file, mark) => splitPicture(gunzipSync(file), mark);
