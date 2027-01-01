import { clamp, easeBetween, lerp } from '../../../shared/math.js';

// The effects of joins.js, drawn on the pictures of the reel. Each `paint` gets the canvas with the picture as it is, and
// `at`, how many pictures after the middle of the cut it is seen: -0.5 is the last one before the cut, 0.5 the first after.

const [WIDTH, HEIGHT] = [1080, 1920];
// How far a swing of the camera goes, in shares of the picture, and in how many steps its blur is drawn.
const WHIP = { reach: 0.58, blur: 0.8, steps: 64 };
const DIVE = { scale: 3.4, steps: 24 };
const SPARKS = 110;
const PUFFS = 34;

const createLayer = (width = WIDTH, height = HEIGHT) =>
  new OffscreenCanvas(width, height);

// The same numbers from 0 to 1 each time.
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

// 0 at the ends of a join and 1 at its cut.
const getPeak = (at, { before, after }) =>
  at < 0 ? easeBetween(-before - 0.5, -0.5, at) : easeBetween(after + 0.5, 0.5, at);

// Averages the pictures that `draw(share)` draws, with shares from 0 to 1.
function smear(context, steps, draw) {
  for (let i = 0; i < steps; i++) {
    context.globalAlpha = 1 / (i + 1);
    draw(i / (steps - 1));
  }
  context.globalAlpha = 1;
}

export function createTransitions() {
  const copy = createLayer();
  const copyPen = copy.getContext('2d');
  const tall = createLayer(WIDTH, HEIGHT * 3);
  const wide = createLayer(WIDTH * 3, HEIGHT);
  // So low that its rows melt into each other when it is drawn over the whole picture.
  const bar = createLayer(1, 14);
  let puffs = [];

  function take(context) {
    copyPen.drawImage(context.canvas, 0, 0);
    return copy;
  }

  function paintWhip(context, at, { way, isUp = false, before, after }) {
    const picture = take(context);
    const share = at < 0 ? 1 + (at + 0.5) / before : 1 - (at - 0.5) / after;
    const amount = clamp(share, 0, 1) ** 2;
    const long = isUp ? tall : wide;
    const pen = long.getContext('2d');
    // The picture goes on at both sides as in a mirror.
    for (let i = 0; i < 3; i++) {
      const isMirrored = i !== 1;
      const start = isMirrored ? i + 1 : i;
      if (isUp) pen.setTransform(1, 0, 0, isMirrored ? -1 : 1, 0, HEIGHT * start);
      else pen.setTransform(isMirrored ? -1 : 1, 0, 0, 1, WIDTH * start, 0);
      pen.drawImage(picture, 0, 0);
    }
    const middle = amount * WHIP.reach * (at < 0 ? way : -way);
    smear(context, WHIP.steps, (step) => {
      const shift = middle + (step - 0.5) * amount * WHIP.blur;
      if (isUp) context.drawImage(long, 0, HEIGHT * (shift - 1));
      else context.drawImage(long, -WIDTH * (1 + shift), 0);
    });
  }

  // One column of the last picture, drawn out and in shade, is what goes by out of focus.
  function paintPass(context, at, { way, before, column }) {
    if (at <= -before + 0.6) {
      const pen = bar.getContext('2d');
      pen.drawImage(take(context), column * WIDTH, 0, 14, HEIGHT, 0, 0, 1, 14);
      pen.fillStyle = 'rgba(14,11,9,0.66)';
      pen.fillRect(0, 0, 1, 14);
    }
    const layer = copyPen;
    layer.clearRect(0, 0, WIDTH, HEIGHT);
    layer.drawImage(bar, 0, 0, 1, 14, 0, 0, WIDTH, HEIGHT);
    // How far its middle is from that of the picture, and where its two soft edges are.
    const middle = 0.5 + way * at * 0.58;
    const edges = layer.createLinearGradient(
      (middle - 1.02) * WIDTH,
      0,
      (middle + 1.02) * WIDTH,
      0
    );
    for (let i = 0; i <= 20; i++) {
      const across = Math.abs(i / 10 - 1) * 1.02;
      edges.addColorStop(i / 20, `rgba(0,0,0,${easeBetween(1, 0.5, across)})`);
    }
    layer.globalCompositeOperation = 'destination-in';
    layer.fillStyle = edges;
    layer.fillRect(0, 0, WIDTH, HEIGHT);
    layer.globalCompositeOperation = 'source-over';
    context.drawImage(copy, 0, 0);
    layer.clearRect(0, 0, WIDTH, HEIGHT);
  }

  function paintFlare(context, at, join) {
    const peak = getPeak(at, join);
    const share = easeBetween(-join.before, join.after, at);
    const [x, y] = [0, 1].map(
      (i) => lerp(join.from[i], join.to[i], share) * (i ? HEIGHT : WIDTH)
    );
    const [red, green, blue] = join.colour;
    const glow = (reach, strength, squeeze) => {
      context.save();
      context.globalCompositeOperation = 'screen';
      context.translate(x, y);
      context.scale(1, squeeze);
      const light = context.createRadialGradient(0, 0, 0, 0, 0, reach);
      for (let i = 0; i <= 12; i++) {
        const fall = (1 - i / 12) ** 2.2;
        light.addColorStop(i / 12, `rgba(${red},${green},${blue},${strength * fall})`);
      }
      context.fillStyle = light;
      context.fillRect(-reach, -reach, reach * 2, reach * 2);
      context.restore();
    };
    glow(400 + 2300 * peak, join.strength * peak, 1);
    glow(300 + 1300 * peak, 0.7 * peak, 0.045);
    // Light scatters inside the lens and takes the contrast away for a moment.
    context.save();
    context.globalCompositeOperation = 'screen';
    context.fillStyle = `rgba(${red},${green},${blue},${(join.haze ?? 0.3) * peak ** 2})`;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.restore();
  }

  function paintSparks(context, at, join) {
    const random = createRandom(4711);
    const since = at + join.before + 0.5;
    context.save();
    context.globalCompositeOperation = 'lighter';
    context.lineCap = 'round';
    const [startX, startY] = [join.from[0] * WIDTH, join.from[1] * HEIGHT];
    for (let i = 0; i < SPARKS; i++) {
      const angle = random() * Math.PI * 2;
      const pace = 34 + 120 * random() ** 1.6;
      const born = random() * 6 - 1;
      const life = 4 + random() * 6;
      const size = 1 + 4.5 * random() ** 3;
      const heat = random();
      const age = since - born;
      if (age <= 0 || age > life) continue;
      // They come closer to the lens, so they get faster on the picture.
      const getSpot = (moment) => {
        const way = pace * moment * (1 + 0.09 * moment);
        return [
          startX + Math.cos(angle) * way,
          startY + Math.sin(angle) * way * 0.9 + 1.6 * moment * moment
        ];
      };
      const [tail, head] = [getSpot(Math.max(0, age - 0.75)), getSpot(age)];
      const fade = easeBetween(life, life * 0.5, age);
      const line = context.createLinearGradient(...tail, ...head);
      line.addColorStop(0, 'rgba(255,110,25,0)');
      line.addColorStop(
        1,
        `rgba(255,${Math.round(165 + 70 * heat)},${Math.round(70 + 110 * heat)},${fade})`
      );
      context.strokeStyle = line;
      context.lineWidth = size * (1 + age * 0.12);
      context.beginPath();
      context.moveTo(...tail);
      context.lineTo(...head);
      context.stroke();
    }
    context.restore();
    paintFlare(context, at, {
      ...join,
      to: join.from,
      colour: [255, 170, 80],
      strength: 0.4,
      haze: 0.06
    });
  }

  // Falls on into a dark place of the picture, ever faster.
  function paintDive(context, at, { before, after, from }) {
    if (at > 0) {
      paintDark(context, at, { after });
      return;
    }
    const picture = take(context);
    const getScale = (moment) => DIVE.scale ** (clamp(1 + moment / before, 0, 1) ** 2.4);
    const [x, y] = [from[0] * WIDTH, from[1] * HEIGHT];
    smear(context, DIVE.steps, (step) => {
      const scale = getScale(at - 0.5 + step);
      context.drawImage(
        picture,
        x - x * scale,
        y - y * scale,
        WIDTH * scale,
        HEIGHT * scale
      );
    });
    context.fillStyle = `rgba(0,0,0,${easeBetween(-3.5, 0.2, at) * 0.9})`;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }

  function paintDark(context, at, { after }) {
    context.fillStyle = `rgba(0,0,0,${clamp(1 - at / (after + 0.5), 0, 1) ** 1.5})`;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }

  // Cuts soft puffs out of a `picture` that is full of dust, for `smoke`: blue and grey, with the light of the street lamp
  // on their upper right.
  function keepDust(picture) {
    puffs = [
      [120, 1050],
      [420, 1200],
      [250, 1330],
      [60, 1240],
      [470, 1060]
    ].map(([x, y], number) => {
      const puff = createLayer(560, 560);
      const pen = puff.getContext('2d');
      pen.filter = 'grayscale(1) contrast(3) brightness(0.9)';
      pen.drawImage(picture, x, y, 560, 560, 0, 0, 560, 560);
      pen.filter = 'none';
      pen.globalCompositeOperation = 'multiply';
      const shade = pen.createLinearGradient(430, 60, 130, 500);
      shade.addColorStop(0, number % 2 ? 'rgb(214,190,168)' : 'rgb(178,186,208)');
      shade.addColorStop(0.45, 'rgb(112,126,162)');
      shade.addColorStop(1, 'rgb(46,56,86)');
      pen.fillStyle = shade;
      pen.fillRect(0, 0, 560, 560);
      pen.globalCompositeOperation = 'destination-in';
      const edge = pen.createRadialGradient(280, 280, 0, 280, 280, 280);
      for (let i = 0; i <= 10; i++)
        edge.addColorStop(
          i / 10,
          `rgba(0,0,0,${(1 - easeBetween(0.1, 1, i / 10)) * 0.85})`
        );
      pen.fillStyle = edge;
      pen.fillRect(0, 0, 560, 560);
      return puff;
    });
  }

  // It comes from the wheels at the lower left, covers everything at the cut and goes away to the right.
  function paintSmoke(context, at, join) {
    const random = createRandom(977);
    const peak = getPeak(at, join);
    const span = join.before + join.after;
    const share = (at + join.before) / span;
    for (let i = 0; i < PUFFS; i++) {
      const [homeX, homeY] = [random() * 1.3 - 0.15, random() * 1.25 - 0.1];
      const late = 0.35 * (homeX * 0.5 + (1 - homeY) * 0.5) + 0.12 * random();
      // Its light side stays up.
      const turn = (random() - 0.5) * 0.9 + (random() - 0.5) * 0.7 * share;
      const size = (0.55 + 0.6 * random()) * (0.75 + 0.7 * share) * WIDTH;
      const strength =
        at < 0
          ? easeBetween(late * 0.75, late * 0.75 + 0.22, share)
          : easeBetween(join.after * (0.5 + 0.55 * random()), 0, at);
      const drift = share - join.before / span;
      context.save();
      context.globalAlpha = clamp(strength * (0.55 + 0.45 * peak), 0, 1);
      context.translate(
        (homeX + drift * (0.35 + 0.3 * homeX)) * WIDTH,
        (homeY - drift * 0.22) * HEIGHT
      );
      context.rotate(turn);
      context.drawImage(puffs[i % puffs.length], -size / 2, -size / 2, size, size);
      context.restore();
    }
  }

  const paints = {
    whip: paintWhip,
    pass: paintPass,
    flare: paintFlare,
    sparks: paintSparks,
    dive: paintDive,
    smoke: paintSmoke,
    dark: (context, at, join) => at > 0 && paintDark(context, at, join)
  };
  return {
    keepDust,
    // Draws what belongs to `join` over a picture, if it is close enough to the cut.
    paint(context, at, join) {
      if (at < -join.before || at > join.after) return;
      paints[join.kind]?.(context, at, join);
    }
  };
}
