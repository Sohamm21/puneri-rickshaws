import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPEED_BREAKERS, STREET } from '../../../shared/config.js';
import { getTarHeight } from '../../../shared/street/roadSurface.js';
import {
  getBreakerHeight,
  getBreakerPoint,
  getBumpMiddles
} from '../../../shared/street/speedBreakers.js';
import { signedOffset } from '../../../shared/street/streetLayout.js';
import { groupByArea, loft } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { createBreakerTexture, getPaintSpot } from './breakerPaint.js';
import { HEIGHTS } from './surfaces.js';

// Pieces along one bump. Together with `getColumns` it decides how many triangles they cost.
const PIECES = { wide: 10, narrow: 6, rumble: 4 };
const { edgeOffset, shoulderWidth } = STREET.tar;
const SIGN = {
  // How many metres before the breaker it stands.
  before: 16,
  name: 'Speed Breaker',
  marathi: 'गतिरोधक',
  colour: '#d9a514',
  textColour: '#1c1a16'
};

// Distances from the middle at which the shape is measured: wherever the road below it bends, and
// where the breaker dies away.
function getColumns({ lane, halfWidth }) {
  const taperStart = halfWidth - SPEED_BREAKERS.taper;
  const ends = [taperStart, halfWidth - SPEED_BREAKERS.taper / 2, halfWidth];
  const bends = lane ? [] : [1.2, 2.3, 3.4, edgeOffset, edgeOffset + shoulderWidth];
  const outwards = [...bends, ...ends].sort((a, b) => a - b);
  return [...outwards.map((offset) => -offset).reverse(), 0, ...outwards];
}

// How high the road is drawn below a breaker.
function getDrawnRoadHeight({ lane }, across) {
  if (lane) return HEIGHTS.sideStreet;
  return Math.max(HEIGHTS.road + getTarHeight(across), HEIGHTS.parking);
}

function createBump(breaker, middle) {
  const { bumpLength } = SPEED_BREAKERS.kinds[breaker.kind];
  const columns = getColumns(breaker);
  const pieces = PIECES[breaker.kind];
  const shares = Array.from({ length: pieces + 1 }, (_, i) => i / pieces);
  const geometry = loft(
    shares.map((share) =>
      columns.map((across) => {
        const along = middle + (share - 0.5) * bumpLength;
        const { x, z } = getBreakerPoint(breaker, along, across);
        const height = getBreakerHeight([breaker], x, z);
        return [x, getDrawnRoadHeight(breaker, across) + height, z];
      })
    )
  );
  const spots = shares.flatMap((share) =>
    columns.flatMap((across) =>
      getPaintSpot(breaker.paint, 0.5 + across / (2 * SPEED_BREAKERS.halfWidth), share)
    )
  );
  return geometry.setAttribute('uv', new THREE.Float32BufferAttribute(spots, 2));
}

// Draws the speed breakers from shared/street/speedBreakers.js, as high as they feel.
export function createBreakerView(breakers) {
  const material = chooseScan(
    new THREE.MeshStandardMaterial({
      map: createBreakerTexture(),
      roughness: 1,
      side: THREE.DoubleSide,
      // The foot runs out level with the road, so it needs help to win from it.
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2
    }),
    'asphalt'
  );
  const group = new THREE.Group();
  for (const nearby of groupByArea(breakers)) {
    const bumps = nearby.flatMap((breaker) =>
      getBumpMiddles(breaker).map((middle) => createBump(breaker, middle))
    );
    const mesh = new THREE.Mesh(mergeGeometries(bumps), material);
    // Together with the road, so before the potholes.
    mesh.renderOrder = -3;
    group.add(mesh);
  }
  return group;
}

// The warning signs that the city got round to, for signs.js: only breakers with a `signSide`.
export function createBreakerSigns({ road, places }) {
  const { before, ...label } = SIGN;
  return places.roadBreakers
    .filter(({ signSide }) => signSide)
    .map(({ distance, signSide }) => {
      const offset = signedOffset(signSide, STREET.boundaryOffset - 1);
      const { x, z, yaw } = road.at(distance - before, offset);
      return { ...label, x, y: 2.6, z, yaw, width: 2.6 };
    });
}
