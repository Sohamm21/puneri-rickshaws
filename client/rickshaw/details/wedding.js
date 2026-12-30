import { loft } from '../../geometry.js';
import { createRandom } from '../../../shared/random.js';
import { getFrontPointAt } from '../frontShape.js';
import { createFlowers } from '../garland.js';
import { getBackPoint, getRoofEdgeY, getRoofHalfWidth, getRoofY } from '../hood.js';
import {
  BRASS,
  CLOTH,
  createRoofRail,
  createSideRibs,
  hang,
  range,
  SIDES,
  strip
} from './shared.js';

const MARIGOLD = [0xe8790c, 0xf0a313];
const ROSE = [0xa3101f, 0x86101c];
const FRINGE = { colour: 0x8e1626, finish: CLOTH };
// The carrier on the roof, with its load of flowers.
const CARRIER = { halfWidth: 0.4, front: 0.1, back: 0.86, height: 0.085 };

// Cloth cut in round pieces that hangs down along the roof on one side, with a gold cord along its edge.
function createFringe(side) {
  const cloth = hang(-0.62, 0.56, 9, 0.062, 6).map(([z, down]) => {
    const x = side * (getRoofHalfWidth(z) + 0.014);
    const y = getRoofEdgeY(z) + 0.01;
    return { top: [x, y, z], bottom: [x + side * 0.012, y - 0.02 - down, z] };
  });
  const lower = cloth.map(({ bottom }) => bottom);
  return [
    { geometry: loft([cloth.map(({ top }) => top), lower]), ...FRINGE },
    { geometry: strip(lower, 0.0045, { sides: 4, steps: 1 }), ...BRASS }
  ];
}

// A heap of flowers inside the carrier, highest in the middle.
function listHeap() {
  const random = createRandom(11);
  const { halfWidth, front, back } = CARRIER;
  return range(9).flatMap((row) =>
    range(9).map((column) => {
      const [across, along] = [(column / 8) * 2 - 1, (row / 8) * 2 - 1];
      const x = across * (halfWidth - 0.05) + (random() - 0.5) * 0.04;
      const z = (front + back) / 2 + along * (0.33 + (random() - 0.5) * 0.03);
      const high = 0.02 + 0.085 * (1 - across ** 2) * (1 - along ** 2);
      return [x, getRoofY(x, z) + high + random() * 0.02, z];
    })
  );
}

// Garlands of marigolds with red roses, as on the car of a bridegroom, and a load of flowers for the wedding on the roof.
export function createWedding() {
  const front = hang(-0.53, 0.53, 4, 0.055, 6).map(([x, down]) =>
    getFrontPointAt(x, 1.552 - down, 0.03)
  );
  const posts = SIDES.flatMap((side) =>
    range(11).map((i) => getFrontPointAt(side * 0.548, 1.5 - i * 0.047, 0.026))
  );
  // Along the top of the back only, so that the canvas below stays free for a text.
  const back = hang(-0.52, 0.52, 5, 0.03, 5).map(([x, down]) =>
    getBackPoint(x, 1.492 - down, 0.036 - 0.3 * Math.max(0, Math.abs(x) - 0.47))
  );
  const tassels = SIDES.flatMap((side) =>
    range(6).map((i) => getBackPoint(side * 0.505, 1.44 - i * 0.046, 0.03))
  );
  const roses = [
    ...[-0.53, -0.265, 0, 0.265, 0.53].map((x) => getFrontPointAt(x, 1.555, 0.045)),
    ...[-0.52, -0.312, -0.104, 0.104, 0.312, 0.52].map((x) =>
      getBackPoint(x, 1.496, 0.05)
    ),
    ...SIDES.map((side) => getBackPoint(side * 0.505, 1.165, 0.04)),
    ...SIDES.map((side) => getFrontPointAt(side * 0.545, 0.985, 0.035))
  ];
  const { halfWidth, front: from, back: to, height } = CARRIER;
  const corners = [
    [-halfWidth, from],
    [halfWidth, from],
    [halfWidth, (from + to) / 2],
    [halfWidth, to],
    [-halfWidth, to],
    [-halfWidth, (from + to) / 2],
    [-halfWidth, from]
  ];
  return [
    ...createFlowers([...front, ...posts, ...back, ...tassels], {
      colours: MARIGOLD,
      size: 0.031
    }),
    ...createFlowers(roses, { colours: ROSE, size: 0.044 }),
    ...createFlowers(listHeap(), {
      colours: [...MARIGOLD, ROSE[0], ...MARIGOLD],
      size: 0.05
    }),
    ...createRoofRail(corners, height, 0.009).map((geometry) => ({ geometry, ...BRASS })),
    ...SIDES.flatMap(createFringe),
    ...createSideRibs({ colour: 0xb98a3c, finish: [0.3, 0.9] })
  ];
}
