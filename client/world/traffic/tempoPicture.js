import { paintHeadLamp, paintTailLamp } from '../street/carLampPaint.js';
import {
  createPictureStore,
  finishSteps,
  paintAreasInSteps
} from '../street/pictureStore.js';
import { paintPlate } from '../street/platePaint.js';
import {
  paintBedSide,
  paintFloor,
  paintSteelWheel,
  paintTailBoard,
  paintTape
} from './tempoBedPaint.js';
import { paintCabBack, paintCabFront, paintCabSide, paintRoof } from './tempoCabPaint.js';
import {
  paintCartonSide,
  paintCartonTop,
  paintCrate,
  paintProduce,
  paintSack,
  paintTarpaulin
} from './tempoLoadPaint.js';
import { TEMPO_LOOKS } from './tempoLooks.js';
import { HEAD_LAMP, TAIL_LAMP, TEMPO } from './tempoShape.js';

const PAINTERS = {
  bed: paintBedSide,
  wheel: paintSteelWheel,
  tailBoard: paintTailBoard,
  back: paintCabBack,
  roof: paintRoof,
  tape: paintTape,
  front: paintCabFront,
  side: paintCabSide,
  tarpaulin: paintTarpaulin,
  cartonSide: paintCartonSide,
  cartonTop: paintCartonTop,
  sack: paintSack,
  crate: paintCrate,
  produce: paintProduce,
  planks: paintFloor,
  headLamp: (area) => paintHeadLamp(area, HEAD_LAMP),
  tailLamp: (area) => paintTailLamp(area, TAIL_LAMP)
};
// Goods vehicles have yellow plates, like taxis.
TEMPO_LOOKS.forEach(({ number }, i) => {
  PAINTERS[`plate${i}`] = (area) => paintPlate(area, { number, isTaxi: true });
});

const NAME = 'tempo';
const paintInSteps = (name, size) => paintAreasInSteps(TEMPO.atlas, PAINTERS, size);

// The one picture that all tempos share, `size` times as large as in tempoShape.js.
export const paintTempo = (size) => finishSteps(paintInSteps(NAME, size));

// The file with this picture.
export const TEMPO_FILE = 'vehicles/tempo';
const pictures = createPictureStore(paintInSteps, { [NAME]: TEMPO_FILE });

// The picture as textures { colours, details }, painted now if `prepareTempoPicture` has not.
export const getTempoPicture = () => pictures.get(NAME);

// Starts to load it, for prepareTempoPicture.
export const requestTempoPicture = () => pictures.request([NAME]);

// Gets it ready with many breaks, so that the page does not freeze.
export const prepareTempoPicture = (pause) => pictures.prepare([NAME], pause);
