import { createCanvasTexture } from '../../canvasTexture.js';
import { drawCounterPicture } from './shopCounters.js';
import { drawShelfPicture, PICTURE, SHELVES } from './shopShelves.js';

// One picture of the inside for each kind of `stock` that a shop can have. The last is a shutter.
export const STOCKS = Object.keys(SHELVES);
export const PICTURE_COLUMNS = 4;
export const PICTURE_ROWS = (STOCKS.length * 2) / PICTURE_COLUMNS;
const SEED = 300;

let shopPictures = null;

// All insides in one texture, which roomShader.js looks things up in: first the back walls, then
// in the same order what stands in front of them.
export function getShopPictures() {
  shopPictures ??= createCanvasTexture(
    PICTURE.width * PICTURE_COLUMNS,
    PICTURE.height * PICTURE_ROWS,
    (context) => {
      const pictures = [
        ...STOCKS.map((stock, i) => () => drawShelfPicture(context, stock, SEED + i)),
        ...STOCKS.map((stock, i) => () => drawCounterPicture(context, stock, SEED + i))
      ];
      pictures.forEach((draw, i) => {
        const x = (i % PICTURE_COLUMNS) * PICTURE.width;
        const y = Math.floor(i / PICTURE_COLUMNS) * PICTURE.height;
        context.save();
        context.beginPath();
        context.rect(x, y, PICTURE.width, PICTURE.height);
        context.clip();
        context.translate(x, y);
        draw();
        context.restore();
      });
    }
  );
  return shopPictures;
}
