import { clamp, easeBetween, lerp } from '../../../../shared/math.js';
import { createRandom } from '../../../../shared/random.js';
import { noise } from '../../people/field.js';

// Gutka on a visor right before the eyes: a thin film of liquid with a thickness everywhere, so that it is see-through where
// it is thin, dark where it collects, and shines on its slopes. The size is half of the picture.
const WIDTH = 540;
const HEIGHT = 960;
const SIZE = WIDTH * HEIGHT;
// How long the splashes take to open, in seconds.
const OPENS = 0.07;
// What a wipe leaves for a moment, and how fast that dries.
const SMEAR = 0.5;
const DRIES = 0.3;
// Colours of a thin and of a thick film, and of the light on it.
const THIN = [138, 74, 26];
const THICK = [64, 27, 9];
const SHINE = [255, 236, 205];
// The runs, as [across, length, seconds until it starts, width]: the first two in shares of the picture.
const RUNS = [
  [0.2, 0.13, 0.12, 2.4],
  [0.33, 0.3, 0.04, 3.2],
  [0.47, 0.19, 0.1, 2.6],
  [0.58, 0.36, 0.02, 3.4],
  [0.71, 0.16, 0.14, 2.2],
  [0.82, 0.24, 0.07, 2.7]
];
const RUNS_FOR = 0.75;
// The hand from the wrist to the fingertips and across, in metres.
const HAND = { long: 0.2, wide: 0.1 };

// Fine and coarse unevenness around 0 at a place of the glass.
const readWaves = (x, y, length) =>
  0.65 * noise(x / length, y / length, 3.5) +
  0.35 * noise(x / length / 0.45, y / length / 0.45, 8.5);

// The wet sheet that covers most of the glass: how far inside of its edge each place is, in shares of its size, and how
// thick it is there. It is thin everywhere, and collects a little along the edge.
function createSheet() {
  const inside = new Float32Array(SIZE);
  const thick = new Float32Array(SIZE);
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) {
      const spot = y * WIDTH + x;
      const out = Math.hypot((x / WIDTH - 0.51) / 0.5, (y / HEIGHT - 0.42) / 0.3);
      inside[spot] = 1 - out + 0.62 * readWaves(x, y, 95) + 0.16 * readWaves(x, y, 22);
      const pool = Math.max(0, readWaves(x + 900, y, 70));
      const rim = Math.exp(-((inside[spot] / 0.035) ** 2));
      const collects = 0.35 + 0.65 * clamp(0.5 + 1.6 * readWaves(x, y + 700, 60), 0, 1);
      thick[spot] = 0.1 + 0.07 * readWaves(x, y, 34) + 0.24 * pool + 0.2 * rim * collects;
    }
  return { inside, thick };
}

// The fine spray that lands with the sheet, dense in the middle and thin at the edges.
function createSplashes(random) {
  const around = () => random() + random() + random() - 1.5;
  return Array.from({ length: 1500 }, () => ({
    x: (0.5 + around() * 0.62) * WIDTH,
    y: (0.43 + around() * 0.5) * HEIGHT,
    radius: 0.9 + 6 * random() ** 7,
    high: 0.1 + 0.22 * random() ** 2,
    late: random() ** 2
  }));
}

// Puts a drop into `film`, round and thicker below, where it collects. Drops that touch become one.
function stamp(film, { x, y, radius, high }, size) {
  const most = radius * size;
  for (
    let row = Math.max(0, Math.floor(y - most));
    row < Math.min(HEIGHT, y + most);
    row++
  ) {
    for (let i = Math.max(0, Math.floor(x - most)); i < Math.min(WIDTH, x + most); i++) {
      const [aside, down] = [i - x, row - y];
      const out = Math.hypot(aside, down) / most;
      if (out >= 1) continue;
      const spot = row * WIDTH + i;
      // Flat, with a round edge.
      const thick =
        high * Math.min(1, 1.9 * Math.sqrt(1 - out * out)) * (1 + (0.45 * down) / most);
      film[spot] += thick * Math.max(0, 1 - film[spot] / 1.3);
    }
  }
}

// Pulls a `film` together as the skin of water does: soft over a few pixels, and then with a clear edge again.
function gather(film, spare) {
  for (const [from, to, step] of [
    [film, spare, 1],
    [spare, film, WIDTH]
  ])
    for (let i = 2 * step; i < SIZE - 2 * step; i++)
      to[i] =
        (from[i - 2 * step] +
          from[i - step] +
          from[i] +
          from[i + step] +
          from[i + 2 * step]) /
        5;
  for (let i = 0; i < SIZE; i++) film[i] = Math.max(0, film[i] - 0.012) * 1.04;
}

// For every place of the film the one it shows instead, up to a few pixels away, so that no drop stays a clean circle.
function createUnevenness(random) {
  const waves = Array.from({ length: 14 }, (_, i) => {
    const length = 16 + 5 * i;
    const angle = random() * Math.PI * 2;
    return {
      x: (Math.cos(angle) * 2 * Math.PI) / length,
      y: (Math.sin(angle) * 2 * Math.PI) / length,
      turn: random() * 7,
      aside: (random() - 0.5) * 0.11 * length,
      down: (random() - 0.5) * 0.15 * length
    };
  });
  const places = new Uint32Array(SIZE);
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) {
      let [fromX, fromY] = [x, y];
      for (const wave of waves) {
        const swing = Math.sin(wave.x * x + wave.y * y + wave.turn);
        fromX += wave.aside * swing;
        fromY += wave.down * swing;
      }
      const row = clamp(Math.round(fromY), 0, HEIGHT - 1);
      places[y * WIDTH + x] = row * WIDTH + clamp(Math.round(fromX), 0, WIDTH - 1);
    }
  return places;
}

// The film of gutka. `land` begins it, `update` runs it on, `startWipe` and `wipe` take it away with the hand, and `draw`
// paints it over the picture.
export function createGutkaGlass(seed = 31) {
  const random = createRandom(seed);
  const film = new Float32Array(SIZE);
  const smear = new Float32Array(SIZE);
  const seen = new Float32Array(SIZE);
  const spare = new Float32Array(SIZE);
  const uneven = createUnevenness(random);
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
  const context = canvas.getContext('2d');
  const image = context.createImageData(WIDTH, HEIGHT);
  const splashes = createSplashes(random);
  const sheet = createSheet();
  // What the stroke that is under way has left at each place, from 1 down to 0.
  const kept = new Float32Array(SIZE).fill(1);
  let runs = [];
  // The drops that are still growing, with their size from 0 to 1, and how far the sheet has opened.
  let opening = [];
  let opened = 0;

  // The thickness of the sheet at a `spot` when it has opened so far.
  const readSheet = (spot, open) =>
    easeBetween(0, 0.05, sheet.inside[spot] - 1.5 * (1 - open)) * sheet.thick[spot];

  // Lets the runs begin at the lower edge of the sheet.
  function startRuns() {
    runs = RUNS.map(([across, length, waits, width]) => {
      const x = Math.round(across * WIDTH);
      let y = Math.round(0.68 * HEIGHT);
      while (y > 0.4 * HEIGHT && sheet.inside[y * WIDTH + x] < 0.03) y--;
      return {
        x,
        y,
        width,
        waits,
        speed: (length * HEIGHT) / RUNS_FOR,
        ends: y + length * HEIGHT,
        aside: (across - 0.5) * 0.12,
        sway: random() * 7
      };
    });
  }

  // Everything that has landed `since` so many seconds.
  function land(since) {
    const open = 1 - (1 - clamp(since / OPENS, 0, 1)) ** 2;
    if (opened < 1 && open === 1) {
      for (let i = 0; i < SIZE; i++) film[i] = Math.max(film[i], readSheet(i, 1));
      startRuns();
    }
    opened = open;
    opening = [];
    for (const splash of splashes) {
      const size = clamp((since - splash.late * 0.05) / OPENS, 0, 1);
      if (size === 0 || splash.isOpen) continue;
      // Only whole ones stay in the film, because every step adds to it.
      if (size < 1) {
        opening.push([splash, 1 - (1 - size) ** 3]);
        continue;
      }
      stamp(film, splash, 1);
      splash.isOpen = true;
    }
  }

  // Thin runs creep down, now quicker and now slower, and what was smeared dries.
  function update(dt) {
    for (const run of runs) {
      run.waits -= dt;
      if (run.waits > 0 || run.y > run.ends) continue;
      const way = run.speed * (1 + 0.6 * Math.sin(run.sway + run.y * 0.035)) * dt;
      const steps = Math.ceil(way);
      for (let i = 0; i < steps; i++) {
        run.y += way / steps;
        run.x += (way / steps) * (run.aside + 0.14 * Math.sin(run.sway + run.y * 0.045));
        stamp(film, { x: run.x, y: run.y, radius: run.width, high: 0.11 }, 1);
      }
    }
    const share = Math.exp(-dt / DRIES);
    for (let i = 0; i < SIZE; i++) smear[i] *= share;
  }

  // Begins a stroke of the hand.
  const startWipe = () => kept.fill(1);

  // The hand is on the glass at { x, y, tilt, size }: its middle from the middle of the upper edge, how far it leans to the
  // right in radians, and how many metres the picture is high there. It leaves the share `leaves` of the film in streaks.
  function wipe({ x: handX, y: handY, tilt, size }, leaves) {
    const [middleX, middleY] = [WIDTH / 2 + handX * HEIGHT, handY * HEIGHT];
    const [long, wide] = [HAND.long / 2, HAND.wide / 2].map(
      (half) => (half / size) * HEIGHT
    );
    const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
    const reach = Math.ceil(Math.hypot(long, wide));
    const isOver = (x, y) => {
      const [aside, down] = [x - middleX, y - middleY];
      // Towards the fingertips and across, from -1 to 1.
      return [(aside * sin - down * cos) / long, (aside * cos + down * sin) / wide];
    };
    const [fromY, toY] = [middleY - reach, middleY + reach].map((y) =>
      clamp(Math.round(y), 0, HEIGHT)
    );
    const [fromX, toX] = [middleX - reach, middleX + reach].map((x) =>
      clamp(Math.round(x), 0, WIDTH)
    );
    for (let y = fromY; y < toY; y++)
      for (let x = fromX; x < toX; x++) {
        const [up, across] = isOver(x, y);
        if (Math.abs(up) >= 1 || Math.abs(across) >= 1) continue;
        // Fingers and the parts of the palm press differently, which leaves streaks along the way of the hand.
        const streak = clamp(
          0.42 +
            0.75 * noise(up * 5, 2.5, leaves * 9) +
            0.5 * noise(up * 19, 7.5, leaves * 9),
          0,
          1
        );
        const presses = easeBetween(1, 0.84, Math.abs(up));
        const left = lerp(1, leaves * (0.12 + 0.88 * streak ** 2), presses);
        const spot = y * WIDTH + x;
        if (left >= kept[spot]) continue;
        const before = film[spot] / kept[spot];
        film[spot] *= left / kept[spot];
        kept[spot] = left;
        // It also draws a little along to where nothing was.
        const drawn =
          SMEAR * leaves * streak * presses * Math.min(0.6, 0.25 + 2 * before);
        smear[spot] = Math.max(smear[spot], drawn);
      }
    runs = runs.filter(({ x, y }) => isOver(x, y).some((share) => Math.abs(share) >= 1));
  }

  // Lights the film from above on the left, where the sun is, and paints it `soft` pixels out of focus.
  function draw(target, { soft = 2, share = 1 }) {
    const isOpening = opened < 1;
    for (let i = 0; i < SIZE; i++)
      seen[i] = isOpening ? Math.max(film[i], readSheet(i, opened)) : film[uneven[i]];
    for (const [splash, size] of opening) stamp(seen, splash, size);
    for (const { x, y, width } of runs)
      stamp(seen, { x, y, radius: width * 1.35, high: 0.4 }, 1);
    gather(seen, spare);
    const { data } = image;
    for (let y = 1; y < HEIGHT - 1; y++) {
      for (let x = 1; x < WIDTH - 1; x++) {
        const spot = y * WIDTH + x;
        const thick = seen[spot];
        const dried = smear[spot];
        const cell = spot * 4;
        if (thick < 0.01 && dried < 0.01) {
          data[cell + 3] = 0;
          continue;
        }
        const aside = seen[spot + 1] - seen[spot - 1];
        const down = seen[spot + WIDTH] - seen[spot - WIDTH];
        const length = Math.hypot(aside, down, 0.3);
        // How much each slope looks at the light, and away from it.
        const towards = (0.5 * aside + 0.72 * down + 0.48 * 0.3) / length;
        const glint = clamp((towards - 0.8) / 0.19, 0, 1) ** 2 * Math.min(1, thick * 4);
        const deep = 1 - Math.exp(-2.6 * thick);
        const cover = easeBetween(0.01, 0.09, thick);
        const shade = 1 - 0.38 * clamp(-towards, 0, 1);
        const body = cover * (0.2 + 0.76 * deep);
        const alpha = Math.max(body, dried * (1 - cover) * 0.9);
        for (let part = 0; part < 3; part++)
          data[cell + part] = lerp(
            lerp(THIN[part], THICK[part], deep) * shade,
            SHINE[part],
            0.4 * glint
          );
        data[cell + 3] = 255 * Math.min(0.97, alpha + 0.12 * glint * cover);
      }
    }
    context.putImageData(image, 0, 0);
    target.save();
    target.globalAlpha = share;
    target.filter = `blur(${soft}px)`;
    target.imageSmoothingQuality = 'high';
    target.drawImage(canvas, 0, 0, WIDTH * 2, HEIGHT * 2);
    target.restore();
  }

  return { land, update, startWipe, wipe, draw };
}

// Draws the spray that flies at the eyes `left` seconds before it lands, out of a point of the picture { x, y }: fine
// drops, blurred along their way because they are so close.
export function drawFlyingDrops(target, left, from) {
  const random = createRandom(9);
  target.save();
  target.filter = 'blur(2.5px)';
  for (let i = 0; i < 420; i++) {
    const [toX, toY, size, late, uneven] = Array.from({ length: 5 }, random);
    const near = 0.16 / (0.16 + Math.max(0.004, left * (1 + 0.8 * late) * 9));
    const [x, y] = [lerp(from.x, toX * 1080, near), lerp(from.y, toY * 1920, near)];
    const radius = (1.6 + 11 * size ** 5) * near;
    const long = radius * (1.6 + 2.6 * uneven);
    target.save();
    target.translate(x, y);
    target.rotate(Math.atan2(y - from.y, x - from.x) + 0.3 * (uneven - 0.5));
    target.fillStyle = `rgba(${lerp(70, 128, late)}, ${lerp(32, 62, late)}, ${lerp(12, 24, late)}, 0.72)`;
    target.beginPath();
    target.ellipse(0, 0, long, radius, 0, 0, Math.PI * 2);
    target.fill();
    target.restore();
  }
  target.restore();
}
