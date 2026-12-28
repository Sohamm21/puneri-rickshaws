import { WALL_STYLES } from '../street/laneWalls.js';

const HOME_WALLS = WALL_STYLES.filter(({ top }) => top !== 'sheets');
const COLLEGE_WALLS = [
  { material: 'stone', base: 1.5 },
  { material: 'stone', base: 0.7, top: 'railing' },
  { material: 'cream', base: 1.8 }
];
const PARK_WALLS = [{ material: 'stone', base: 0.6, top: 'railing' }];
const PLAIN_WALLS = [{ material: 'cream', base: 1.5 }, ...COLLEGE_WALLS];

const SHOP_WIDTH = 5.6;
const SHOWROOM_WIDTH = 8.4;

// The kinds of street that a road can be. Pairs are the least and the most, in metres or floors.
// - `plot`: the buildings that are made up where the map has none, `gap` metres apart and `setback`
//   behind the wall. Those with shops always stand close to it. A character without one has none.
// - `shopShare`: how many buildings have shops, which are one of `shopWidths` wide.
// - `openGap`: the longest stretch between two shops that stays open instead of getting a wall.
// - `walls`: the styles of compound wall, as in laneWalls.js, and `gateChance` for each piece of it.
// - `bushes`: how many metres behind the wall bushes grow, one row for each number.
export const CHARACTERS = {
  shops: {
    plot: { width: [9, 15], depth: 10, gap: 0, setback: [2.6, 3.2], levels: [2, 5] },
    shopShare: 0.9,
    shopWidths: [SHOP_WIDTH],
    openGap: 12,
    walls: HOME_WALLS,
    gateChance: 0.5,
    bushes: [2.4]
  },
  bigShops: {
    plot: { width: [14, 24], depth: 14, gap: 0, setback: [2.6, 3.4], levels: [3, 7] },
    shopShare: 1,
    shopWidths: [SHOP_WIDTH, SHOWROOM_WIDTH],
    openGap: 24,
    walls: PLAIN_WALLS,
    gateChance: 0.5,
    bushes: [2.4]
  },
  offices: {
    plot: { width: [17, 28], depth: 14, gap: 4, setback: [5, 8], levels: [5, 10] },
    shopShare: 0.2,
    shopWidths: [SHOWROOM_WIDTH],
    openGap: 10,
    walls: PLAIN_WALLS,
    gateChance: 0.6,
    bushes: [2]
  },
  institution: {
    plot: { width: [20, 34], depth: 13, gap: 7, setback: [10, 15], levels: [2, 4] },
    shopShare: 0,
    walls: COLLEGE_WALLS,
    gateChance: 0.15,
    bushes: [3, 6]
  },
  hostels: {
    plot: { width: [15, 24], depth: 12, gap: 3, setback: [3.5, 6], levels: [3, 5] },
    shopShare: 0.2,
    shopWidths: [SHOP_WIDTH],
    openGap: 10,
    walls: HOME_WALLS,
    gateChance: 0.5,
    bushes: [2]
  },
  hotels: {
    plot: { width: [13, 20], depth: 12, gap: 2, setback: [3, 5], levels: [3, 5] },
    shopShare: 0.6,
    shopWidths: [SHOP_WIDTH, SHOWROOM_WIDTH],
    openGap: 10,
    walls: HOME_WALLS,
    gateChance: 0.6,
    bushes: [2]
  },
  oldPune: {
    plot: { width: [9, 15], depth: 10, gap: 2.5, setback: [3.2, 6], levels: [1, 4] },
    shopShare: 0.3,
    shopWidths: [SHOP_WIDTH],
    openGap: 8,
    walls: HOME_WALLS,
    gateChance: 0.6,
    bushes: [1.8]
  },
  homes: {
    plot: { width: [9, 15], depth: 10, gap: 2.5, setback: [3, 6], levels: [1, 3] },
    shopShare: 0,
    walls: HOME_WALLS,
    gateChance: 0.6,
    bushes: [1.8]
  },
  park: {
    plot: null,
    shopShare: 0,
    walls: PARK_WALLS,
    gateChance: 0.06,
    bushes: [3, 8, 14]
  }
};

const DEFAULT_CHARACTER = CHARACTERS.homes;

// What the road is like at a place along one of its sides, from the `places` of the route.
export function getCharacter({ places = [] }, side, along) {
  const part = places.findLast(
    ({ side: onlySide = side, from = -Infinity, to = Infinity }) =>
      onlySide === side && along >= from && along < to
  );
  return part ? CHARACTERS[part.character] : DEFAULT_CHARACTER;
}
