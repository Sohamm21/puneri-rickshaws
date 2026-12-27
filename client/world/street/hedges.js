import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { CAMPUSES } from '../../../shared/map/fcRoadPlaces.js';
import { isNearLane } from '../../../shared/map/lanes.js';
import { HEDGE_LENGTH, signedOffset } from '../../../shared/map/streetLayout.js';
import { createRandom } from '../../../shared/random.js';
import { box, createInstances, mergeParts } from '../../geometry.js';
import { createLeafCards, createLeafMaterial } from './foliage.js';

const SEED = 9;
const BUSH_SEED = 10;
// Where the drive of an arch gate ends in thick bushes, and how far those reach to either side.
const DRIVE_END = { offset: 42, reach: 45, gap: 4.5, scale: 6.5 };
const CARD_COUNT = 13;

function createHedge(leafTexture) {
  const random = createRandom(SEED);
  const cards = Array.from({ length: CARD_COUNT }, () => ({
    x: (random() - 0.5) * 0.5,
    y: 0.35 + random() * 0.35,
    z: (random() - 0.5) * HEDGE_LENGTH,
    size: 0.5 + random() * 0.35
  }));
  const shade = new THREE.MeshStandardMaterial({ color: 0x3a4428, roughness: 1 });
  const hedge = mergeParts({ shade }, [
    { shade: [box(0.45, 0.6, HEDGE_LENGTH, 0, 0.3, 0)] }
  ]);
  hedge.add(
    new THREE.Mesh(
      createLeafCards(cards, { x: 0, y: 0.2, z: 0 }, random),
      createLeafMaterial(leafTexture, 0xa3aa8c)
    )
  );
  return hedge;
}

// Overgrown bushes behind the campus walls, tall enough to show over the top.
function placeCampusBushes(road, lanes) {
  const random = createRandom(BUSH_SEED);
  const bushes = [];
  for (const { side, from, to, gate } of CAMPUSES) {
    for (let distance = from + 9; distance < to - 9; distance += 5) {
      if (Math.abs(distance - gate) < 9) continue;
      const offset = signedOffset(side, STREET.boundaryOffset + 3.5 + random() * 2);
      const place = road.at(distance, offset);
      if (isNearLane(lanes, place.x, place.z, 3)) continue;
      bushes.push({ ...place, scale: 3.6 + random() * 1.6 });
    }
  }
  return bushes;
}

// Bushes across the end of the drive, so that nobody looks through an arch gate at empty land.
function placeDriveEnds(road) {
  const { offset, reach, gap, scale } = DRIVE_END;
  const count = Math.round((reach * 2) / gap) + 1;
  return CAMPUSES.filter(({ hasArch }) => hasArch).flatMap(({ side, gate }) =>
    Array.from({ length: count }, (_, i) => ({
      ...road.at(gate - reach + i * gap, signedOffset(side, offset + (i % 2) * 2)),
      scale
    }))
  );
}

export function createHedges(road, hedges, lanes, leafTexture) {
  const kerbHedges = hedges.map(({ x, z, yaw }) => ({
    x,
    z,
    yaw,
    y: STREET.footpathHeight
  }));
  return createInstances(createHedge(leafTexture), [
    ...kerbHedges,
    ...placeCampusBushes(road, lanes),
    ...placeDriveEnds(road)
  ]);
}
