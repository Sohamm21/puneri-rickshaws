import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { lightWindows } from './litWindows.js';
import { addSpeckles } from '../groundTextures.js';
import { chooseScan } from '../scans.js';

export const UPPER_BAYS = 3;
export const UPPER_FLOORS = 2;
export const GROUND_BAYS = 4;

const BAY = 256;
const FLOOR = 220;
const GROUND = 256;

// Textures are near white so each building's own colour shows through.
function drawPlaster(context, width, height, seed) {
  const random = createRandom(seed);
  context.fillStyle = '#ece8df';
  context.fillRect(0, 0, width, height);
  for (let i = 0; i < 26; i++) {
    const x = random() * width;
    const length = height * (0.2 + random() * 0.6);
    const stain = context.createLinearGradient(0, 0, 0, length);
    stain.addColorStop(0, 'rgba(90,80,66,0.16)');
    stain.addColorStop(1, 'rgba(90,80,66,0)');
    context.fillStyle = stain;
    context.fillRect(x, 0, 4 + random() * 22, length);
  }
  addSpeckles(context, width, height, 5000, seed, 0.07);
}

function drawPane(context, x, y, width, height, curtain) {
  const glass = context.createLinearGradient(x, y, x + width, y + height);
  glass.addColorStop(0, '#7f98a6');
  glass.addColorStop(0.45, '#465863');
  glass.addColorStop(1, '#2c3a43');
  context.fillStyle = glass;
  context.fillRect(x, y, width, height);
  if (!curtain) return;
  context.fillStyle = curtain;
  context.fillRect(x, y, width, height * 0.55);
}

function drawWindow(context, x, y, curtain) {
  context.fillStyle = 'rgba(50,42,34,0.35)';
  context.fillRect(x + 56, y + 48, 146, 124);
  context.fillStyle = '#a59c8c';
  context.fillRect(x + 58, y + 48, 140, 118);
  drawPane(context, x + 66, y + 56, 58, 102, curtain);
  drawPane(context, x + 132, y + 56, 58, 102, null);
  context.fillStyle = 'rgba(40,40,40,0.55)';
  for (let bar = 1; bar < 5; bar++) context.fillRect(x + 66, y + 56 + bar * 20, 124, 2);
  context.fillStyle = '#c4bbab';
  context.fillRect(x + 50, y + 166, 156, 9);
}

function drawUpperFloors(context) {
  drawPlaster(context, BAY * UPPER_BAYS, FLOOR * UPPER_FLOORS, 31);
  const curtains = [null, '#b7a58a', null, '#8d9aa0', null, '#a88474'];
  for (let floor = 0; floor < UPPER_FLOORS; floor++) {
    for (let bay = 0; bay < UPPER_BAYS; bay++) {
      drawWindow(context, bay * BAY, floor * FLOOR, curtains[floor * UPPER_BAYS + bay]);
    }
  }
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

// A dim interior with soft shapes. Sharp, bright shelves flicker when driving past.
function drawOpenShop(context, x, goodsColours) {
  const interior = context.createLinearGradient(0, 60, 0, GROUND);
  interior.addColorStop(0, '#8d7450');
  interior.addColorStop(1, '#3a3027');
  context.fillStyle = interior;
  context.fillRect(x + 20, 60, 216, GROUND - 60);
  goodsColours.forEach((colour, i) => {
    context.fillStyle = colour;
    context.globalAlpha = 0.6;
    context.fillRect(x + 32 + i * 66, 112, 56, 58);
    context.fillRect(x + 32 + i * 66, 186, 56, 70);
  });
  context.globalAlpha = 1;
}

function drawGroundFloor(context) {
  drawPlaster(context, BAY * GROUND_BAYS, GROUND, 32);
  drawShutter(context, 0, GROUND);
  drawOpenShop(context, BAY, ['#9a6a56', '#a08a5e', '#6d7f8a']);
  drawShutter(context, BAY * 2, GROUND);
  drawOpenShop(context, BAY * 3, ['#7d8a68', '#a87c70', '#94866c']);
}

// Red is height, for bumps. Green is roughness, so only the glass reflects the sky.
const RELIEF = {
  wall: 'rgb(200,235,0)',
  frame: 'rgb(225,170,0)',
  glass: 'rgb(90,28,0)',
  shutter: 'rgb(150,130,0)',
  groove: 'rgb(120,150,0)'
};

function drawUpperRelief(context) {
  context.fillStyle = RELIEF.wall;
  context.fillRect(0, 0, BAY * UPPER_BAYS, FLOOR * UPPER_FLOORS);
  for (let floor = 0; floor < UPPER_FLOORS; floor++) {
    for (let bay = 0; bay < UPPER_BAYS; bay++) {
      const x = bay * BAY;
      const y = floor * FLOOR;
      context.fillStyle = RELIEF.frame;
      context.fillRect(x + 58, y + 48, 140, 118);
      context.fillRect(x + 50, y + 166, 156, 9);
      context.fillStyle = RELIEF.glass;
      context.fillRect(x + 66, y + 56, 58, 102);
      context.fillRect(x + 132, y + 56, 58, 102);
    }
  }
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
  const material = new THREE.MeshStandardMaterial({
    map: createWallTexture(width, height, draw),
    bumpMap: relief,
    bumpScale: 3,
    roughnessMap: relief,
    roughness: 1,
    vertexColors: true
  });
  return chooseScan(material, 'plaster');
}

export function createFacadeMaterials() {
  return {
    ground: lightWindows(
      createWallMaterial(BAY * GROUND_BAYS, GROUND, drawGroundFloor, drawGroundRelief),
      { bays: GROUND_BAYS, floors: 1, kind: 'shops' }
    ),
    upper: lightWindows(
      createWallMaterial(
        BAY * UPPER_BAYS,
        FLOOR * UPPER_FLOORS,
        drawUpperFloors,
        drawUpperRelief
      ),
      { bays: UPPER_BAYS, floors: UPPER_FLOORS, kind: 'rooms' }
    ),
    roof: chooseScan(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
      'plaster'
    )
  };
}
