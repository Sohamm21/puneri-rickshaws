import * as THREE from 'three';
import { isNearLane } from '../../../shared/street/lanes.js';
import { isInsideOutline, samplePlot } from '../../../shared/street/outlines.js';
import { createRandom } from '../../../shared/random.js';
import { createInstances, mergeColoured } from '../../geometry.js';
import { pole } from './pole.js';

const TREE_SEED = 17;
const PLOT_SEED = 23;
const PLOT = { start: 26, minWidth: 10, maxWidth: 16, gap: 3, depth: 10 };
const SETBACK = { min: 3.2, max: 6 };
const END_PLOT = { gap: 3, halfWidth: 10, depth: 10 };
const TREES = { start: 17, minGap: 9, maxGap: 15, behindWall: 1.3 };
// A crown this close behind a famous building would grow through it: metres along the main road and from its middle.
const LANDMARK_ROOM = { along: 7, offset: 21 };
const POLE_SPACING = 27;
const POLE_HEIGHT = 7.6;
const MAIN_ROAD_ROOM = 15;

function createPlot(path, from, to, near, far) {
  return [
    [from, near],
    [to, near],
    [to, far],
    [from, far]
  ].map(([along, offset]) => {
    const { x, z } = path.at(along, offset);
    return [x, z];
  });
}

// Whether a four-cornered plot meets any of the outlines. `count` is how finely it is looked at.
export function overlaps(plot, outlines, count = 5) {
  const points = samplePlot(plot, count);
  return outlines.some(
    (outline) =>
      points.some(([x, z]) => isInsideOutline(outline, x, z)) ||
      outline.some(([x, z]) => isInsideOutline(plot, x, z))
  );
}

// Houses where the map has none, and one across the end so a lane does not lead nowhere.
export function createLaneBuildings(lanes, buildings, network) {
  const random = createRandom(PLOT_SEED);
  const outlines = buildings.map(({ outline }) => outline);
  const added = [];

  function addIfFree(plot) {
    if (overlaps(plot, outlines)) return;
    const isInTheWay = ([x, z]) =>
      isNearLane(lanes, x, z, 1) || network.isNearRoute(x, z, 1);
    if (samplePlot(plot).some(isInTheWay)) return;
    outlines.push(plot);
    added.push({ outline: plot, levels: null, isResidential: true });
  }

  for (const { path, halfWidth, end } of lanes) {
    if (end === null) continue;
    // Starts beyond the lane's own end margin, or it would count as standing on the lane.
    const endStart = path.length + halfWidth + END_PLOT.gap;
    const across = END_PLOT.halfWidth;
    addIfFree(createPlot(path, endStart, endStart + END_PLOT.depth, -across, across));

    for (const side of [-1, 1]) {
      let from = PLOT.start + random() * 4;
      while (from < path.length - 4) {
        const width = PLOT.minWidth + random() * (PLOT.maxWidth - PLOT.minWidth);
        const setback = SETBACK.min + random() * (SETBACK.max - SETBACK.min);
        const near = side * (halfWidth + setback);
        const far = near + side * PLOT.depth;
        addIfFree(createPlot(path, from, from + width, near, far));
        from += width + PLOT.gap;
      }
    }
  }
  return added;
}

// Old trees just inside the walls on both sides, whose branches meet over the lane. None stands right behind one of the
// `shops` with a building of its own.
export function placeLaneTrees(lanes, road, shops = []) {
  const random = createRandom(TREE_SEED);
  const trees = [];
  for (const { path, halfWidth, end } of lanes) {
    if (end === null) continue;
    for (const side of [-1, 1]) {
      let along = TREES.start + random() * 6;
      while (along < path.length) {
        const { x, z } = path.at(along, side * (halfWidth + TREES.behindWall));
        const isOnMainRoad = Math.abs(road.nearest(x, z).offset) < MAIN_ROAD_ROOM;
        if (!isOnMainRoad && !isNearLane(lanes, x, z, 0.6)) {
          trees.push({
            x,
            z,
            yaw: random() * Math.PI * 2,
            scale: 0.6 + random() * 0.25,
            variant: random()
          });
        }
        along += TREES.minGap + random() * (TREES.maxGap - TREES.minGap);
      }
    }
  }
  const landmarks = shops.filter(({ hasOwnBuilding }) => hasOwnBuilding);
  // Left out afterwards, so that all the other trees stay as they are.
  return trees.filter(({ x, z }) => {
    const { distance, offset } = road.nearest(x, z);
    const side = offset < 0 ? 'west' : 'east';
    return !landmarks.some(
      (shop) =>
        shop.side === side &&
        Math.abs(shop.distance - distance) < LANDMARK_ROOM.along &&
        Math.abs(offset) < LANDMARK_ROOM.offset
    );
  });
}

function createPoleModel() {
  return mergeColoured({ concrete: 0x8d8a83, iron: 0x3a3d3f }, [
    {
      concrete: [pole([0, 0, 0], [0, POLE_HEIGHT, 0], 0.13, 0.09)],
      iron: [6.9, 7.3].map((y) => pole([-0.7, y, 0], [0.7, y, 0], 0.035))
    }
  ]);
}

// Electric poles, with a bundle of wires sagging from one to the next.
export function createLanePoles(lanes) {
  const poles = [];
  const wires = [];
  for (const { path, halfWidth, end } of lanes) {
    if (end === null) continue;
    let previous = null;
    for (let along = 14; along < path.length; along += POLE_SPACING) {
      const place = path.at(along, halfWidth + 0.5);
      if (isNearLane(lanes, place.x, place.z, 0.2)) continue;
      poles.push(place);
      if (previous) {
        for (const [height, sag] of [
          [6.9, 0.7],
          [7.1, 1],
          [7.3, 0.6]
        ]) {
          const middleX = (previous.x + place.x) / 2;
          const middleZ = (previous.z + place.z) / 2;
          const middle = new THREE.Vector3(middleX, height - sag, middleZ);
          wires.push(new THREE.Vector3(previous.x, height, previous.z), middle);
          wires.push(middle, new THREE.Vector3(place.x, height, place.z));
        }
      }
      previous = place;
    }
  }
  const group = new THREE.Group();
  group.add(
    createInstances(createPoleModel(), poles),
    new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(wires),
      new THREE.LineBasicMaterial({ color: 0x2a2c2e, transparent: true, opacity: 0.6 })
    )
  );
  return group;
}
