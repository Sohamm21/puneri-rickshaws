import * as THREE from 'three';
import { createSignPosts } from '../street/furniture.js';
import { createSigns } from '../street/signs.js';
import { createBigBoardPosts, placeBigBoards } from './bigBoards.js';
import { placeNameBoards } from './nameBoards.js';
import { createRoutePoles } from './poles.js';

// What else stands beside the roads around the main road: name boards, poles and wires.
export function createRouteFurniture(map) {
  const group = new THREE.Group().add(createRoutePoles(map));
  const nameBoards = placeNameBoards(map);
  const bigBoards = placeBigBoards(map);
  if (nameBoards.length > 0) group.add(createSignPosts(nameBoards));
  if (bigBoards.length > 0) group.add(createBigBoardPosts(bigBoards));
  const boards = [...nameBoards, ...bigBoards];
  if (boards.length > 0) group.add(createSigns(boards));
  return group;
}
