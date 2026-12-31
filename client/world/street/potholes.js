import * as THREE from 'three';
import { getTarHeight } from '../../../shared/street/roadSurface.js';
import { getPotholeDepth } from '../../../shared/street/potholes.js';
import { groupByArea, loft, mergeColoured, mergeParts } from '../../geometry.js';
import { createGritTexture } from './gritTexture.js';
import { createPotholeAtlas, TILE } from './potholeAtlas.js';
import { chooseMarkedHoles, createDebris, DEBRIS_COLOURS } from './potholeDebris.js';
import { createPotholeMaterial } from './potholeShader.js';
import { HEIGHTS } from './surfaces.js';

// Just above the painted lines, so that those stop at the edge of a hole as well.
const RIM_LIFT = 0.018;
// Where the piece of road around a hole is bent to follow the tar, as shares of its half size.
const BENDS = [-1, -0.5, 0, 0.5, 1];
const ENDS = [-1, 1];
// After the road, which is drawn at -3, and before everything that stands on it.
const DRAWING_ORDER = -2;

// The road around one hole, on which its shader draws the hole. `middle` is its place in the
// atlas.
function createPatch({ x, z, yaw, depth, form }, middle, heightAt) {
  const spots = ENDS.flatMap((back) =>
    BENDS.map((right) => [(right * TILE.metres) / 2, (back * TILE.metres) / 2])
  );
  const facing = [Math.cos(yaw), Math.sin(yaw)];
  const points = spots.map(([right, back]) => {
    const atX = x + right * facing[0] + back * facing[1];
    const atZ = z - right * facing[1] + back * facing[0];
    return [atX, heightAt(atX, atZ) + RIM_LIFT, atZ];
  });
  const geometry = loft([points.slice(0, BENDS.length), points.slice(BENDS.length)]);
  const sameEverywhere = (values) => spots.flatMap(() => values);
  const attributes = {
    holeSpot: spots.flat(),
    holeTile: sameEverywhere(middle),
    holeFacing: sameEverywhere(facing),
    holeSize: sameEverywhere([depth + 0.002, form.layer])
  };
  for (const [name, values] of Object.entries(attributes)) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 2));
  }
  return geometry;
}

// Draws the potholes from shared/street/potholes.js. The road itself has no holes: a shader shows
// the depth, on one flat piece of road for each of them. `pictures` are the ready ones from groundPictures.js.
export function createPotholeView(road, potholes, pictures = {}) {
  const atlas = createPotholeAtlas(potholes, pictures.holes);
  const materials = {
    hole: createPotholeMaterial(atlas, createGritTexture(pictures.grit))
  };
  const marked = chooseMarkedHoles(potholes);
  const roadHeightAt = (x, z) => HEIGHTS.road + getTarHeight(road.nearest(x, z).offset);
  const groundHeightAt = (x, z) => roadHeightAt(x, z) - getPotholeDepth(potholes, x, z);

  const group = new THREE.Group();
  for (const nearby of groupByArea(potholes)) {
    const holes = mergeParts(materials, [
      {
        hole: nearby.map((pothole) =>
          createPatch(pothole, atlas.middles[potholes.indexOf(pothole)], roadHeightAt)
        )
      }
    ]);
    for (const mesh of holes.children) mesh.renderOrder = DRAWING_ORDER;
    const debris = mergeColoured(
      DEBRIS_COLOURS,
      nearby.flatMap((pothole) => createDebris(pothole, marked, groundHeightAt)),
      1
    );
    for (const mesh of debris.children) mesh.material.side = THREE.DoubleSide;
    group.add(holes, debris);
  }
  return group;
}
