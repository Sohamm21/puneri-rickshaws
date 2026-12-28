import * as THREE from 'three';
import { GARBAGE } from '../../../shared/config.js';
import { createDetailedInstances } from '../../detailedInstances.js';
import { box, mergeColoured } from '../../geometry.js';
import { pole } from './pole.js';

const VIEW_DISTANCE = 100;
const DRUM = { radius: 0.17, bottom: 0.38, top: 0.92, sides: 8, apart: 0.23 };

// The municipality's pair of hanging bins: green for wet waste and blue for dry. Hardly used.
function createBinModel() {
  const { radius, bottom, top, sides, apart } = DRUM;
  const height = top - bottom;
  const drum = (side) => [
    new THREE.CylinderGeometry(radius, radius * 0.86, height, sides, 1, true).translate(
      side * apart,
      (top + bottom) / 2,
      0
    ),
    new THREE.CircleGeometry(radius * 0.97, sides)
      .rotateX(-Math.PI / 2)
      .translate(side * apart, top - 0.05, 0)
  ];
  const [greenDrum, greenHole] = drum(-1);
  const [blueDrum, blueHole] = drum(1);
  return mergeColoured(
    { post: 0x6d7276, wet: 0x2c6b41, dry: 0x27518a, hole: 0x121512, label: 0xb9b6aa },
    [
      {
        post: [
          pole([0, 0, 0], [0, GARBAGE.binHeight, 0], 0.03),
          pole([-0.42, 0.98, 0], [0.42, 0.98, 0], 0.018)
        ],
        wet: [greenDrum],
        dry: [blueDrum],
        hole: [greenHole, blueHole],
        label: [-1, 1].map((side) => box(0.13, 0.13, 0.01, side * apart, 0.68, 0.158))
      }
    ],
    0.6
  );
}

// Bins from garbage.js, left out where they would be too small to see. `heightAt` says how high
// the ground is drawn at x, z.
export function createLitterBins(bins, heightAt) {
  return createDetailedInstances(
    [{ model: createBinModel(), upTo: VIEW_DISTANCE }, { model: new THREE.Group() }],
    bins.map(({ x, z, yaw }) => ({ x, y: heightAt(x, z), z, yaw })),
    { reach: 1.2 }
  );
}
