import * as THREE from 'three';
import { createCanvasTexture } from '../../canvasTexture.js';
import { chooseWindows } from './litWindows.js';
import { addSpeckles } from '../groundTextures.js';
import { chooseScan } from '../scans.js';
import { showPaintedRooms } from './roomShader.js';
import { wearWalls } from './wallWear.js';
import {
  drawWindows,
  WINDOW_KINDS,
  WINDOW_PICTURE,
  WINDOW_SHAPES
} from './windowPictures.js';

export const UPPER_BAYS = WINDOW_KINDS;
export const UPPER_FLOORS = WINDOW_SHAPES;
export const GROUND_BAYS = 4;

const BAY = 256;
const GROUND = 256;

// Textures are near white so each building's own colour shows through. The dirt is in wallWear.js,
// because here it would repeat with the windows.
function drawPlaster(context, width, height, seed, speckles = 5000) {
  context.fillStyle = '#f0ede6';
  context.fillRect(0, 0, width, height);
  addSpeckles(context, width, height, speckles, seed, 0.07);
}

function drawUpperFloors(context) {
  drawPlaster(context, WINDOW_PICTURE.width, WINDOW_PICTURE.height, 31, 12000);
  drawWindows(context, 'colour');
}

function drawShutter(context, x, bottom) {
  const steel = context.createLinearGradient(x, 0, x + 216, 0);
  steel.addColorStop(0, '#77828a');
  steel.addColorStop(0.5, '#98a2a7');
  steel.addColorStop(1, '#737d84');
  context.fillStyle = steel;
  context.fillRect(x + 20, 60, 216, bottom - 60);
  context.fillStyle = 'rgba(40,48,54,0.22)';
  for (let y = 66; y < bottom; y += 9) context.fillRect(x + 20, y, 216, 2);
}

// Only the frame of an open shop. roomShader.js shows what is inside.
function drawOpenShop(context, x) {
  context.fillStyle = '#6b5c4a';
  context.fillRect(x + 13, 52, 230, GROUND - 52);
  context.fillStyle = '#4d3f33';
  context.fillRect(x + 20, 60, 216, GROUND - 60);
}

function drawGroundFloor(context) {
  drawPlaster(context, BAY * GROUND_BAYS, GROUND, 32);
  drawShutter(context, 0, GROUND);
  drawOpenShop(context, BAY);
  drawShutter(context, BAY * 2, GROUND);
  drawOpenShop(context, BAY * 3);
}

// Red is height, for bumps. Green is roughness.
const RELIEF = {
  wall: 'rgb(200,235,0)',
  shutter: 'rgb(150,130,0)',
  groove: 'rgb(120,150,0)'
};

function drawUpperRelief(context) {
  context.fillStyle = RELIEF.wall;
  context.fillRect(0, 0, WINDOW_PICTURE.width, WINDOW_PICTURE.height);
  drawWindows(context, 'relief');
}

function drawGroundRelief(context) {
  context.fillStyle = RELIEF.wall;
  context.fillRect(0, 0, BAY * GROUND_BAYS, GROUND);
  for (let bay = 0; bay < GROUND_BAYS; bay += 2) {
    context.fillStyle = RELIEF.shutter;
    context.fillRect(bay * BAY + 20, 60, 216, GROUND - 60);
    context.fillStyle = RELIEF.groove;
    for (let y = 66; y < GROUND; y += 9) context.fillRect(bay * BAY + 20, y, 216, 3);
  }
}

function createWallTexture(width, height, draw) {
  const texture = createCanvasTexture(width, height, draw);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function createWallMaterial(width, height, draw, drawRelief) {
  const relief = createWallTexture(width, height, drawRelief);
  relief.colorSpace = THREE.NoColorSpace;
  return new THREE.MeshStandardMaterial({
    map: createWallTexture(width, height, draw),
    bumpMap: relief,
    bumpScale: 3,
    roughnessMap: relief,
    roughness: 1,
    vertexColors: true
  });
}

// The upper floors, where every bay has a window of its own.
function createUpperMaterial() {
  const { width, height } = WINDOW_PICTURE;
  const material = createWallMaterial(width, height, drawUpperFloors, drawUpperRelief);
  chooseWindows(material, { kinds: WINDOW_KINDS, shapes: WINDOW_SHAPES });
  return wearWalls(chooseScan(material, 'plaster'), {
    bays: WINDOW_KINDS,
    floors: WINDOW_SHAPES
  });
}

export function createFacadeMaterials() {
  return {
    ground: showPaintedRooms(
      wearWalls(
        chooseScan(
          createWallMaterial(
            BAY * GROUND_BAYS,
            GROUND,
            drawGroundFloor,
            drawGroundRelief
          ),
          'plaster'
        )
      ),
      GROUND_BAYS
    ),
    upper: createUpperMaterial(),
    roof: chooseScan(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
      'plaster'
    )
  };
}
