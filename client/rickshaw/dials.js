import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCanvasTexture } from '../canvasTexture.js';
import { glowAtNight } from '../world/nightfall.js';

// Everything printed in the cockpit: both dials and the signs on the switches. They share one
// picture, so all of it needs only one material.

const SPEEDOMETER = { most: 80, step: 10, from: 2.3, to: -2.3 };
const FUEL = { from: 1.15, to: -1.15 };
const SHEET = 512;
const BLACK = '#121316';
const WHITE = '#f1efe6';
const RED = '#a8231a';
const GLOW = { night: 0.4, day: 0.06 };

// Where each picture is on the sheet: left, top and size in pixels.
const CELLS = {
  speed: [0, 0, 256],
  fuel: [256, 0, 256],
  horn: [0, 256, 128],
  arrows: [128, 256, 128],
  lamp: [256, 256, 128],
  wiper: [384, 256, 128],
  redHorn: [0, 384, 128],
  light: [128, 384, 128],
  pump: [256, 384, 128],
  warning: [384, 384, 128]
};

// How far the needle is turned from pointing up, for a speed in metres per second.
export function getNeedleTurn(speed) {
  const { most, from, to } = SPEEDOMETER;
  const share = Math.min(1, (Math.abs(speed) * 3.6) / most);
  return from + (to - from) * share;
}

// How far the needle of the fuel gauge is turned, for a tank from 0 for empty to 1 for full.
export function getFuelTurn(share) {
  return FUEL.from + (FUEL.to - FUEL.from) * share;
}

// One mark at the edge of a dial of size 1. `angle` is anticlockwise from the top.
function drawMark(context, angle, inner, width) {
  const [across, up] = [-Math.sin(angle), -Math.cos(angle)];
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(across * inner, up * inner);
  context.lineTo(across * 0.46, up * 0.46);
  context.stroke();
}

// Text in the middle of a point. Small letters are drawn large and shrunk, or browsers round them.
function write(context, text, x, y, size) {
  context.save();
  context.translate(x, y);
  context.scale(size / 100, size / 100);
  context.font = 'bold 100px Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 0, 0);
  context.restore();
}

// Line through [x, y] points, filled if `isFilled`.
function drawPath(context, points, isFilled = false) {
  context.beginPath();
  points.forEach(([x, y]) => context.lineTo(x, y));
  if (isFilled) context.fill();
  else context.stroke();
}

// Numbers and marks of the speedometer.
function drawSpeed(context) {
  const { most, step, from, to } = SPEEDOMETER;
  for (let speed = 0; speed <= most; speed += step / 2) {
    const angle = from + ((to - from) * speed) / most;
    const isNumbered = speed % step === 0;
    drawMark(context, angle, isNumbered ? 0.38 : 0.42, isNumbered ? 0.02 : 0.012);
    if (!isNumbered) continue;
    write(context, speed, -Math.sin(angle) * 0.29, -Math.cos(angle) * 0.29, 0.115);
  }
  write(context, 'km/h', 0, 0.2, 0.085);
}

// Fuel pump around the middle, `size` high.
function drawPump(context, size) {
  context.save();
  context.scale(size, size);
  context.fillRect(-0.34, -0.45, 0.46, 0.9);
  context.fillStyle = BLACK;
  context.fillRect(-0.25, -0.34, 0.28, 0.24);
  context.lineWidth = 0.09;
  drawPath(context, [
    [0.12, 0.05],
    [0.25, 0.05],
    [0.25, 0.3],
    [0.4, 0.3],
    [0.4, -0.15],
    [0.24, -0.36]
  ]);
  context.restore();
}

// Marks of the fuel gauge from empty to full.
function drawFuel(context) {
  for (let i = 0; i <= 8; i++) {
    if (i === 0) context.strokeStyle = '#e2401c';
    drawMark(context, getFuelTurn(i / 8), i % 4 ? 0.41 : 0.36, i % 4 ? 0.014 : 0.026);
    context.strokeStyle = WHITE;
  }
  write(context, 'E', -0.3, 0.02, 0.14);
  write(context, 'F', 0.3, 0.02, 0.14);
  context.translate(0, 0.25);
  drawPump(context, 0.2);
}

// Horn with two sound waves.
function drawHorn(context) {
  drawPath(
    context,
    [
      [-0.26, -0.07],
      [-0.12, -0.07],
      [0.1, -0.23],
      [0.1, 0.23],
      [-0.12, 0.07],
      [-0.26, 0.07]
    ],
    true
  );
  context.lineWidth = 0.05;
  context.beginPath();
  context.arc(0.1, 0, 0.17, -0.9, 0.9);
  context.stroke();
}

// Two arrows, for the indicators.
function drawArrows(context) {
  for (const side of [-1, 1]) {
    const arrow = [
      [0.44, 0],
      [0.26, -0.18],
      [0.26, -0.07],
      [0.08, -0.07],
      [0.08, 0.07],
      [0.26, 0.07],
      [0.26, 0.18]
    ];
    drawPath(
      context,
      arrow.map(([x, y]) => [side * x, y]),
      true
    );
  }
}

// Head lamp with its beam.
function drawLamp(context) {
  context.beginPath();
  context.arc(0.06, 0, 0.24, -Math.PI / 2, Math.PI / 2);
  context.fill();
  context.lineWidth = 0.06;
  for (const y of [-0.2, -0.07, 0.07, 0.2]) {
    drawPath(context, [
      [-0.38, y],
      [-0.06, y]
    ]);
  }
}

// Wiper on a windscreen.
function drawWiper(context) {
  context.lineWidth = 0.06;
  context.beginPath();
  context.arc(0, 0.3, 0.6, -2.35, -0.79);
  context.arc(0, 0.3, 0.2, -0.79, -2.35, true);
  context.closePath();
  context.stroke();
  drawPath(context, [
    [0, 0.34],
    [-0.12, -0.2]
  ]);
}

// Bulb with rays, for the parking lamps.
function drawLight(context) {
  context.beginPath();
  context.arc(0, 0, 0.14, 0, Math.PI * 2);
  context.fill();
  context.lineWidth = 0.06;
  for (let i = 0; i < 8; i++) {
    const [x, y] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
    drawPath(context, [
      [x * 0.23, y * 0.23],
      [x * 0.36, y * 0.36]
    ]);
  }
}

// Red triangle of the hazard lamps.
function drawWarning(context) {
  context.strokeStyle = '#e2301c';
  context.lineJoin = 'round';
  for (const [size, width] of [
    [0.36, 0.08],
    [0.14, 0.05]
  ]) {
    context.lineWidth = width;
    context.beginPath();
    for (const turn of [0, 1, 2]) {
      const angle = (turn * Math.PI * 2) / 3 - Math.PI / 2;
      context.lineTo(Math.cos(angle) * size, Math.sin(angle) * size + 0.07);
    }
    context.closePath();
    context.stroke();
  }
}

const DRAWINGS = {
  speed: drawSpeed,
  fuel: drawFuel,
  horn: drawHorn,
  redHorn: drawHorn,
  arrows: drawArrows,
  lamp: drawLamp,
  wiper: drawWiper,
  light: drawLight,
  pump: (context) => drawPump(context, 0.62),
  warning: drawWarning
};

// Draws every picture in its own cell, where the middle is [0, 0] and the size is 1.
function drawSheet(context) {
  for (const [name, [left, top, size]] of Object.entries(CELLS)) {
    context.save();
    context.beginPath();
    context.rect(left, top, size, size);
    context.clip();
    context.fillStyle = name === 'redHorn' ? RED : BLACK;
    context.fillRect(left, top, size, size);
    context.translate(left + size / 2, top + size / 2);
    context.scale(size, size);
    context.fillStyle = context.strokeStyle = WHITE;
    DRAWINGS[name](context);
    context.restore();
  }
}

// The material of everything printed. It is lit a little at night.
export function createPrintMaterial() {
  const map = createCanvasTexture(SHEET, SHEET, drawSheet);
  map.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.5,
    emissive: 0xffffff,
    emissiveMap: map
  });
  return glowAtNight(material, GLOW.night, GLOW.day);
}

// Moves the texture coordinates of a flat shape into the cell of one picture.
function useCell(geometry, name) {
  const [left, top, size] = CELLS[name];
  const { uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(
      i,
      (left + uv.getX(i) * size) / SHEET,
      1 - (top + (1 - uv.getY(i)) * size) / SHEET
    );
  }
  return geometry;
}

// Round picture, for a dial or a button.
export function createRoundPrint(name, radius, x, y, z) {
  return useCell(new THREE.CircleGeometry(radius, 32), name).translate(x, y, z);
}

// Square picture, for a sign beside a switch.
export function createSign(name, size, x, y, z) {
  return useCell(new THREE.PlaneGeometry(size, size), name).translate(x, y, z);
}

// Round red button with a horn on it, in one piece, whose face is `depth / 2` in front.
export function createHornCap(radius, depth) {
  const side = new THREE.CylinderGeometry(radius, radius, depth, 28, 1, true);
  // All of it takes the plain red from the corner of the picture.
  side.attributes.uv.array.fill(0.04);
  return mergeGeometries([
    useCell(side.rotateX(Math.PI / 2), 'redHorn'),
    createRoundPrint('redHorn', radius, 0, 0, depth / 2)
  ]);
}
