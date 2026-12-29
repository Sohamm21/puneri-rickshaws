import * as THREE from 'three';
import { PERSON_KINDS } from './personModel.js';
import { pickVariant } from './variants.js';

// Each next one is this share of the palette further on, so those in a row are never alike.
const GOLDEN_SHARE = 0.618034;
const toColours = (values) => values.map((value) => new THREE.Color(value));
const TROUSERS = toColours([
  0x37435a, 0x23262d, 0x6b7f98, 0x6d6350, 0x4b4a45, 0x8a7d66, 0x2c3340, 0x57606b
]);

// What people wear, in the order of PERSON_KINDS: `first` for the shirt, kurta or saree and `second` for
// the trousers, stole or blouse. Washed and sunned, but as mixed as on the real street.
const WARDROBES = [
  {
    first: toColours([
      0xb8b4a8, 0x2b2d31, 0x8c2f2b, 0x3c5f86, 0x5d7a4c, 0xc08a35, 0x6d4a75, 0x2f6d6c,
      0xa9553a, 0x7f8790, 0xc7b98f
    ]),
    second: TROUSERS
  },
  {
    first: toColours([
      0xb5476a, 0x2f7f78, 0xc79a3a, 0x5a4a8c, 0xd0c4b0, 0x9c3a32, 0x4d7d4a, 0x3a5d94,
      0xc77a5c, 0x7a3560
    ]),
    second: toColours([0xcdb98c, 0x7d2b45, 0x2d4f6b, 0xb9763a, 0x4c6b47, 0xb7b0a6])
  },
  {
    first: toColours([
      0xc9a0a0, 0x34363b, 0x7da0a8, 0xb04a4a, 0xd2cbbb, 0x7f6aa0, 0x4c7a5e, 0xc79443,
      0x3f5a80
    ]),
    second: TROUSERS
  },
  {
    first: toColours([
      0xb9c4cc, 0xc9c3b2, 0x8fa8bf, 0xb7a6b8, 0x9db09a, 0x6e7f95, 0xc2aa88, 0x7b4b48,
      0xa8aeb0
    ]),
    second: toColours([0x776a53, 0x35373c, 0x4d5563, 0x5b4a3b, 0x8d8a80, 0x2a3142])
  },
  {
    first: toColours([
      0x1f6b5c, 0xb0432f, 0xc0912c, 0x2f4f8a, 0x9a2f5b, 0x5f7d35, 0x5a3672, 0xc46a4a,
      0x2b7a94, 0x7c2430, 0xb99aa0
    ]),
    second: toColours([0x8a6a1f, 0x2a3f63, 0x6b1f2f, 0x23513f, 0x2b2529, 0xa3553a])
  },
  {
    first: toColours([
      0xd0cab8, 0xb58a4a, 0x8fa3b5, 0xc7b38a, 0x7d8f70, 0xb8b6b0, 0x9a5b45, 0x5f6f86
    ]),
    second: null
  }
];

// Who follows whom along the footpath, as [number of PERSON_KINDS, whether they go without their bag,
// stole or cap]. No two neighbours are of the same kind.
const DECK = [
  [0, false],
  [1, false],
  [3, false],
  [2, true],
  [0, true],
  [4, false],
  [3, false],
  [1, true],
  [5, false],
  [2, false],
  [0, true],
  [3, false],
  [4, false],
  [5, true],
  [1, false]
];
// Women are a little shorter.
const WOMAN_HEIGHT = 0.95;

// The one of a list that is `count` golden steps on.
const pick = (list, count, start) =>
  list[Math.floor(((start + count * GOLDEN_SHARE) % 1) * list.length)];

// Dresses `people`, listed in the order in which they stand along the road, so that nobody looks like
// their neighbours. With `mayChangeKind` they also get another model. Nobody in a saree sits, because its
// cloth cannot bend, and nobody with `isAtWork` wears a bag. Changes them and returns the list.
export function spreadLooks(people, { mayChangeKind = false } = {}) {
  const counts = PERSON_KINDS.map(() => 0);
  let next = 0;
  for (const person of people) {
    let isBare = person.pattern % 0.2 < 0.08;
    if (mayChangeKind) {
      while (person.isSitting && PERSON_KINDS[DECK[next % DECK.length][0]].isSaree)
        next++;
      const [number, isWithout] = DECK[next % DECK.length];
      next++;
      person.look = (number + 0.5) / PERSON_KINDS.length;
      isBare = isWithout;
    }
    const kind = pickVariant(PERSON_KINDS, person.look);
    const number = PERSON_KINDS.indexOf(kind);
    const { first, second } = WARDROBES[number];
    const count = counts[number]++;
    person.shirt = pick(first, count, 0.05);
    if (second) person.second = pick(second, count, 0.4).getHex();
    // The second colour of a saree is its blouse, which nobody goes without.
    person.isBare = (isBare || Boolean(person.isAtWork)) && !kind.isSaree;
    person.bag = 1 + (count % 9);
    if (kind.isWoman && mayChangeKind) person.height *= WOMAN_HEIGHT;
  }
  return people;
}
