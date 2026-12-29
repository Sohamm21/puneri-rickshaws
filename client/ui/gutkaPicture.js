import { clamp, easeBetween, lerp } from '../../shared/math.js';

// Rust brown and never red, or it looks like blood. From a thin wet film to the thick of it.
const THIN = [130, 82, 36];
const THICK = [64, 37, 15];
const DRIP_COLOUR = '96, 59, 24';
// Where it lands: `splashes` of many soft drops that run together. Lengths are shares of the width of the picture.
const SPLASH = {
  count: 9,
  drops: 150,
  spread: 0.068,
  stretch: 2.3,
  radius: [0.003, 0.021]
};
// The fine spray all round.
const SPRAY = { count: 420, radius: [0.001, 0.0065] };
const DRIP = { width: [0.0018, 0.0048], speed: [0.04, 0.13], length: [0.06, 0.4] };
// How much of the drops has to lie on each other for a film, and for its middle.
const FILM = { from: 0.24, full: 0.34, thick: 1 };
// How much thinner it is in places, and how many pixels wide such a place is.
const PATCHES = { amount: 0.55, size: 26 };
// Bits of supari in the thick of it.
const BITS = 0.022;

const between = ([least, most], random) => least + (most - least) * random();
// Mostly near 0, and now and then far from it, on either side.
const scatter = (random) =>
  (random() + random() + random() - 1.5) * (0.6 + random() ** 4 * 3);

function addSoftDrop(context, x, y, radius, strength) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
  gradient.addColorStop(0.5, `rgba(0, 0, 0, ${strength * 0.62})`);
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// One splash that came in from the left at an `angle`, drawn out in that direction.
function addSplash(context, { x, y, size, angle }, width, random) {
  for (let i = 0; i < SPLASH.drops; i++) {
    const along = scatter(random) * SPLASH.spread * SPLASH.stretch * size * width;
    const across = scatter(random) * SPLASH.spread * size * width;
    const away = Math.hypot(along, across) / (SPLASH.spread * width);
    // Small ones fly furthest.
    const radius = (between(SPLASH.radius, random) * width * size) / (0.6 + away * 0.7);
    addSoftDrop(
      context,
      x + Math.cos(angle) * along - Math.sin(angle) * across,
      y + Math.sin(angle) * along + Math.cos(angle) * across,
      Math.max(1.5, radius * 1.8),
      0.34
    );
  }
}

// Soft uneven numbers from 0 to 1 over the picture, for thick and thin places.
function createPatches(width, height, random) {
  const columns = Math.ceil(width / PATCHES.size) + 2;
  const rows = Math.ceil(height / PATCHES.size) + 2;
  const grid = Float32Array.from({ length: columns * rows }, random);
  return (x, y) => {
    const [across, down] = [x / PATCHES.size, y / PATCHES.size];
    const [column, row] = [Math.floor(across), Math.floor(down)];
    const at = (i, j) => grid[(row + j) * columns + column + i];
    const share = easeBetween(0, 1, across - column);
    return lerp(
      lerp(at(0, 0), at(1, 0), share),
      lerp(at(0, 1), at(1, 1), share),
      easeBetween(0, 1, down - row)
    );
  };
}

// Turns what lies on each other into wet gutka: see-through at the rim, dark in the middle, and lit from above.
function colourFilm(context, width, height, random) {
  const picture = context.getImageData(0, 0, width, height);
  const { data } = picture;
  const depth = new Float32Array(width * height);
  const patchAt = createPatches(width, height, random);
  for (let i = 0; i < depth.length; i++) {
    if (data[i * 4 + 3] === 0) continue;
    const patch = patchAt(i % width, Math.floor(i / width));
    depth[i] = (data[i * 4 + 3] / 255) * (1 - PATCHES.amount * patch);
  }
  const depthAt = (x, y) =>
    depth[clamp(y, 0, height - 1) * width + clamp(x, 0, width - 1)];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const here = depth[i];
      if (here < FILM.from) {
        data[i * 4 + 3] = 0;
        continue;
      }
      const thickness = easeBetween(FILM.full, FILM.thick, here);
      const slope = depthAt(x + 1, y + 2) - depthAt(x - 1, y - 2);
      const isBit = thickness > 0.35 && random() < BITS;
      const light = clamp(slope * 300, -22, 40) + (isBit ? 34 : 0) + (random() - 0.5) * 9;
      // Liquid gathers at its rim and dries darker there.
      const rim = 1 - easeBetween(FILM.from, FILM.full + 0.1, here);
      const share = Math.max(thickness, rim * 0.5);
      for (let channel = 0; channel < 3; channel++) {
        data[i * 4 + channel] = clamp(
          lerp(THIN[channel], THICK[channel], share) + light,
          0,
          255
        );
      }
      const cover = easeBetween(FILM.from, FILM.full, here);
      data[i * 4 + 3] = 255 * cover * lerp(0.72, 0.96, thickness);
    }
  }
  context.putImageData(picture, 0, 0);
}

// Draws fresh gutka on glass into `context`, and returns what still runs down as { x, y, width, speed, end, sway } in
// pixels.
export function drawGutka(context, width, height, random = Math.random) {
  context.clearRect(0, 0, width, height);
  const angle = (random() - 0.5) * 0.7;
  const drips = [];
  for (let i = 0; i < SPLASH.count; i++) {
    // Spread over the picture, so that every stain covers some of the road.
    const x = (((i % 3) + 0.25 + random() * 0.6) / 3) * width;
    const y = ((Math.floor(i / 3) + 0.2 + random() * 0.6) / 3) * height;
    const size = 0.55 + random() ** 1.5 * 1.05;
    addSplash(context, { x, y, size, angle }, width, random);
    const count = 2 + Math.floor(random() * 4);
    for (let j = 0; j < count; j++) {
      const top = y + random() * 0.3 * SPLASH.spread * size * width;
      drips.push({
        x: x + (random() - 0.5) * SPLASH.spread * 1.7 * size * width,
        y: top,
        width: between(DRIP.width, random) * width,
        speed: between(DRIP.speed, random) * height,
        end: top + between(DRIP.length, random) * height,
        sway: random() * 6
      });
    }
  }
  for (let i = 0; i < SPRAY.count; i++) {
    const radius = between(SPRAY.radius, () => random() ** 4) * width;
    addSoftDrop(
      context,
      random() * width,
      random() * height,
      Math.max(1.6, radius * 1.7),
      0.95
    );
  }
  colourFilm(context, width, height, random);
  return drips;
}

// Lets the drips run on by `dt` seconds, slower and slower towards their end.
export function runDrips(context, drips, dt) {
  context.save();
  context.lineCap = 'round';
  // They run out from under it.
  context.globalCompositeOperation = 'destination-over';
  const swayAt = ({ x, sway, width }, y) => x + Math.sin(y * 0.045 + sway) * width * 0.6;
  for (const drip of drips) {
    const left = drip.end - drip.y;
    if (left < 1) continue;
    const y = drip.y + Math.min(left, drip.speed * dt * Math.min(1, left / 40 + 0.15));
    context.strokeStyle = `rgba(${DRIP_COLOUR}, 0.8)`;
    context.lineWidth = drip.width * (0.55 + 0.45 * Math.min(1, left / 60));
    context.beginPath();
    context.moveTo(swayAt(drip, drip.y), drip.y);
    context.lineTo(swayAt(drip, y), y);
    context.stroke();
    drip.y = y;
  }
  context.restore();
}

// An uneven number from 0 to 1 that is always the same for the same finger and turn.
const getUneven = (i, turn) => (Math.sin(i * 12.9898 + turn * 78.233) * 43758.5453) % 1;

// The hand wipes over the glass, from one share of its way to another. Each `turn` takes another part, from the other
// side, and leaves a smear.
export function wipeGlass(context, width, height, { turn, from, to }) {
  const isBack = turn % 2 === 1;
  const angleAt = (share) => Math.PI * (1.08 + 0.84 * (isBack ? 1 - share : share));
  // The middle first, because that is where the road is.
  const reach = [0.8, 1.1, 0.5, 0.85][turn % 4] * height;
  const pivot = [width / 2, height * 1.25];
  const lines = 34;
  const band = height * 0.5;
  context.save();
  context.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < lines; i++) {
    const uneven = Math.abs(getUneven(i, turn));
    // Thinner towards the sides of the hand.
    const edge = 1 - Math.abs((i + 0.5) / lines - 0.5) * 2;
    context.strokeStyle = `rgba(0, 0, 0, ${lerp(0.62, 0.98, uneven) * Math.min(1, edge * 5)})`;
    context.lineWidth = (band / lines) * (1.3 + uneven);
    const radius = Math.max(1, reach + ((i + 0.5) / lines - 0.5) * band);
    // A little of the last part again, or a gap would be left between them.
    const [start, end] = [angleAt(Math.max(0, from - 0.02)), angleAt(to)];
    context.beginPath();
    context.ellipse(...pivot, radius * 1.15, radius, 0, start, end, isBack);
    context.stroke();
  }
  context.restore();
}
