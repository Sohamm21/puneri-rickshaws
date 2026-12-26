import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { CAMPUSES } from '../../../shared/map/fcRoadPlaces.js';
import { signedOffset } from '../../../shared/map/streetLayout.js';
import { createRandom } from '../../../shared/random.js';
import { createInstances, mergeColoured } from '../../geometry.js';
import { findFrontage } from './frontages.js';
import { pole } from './pole.js';
import { createVariants } from './variants.js';

const SEED = 88;
const MIN_ROOM = 1.6;
// People stand behind the bollards, where a rickshaw cannot reach them.
const OFFSET = STREET.boundaryOffset + 0.6;
const OUTFITS = [
  { top: 0xb8433a, legs: 0x2c3548, isLong: false },
  { top: 0xd9d6cc, legs: 0x3b3a38, isLong: false },
  { top: 0x3c7a72, legs: 0x3c7a72, isLong: true },
  { top: 0xc98a2a, legs: 0x9c2c4f, isLong: true },
  { top: 0x4a5f8c, legs: 0x5a5048, isLong: false }
];

function createPerson({ top, legs, isLong }) {
  const lower = isLong
    ? [pole([0, 0.05, 0], [0, 0.95, 0], 0.22, 0.17)]
    : [-0.09, 0.09].map((x) => pole([x, 0, 0], [x, 0.9, 0], 0.075, 0.09));
  const head = new THREE.OctahedronGeometry(0.13, 1).translate(0, 1.58, 0);
  const hair = new THREE.OctahedronGeometry(0.14, 0).translate(0, 1.62, -0.03);
  const colours = {
    legs,
    top,
    skin: 0x8d5f42,
    hair: 0x1a1614
  };
  return mergeColoured(colours, [
    {
      legs: lower,
      top: [
        pole([0, 0.85, 0], [0, 1.4, 0], 0.17, 0.2),
        pole([0, 1.4, 0], [0, 1.47, 0], 0.2, 0.05),
        pole([-0.2, 1.38, 0], [-0.27, 1.1, 0.04], 0.055),
        pole([0.2, 1.38, 0], [0.27, 1.1, 0.04], 0.055)
      ],
      skin: [
        head,
        pole([-0.27, 1.1, 0.04], [-0.2, 0.88, 0.16], 0.04),
        pole([0.27, 1.1, 0.04], [0.2, 0.95, 0.2], 0.04)
      ],
      hair: [hair]
    }
  ]);
}

function placePeople(road, buildings, openings) {
  const random = createRandom(SEED);
  const people = [];
  for (const side of ['west', 'east']) {
    const blocked = [
      ...openings[side],
      ...CAMPUSES.filter((campus) => campus.side === side)
    ];
    for (
      let distance = STREET.startDistance;
      distance < STREET.endDistance;
      distance += 1.8 + random() * 9
    ) {
      if (blocked.some(({ from, to }) => distance > from - 1 && distance < to + 1))
        continue;
      const frontage = findFrontage(buildings, road, side, distance);
      if (frontage && frontage.along < MIN_ROOM) continue;
      people.push({
        ...road.at(distance, signedOffset(side, OFFSET)),
        yaw: random() * Math.PI * 2,
        scale: 0.94 + random() * 0.12,
        variant: random()
      });
    }
  }
  return people;
}

export function createPeople(road, buildings, openings) {
  const group = new THREE.Group();
  group.add(
    ...createVariants(
      OUTFITS,
      placePeople(road, buildings, openings),
      (outfit, placements) => createInstances(createPerson(outfit), placements)
    )
  );
  return group;
}
