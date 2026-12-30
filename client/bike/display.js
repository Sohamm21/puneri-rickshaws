import * as THREE from 'three';
import { createCanvasTexture } from '../canvasTexture.js';
import { BIKE } from '../../shared/config.js';
import { clamp } from '../../shared/math.js';

// Digital display in the cowl, `tilt` radians turned up to the eyes of the rider.
export const DISPLAY = {
  halfWidth: 0.074,
  halfHeight: 0.0465,
  place: [0, 1.105, -0.468],
  tilt: 0.55
};
const [WIDTH, HEIGHT] = [320, 200];
const FUEL_BARS = 8;
// Up to these speeds, in metres per second, for each gear but the last: where the engine changes up.
const GEAR_SPEEDS = BIKE.engine.gearTopSpeeds
  .slice(0, -1)
  .map((most) => most * BIKE.engine.changeUpAt);

// The gear for a speed, or 'N' for a bike that stands.
export function getGear(speed) {
  const pace = Math.abs(speed);
  if (pace < 0.3) return 'N';
  const gear = GEAR_SPEEDS.findIndex((most) => pace < most);
  return String((gear < 0 ? GEAR_SPEEDS.length : gear) + 1);
}

// Draws the speed in km/h with the gear and the fuel left, in bars, below the words in the colours of the bike.
function draw(context, { speed, gear, bars, flash, ink }) {
  const write = (text, x, y, size, colour, align = 'center') => {
    context.font = `bold ${size}px Arial, sans-serif`;
    context.textAlign = align;
    context.textBaseline = 'middle';
    context.fillStyle = colour;
    context.fillText(text, x, y);
  };
  context.fillStyle = '#07090c';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = flash;
  context.fillRect(0, 0, WIDTH, 30);
  write('BIKE TAXI', WIDTH / 2, 16, 20, ink);
  write(gear, 42, 92, 66, gear === 'N' ? '#3fe07a' : '#f4f6f7');
  write('GEAR', 42, 140, 16, '#8d979e');
  write(String(speed), 176, 92, 100, '#f4f6f7');
  write('km/h', 176, 150, 20, '#8d979e');
  for (let i = 0; i < FUEL_BARS; i++) {
    const isLow = bars <= 2;
    context.fillStyle = i < bars ? (isLow ? '#ff5a36' : '#58c7ff') : '#22282d';
    context.fillRect(274, 138 - i * 12, 28, 8);
  }
  write('E', 262, 142, 14, '#8d979e');
  write('F', 262, 58, 14, '#8d979e');
  context.fillStyle = '#22282d';
  context.fillRect(12, 172, WIDTH - 24, 2);
  write('PUNE', 14, 187, 16, '#8d979e', 'left');
  write('ECO', WIDTH - 14, 187, 16, '#3fe07a', 'right');
}

// The screen as a mesh. `show` takes a speed in metres per second, a gear and the `fuel` from 0 to 1,
// and only draws again when what is on it changes.
export function createDisplay() {
  const { halfWidth, halfHeight, place, tilt } = DISPLAY;
  let context = null;
  const map = createCanvasTexture(WIDTH, HEIGHT, (canvasContext) => {
    context = canvasContext;
  });
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(halfWidth * 2, halfHeight * 2)
      .rotateX(-tilt)
      .translate(...place),
    // Lit from behind, so it does not depend on the sun.
    new THREE.MeshBasicMaterial({ map })
  );
  mesh.name = 'display';
  let shown = '';
  let last = { speed: 0 };
  let paint = { flash: '#f2ab05', ink: '#111214' };

  function show(state) {
    last = state;
    const { speed, gear = getGear(speed), fuel = 1 } = state;
    const now = {
      ...paint,
      speed: Math.round(Math.abs(speed) * 3.6),
      gear,
      bars: Math.ceil(clamp(fuel, 0, 1) * FUEL_BARS)
    };
    const key = Object.values(now).join(' ');
    if (key === shown) return;
    shown = key;
    draw(context, now);
    map.needsUpdate = true;
  }

  // The colours of getRiderPaint.
  function setPaint({ flash, ink }) {
    paint = { flash, ink };
    show(last);
  }

  show(last);
  return { mesh, show, setPaint };
}
