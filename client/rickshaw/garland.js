import * as THREE from 'three';
import { createRandom } from '../../shared/random.js';

const CLOTH = [0.85, 0];

// Flowers for garlands at `places` [x, y, z], as parts for recolour.js: tight balls of petals in `colours` in turn,
// each one turned and shaped a little differently. `size` is how far the petals reach, in metres.
export function createFlowers(places, { colours, size }) {
  const random = createRandom(places.length);
  return places.flatMap((place, i) => {
    const own = size * (0.88 + 0.24 * random());
    // Two rough balls through each other look like rows of petals.
    return [1, 0.9].map((share, layer) => {
      const colour = new THREE.Color(colours[i % colours.length]);
      colour.multiplyScalar((layer === 0 ? 0.82 : 1.05) * (0.9 + 0.2 * random()));
      const geometry = new THREE.IcosahedronGeometry(own * share)
        .rotateX(random() * 6)
        .rotateY(random() * 6)
        .translate(...place);
      return { geometry, colour: colour.getHex(), finish: CLOTH };
    });
  });
}
