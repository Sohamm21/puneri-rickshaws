import { createRandom } from '../../../shared/random.js';
import { pickVariant } from './variants.js';

const SEED = 1818;
const CLOSED_CHANCE = 0.09;
const PALE_SIGN_CHANCE = 0.25;
const PALE_SIGN = '#e6e1d3';

// Which shops keep a glass door shut, and which ones have an open front. The rest can be either.
const GLASS_CHANCE = {
  dining: 1,
  dresses: 0.75,
  gadgets: 0.6,
  travel: 0.9,
  salon: 0.8,
  watches: 0.6,
  shoes: 0.35,
  sweets: 0.2,
  medicines: 0.1,
  snacks: 0
};
const DEFAULT_GLASS_CHANCE = 0.25;
const BOARDS = ['lightBox', 'fascia', 'fascia', 'banner', 'cladding'];
const OPEN_AWNINGS = ['cloth', 'cloth', 'cloth', 'tin', 'none'];
const GLASS_AWNINGS = ['none', 'none', 'cloth'];
const PILLARS = ['tile', 'granite', 'plaster', 'cream', 'steelGrey'];
const STEPS = ['marble', 'granite', 'concrete', 'tile'];
const CLOTHS = ['clothBlue', 'clothGreen', 'clothCream', 'clothMaroon'];

// Some boards have their colours the other way round, so shops of a kind do not look alike.
function chooseColours({ colour, textColour }, isPale) {
  if (!isPale) return { colour, textColour };
  return { colour: textColour ?? PALE_SIGN, textColour: colour };
}

// Decides how one shop looks. It is the same every time, and famous places always do business and
// keep their own colours.
export function planShop(shop) {
  const { distance, side, stock, isFamous = false } = shop;
  const random = createRandom(
    SEED + Math.round(distance * 4) * (side === 'east' ? 2 : 3)
  );
  const pick = (list) => pickVariant(list, random());
  const isClosed = random() < CLOSED_CHANCE && !isFamous;
  const isGlazed = random() < (GLASS_CHANCE[stock] ?? DEFAULT_GLASS_CHANCE);
  const front = isClosed ? 'closed' : isGlazed ? 'glass' : 'open';
  return {
    ...shop,
    ...chooseColours(shop, random() < PALE_SIGN_CHANCE && !isFamous),
    front,
    board: isFamous ? 'lightBox' : pick(BOARDS),
    awning: isFamous ? 'none' : pick(front === 'glass' ? GLASS_AWNINGS : OPEN_AWNINGS),
    cloth: pick(CLOTHS),
    pillars: pick(PILLARS),
    step: pick(STEPS),
    depth: 2.6 + random() * 1.4,
    // The side with the door, the meter and the narrower things.
    doorSide: random() < 0.5 ? -1 : 1,
    luck: random()
  };
}
