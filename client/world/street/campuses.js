import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { invertRanges, signedOffset } from '../../../shared/street/streetLayout.js';
import { box, mergeParts } from '../../geometry.js';
import { createHoardingMaterial, createHoardingStrip } from './hoarding.js';
import { stripAlong } from './surfaces.js';
import { markWall, WALL_KINDS, wearWalls } from './wallWear.js';

const WALL_HEIGHT = 0.7;
const WALL_OFFSET = STREET.boundaryOffset + 0.05;
const GATE_HALF_WIDTH = 4;
const GATE_OFFSET = WALL_OFFSET + 0.3;
// Far enough back that the thick pillars stay off the footpath.
const ARCH_GATE_OFFSET = STREET.boundaryOffset + 0.55;
const HOARDING_SAMPLE_LENGTH = 4;

const getPlainCampuses = ({ campuses }) => campuses.filter(({ hasArch }) => !hasArch);
const getArchCampuses = ({ campuses }) => campuses.filter(({ hasArch }) => hasArch);

// `gates` are the arch gates by campus, from the models of the map in client/maps.
function getGateRange({ name, gate, hasArch }, gates) {
  const halfWidth = hasArch ? gates[name].halfWidth : GATE_HALF_WIDTH;
  return { from: gate - halfWidth, to: gate + halfWidth };
}

function getWallRanges(openings, campus, gates) {
  const blocked = [...openings[campus.side], getGateRange(campus, gates)].sort(
    (a, b) => a.from - b.from
  );
  return invertRanges(blocked, campus.from, campus.to);
}

function createWall(road, side, { from, to }) {
  const inner = signedOffset(side, WALL_OFFSET);
  const outer = signedOffset(side, WALL_OFFSET + 0.4);
  return {
    stone: [
      stripAlong(road, from, to, [
        [inner, 0],
        [inner, WALL_HEIGHT]
      ])
    ],
    coping: [
      stripAlong(road, from, to, [
        [inner, WALL_HEIGHT],
        [outer, WALL_HEIGHT]
      ])
    ]
  };
}

function getGatePlacement(road, campus, offset = GATE_OFFSET) {
  const { x, z } = road.at(campus.gate, signedOffset(campus.side, offset));
  const centre = road.at(campus.gate);
  return { x, z, yaw: Math.atan2(centre.x - x, centre.z - z) };
}

function createGate(road, campus) {
  const { x, z, yaw } = getGatePlacement(road, campus);
  const bars = Array.from({ length: 19 }, (_, i) =>
    box(0.05, 2, 0.05, (i - 9) * 0.38, 1, 0)
  );
  const part = {
    stone: [-1, 1].map((side) => box(0.9, 3.6, 0.9, side * GATE_HALF_WIDTH, 1.8, 0)),
    coping: [-1, 1].map((side) => box(1.1, 0.2, 1.1, side * GATE_HALF_WIDTH, 3.7, 0)),
    iron: [...bars, box(7, 0.07, 0.07, 0, 0.4, 0), box(7, 0.07, 0.07, 0, 1.8, 0)]
  };
  for (const geometry of Object.values(part).flat()) {
    geometry.rotateY(yaw).translate(x, 0, z);
  }
  return part;
}

// The boards over the plain gates.
export function createCampusSigns({ road, places }) {
  return getPlainCampuses(places).map((campus) => ({
    name: campus.name,
    marathi: campus.marathi,
    colour: '#5a3a22',
    ...getGatePlacement(road, campus),
    y: 3.1,
    width: 7
  }));
}

// The gates with an arch, each facing the road.
export function createArchGates({ road, places }, gates) {
  const group = new THREE.Group();
  for (const campus of getArchCampuses(places)) {
    const { x, z, yaw } = getGatePlacement(road, campus, ARCH_GATE_OFFSET);
    const gate = gates[campus.name].create();
    gate.position.set(x, 0, z);
    gate.rotation.y = yaw;
    group.add(gate);
  }
  return group;
}

// The walls around every campus, and the plain gates.
export function createCampuses({ road, layout, places }, gates) {
  const doubleSided = { side: THREE.DoubleSide, roughness: 1 };
  const materials = {
    stone: wearWalls(new THREE.MeshStandardMaterial({ color: 0x5b5a57, ...doubleSided })),
    coping: new THREE.MeshStandardMaterial({ color: 0x8b877e, ...doubleSided }),
    iron: new THREE.MeshStandardMaterial({ color: 0x23302a, roughness: 0.6 })
  };
  const walls = places.campuses.flatMap((campus) =>
    getWallRanges(layout.openings, campus, gates).map((range) => ({
      side: campus.side,
      range
    }))
  );
  const parts = [
    ...walls.map(({ side, range }) => createWall(road, side, range)),
    ...getPlainCampuses(places).map((campus) => createGate(road, campus))
  ];
  for (const { stone } of parts) {
    for (const geometry of stone) markWall(geometry, WALL_KINDS.stone);
  }
  const group = mergeParts(materials, parts);
  const hoardingMaterial = createHoardingMaterial();
  for (const { side, range } of walls) {
    const offset = signedOffset(side, WALL_OFFSET + 0.15);
    const count = Math.ceil((range.to - range.from) / HOARDING_SAMPLE_LENGTH);
    const points = Array.from({ length: count + 1 }, (_, i) => {
      const along = range.from + ((range.to - range.from) * i) / count;
      const { x, z } = road.at(along, offset);
      return [x, z];
    });
    const strip = createHoardingStrip(points, WALL_HEIGHT);
    group.add(new THREE.Mesh(strip, hoardingMaterial));
  }
  return group;
}
