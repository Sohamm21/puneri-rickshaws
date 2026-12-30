import { getBikePaint, getRiderPaint } from '../bike/bikePaints.js';
import { getAutoPaint, getTextColours } from '../rickshaw/autoPaints.js';

// The colours of every look as plain data, for samples in the menu. The models use the same ones.

// What the classic ones are painted in, as in materials.js and paint.js.
const AUTO = { paint: 0x101114, yellow: 0xf2a100 };
const BIKE = { gloss: 0x08090b, body: 0xf2ab05 };
// What stands out on an auto besides its paint, if it is not the text on its back.
const AUTO_DETAILS = {
  classic: '#2b2d2f',
  wedding: '#e8790c',
  night: '#ffa238',
  royal: '#c9973a',
  old: '#54797c'
};

// Where a picture on the paint tells more than a second paint does: the jasmine on both.
const SECONDS = { auto: { night: '#f4f2e8' }, bike: { night: '#f4f2e8' } };

const toStyle = (colour) => `#${colour.toString(16).padStart(6, '0')}`;

// The { main, second, detail } colours of a look of shared/looks.js as '#rrggbb'. `vehicle` is 'auto' or 'bike', and
// `id` the one of its look. The detail of a bike is the helmet of its rider.
export function getSwatches(vehicle, id) {
  if (vehicle === 'bike') {
    const { gloss, body } = getBikePaint(id);
    return {
      main: toStyle(gloss?.colour ?? BIKE.gloss),
      second: SECONDS.bike[id] ?? toStyle(body?.colour ?? BIKE.body),
      detail: toStyle(getRiderPaint(id).helmet)
    };
  }
  const { paint, yellow } = getAutoPaint(id);
  return {
    main: toStyle(paint?.colour ?? AUTO.paint),
    second: SECONDS.auto[id] ?? toStyle(yellow?.colour ?? AUTO.yellow),
    detail: AUTO_DETAILS[id] ?? getTextColours(id).ground
  };
}
