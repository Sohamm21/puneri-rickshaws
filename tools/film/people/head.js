import * as THREE from 'three';
import { easeBetween, lerp } from '../../../shared/math.js';
import { bump, carve, cut, join, keep, limb, noise, oval } from './field.js';

// A head for a camera from close by. It is sculpted round the middle between both eyes: x to its right, y up, and here
// `f` to the front, although the front of a person is towards -z. Everything is in metres.

const EYE = { x: 0.0315, f: 0.062, radius: 0.0125, halfWidth: 0.0148 };
const MOUTH = { y: -0.0638, halfWidth: 0.0265 };
const STEP = 0.0012;
const colour = (hex) => new THREE.Color(hex);
const isBetween = (value, from, to, soft) =>
  easeBetween(from - soft, from + soft, value) *
  (1 - easeBetween(to - soft, to + soft, value));

// How high the lids are at `x` metres beside the middle of the eye, away from the nose, as [lower, upper].
function getLids(x, { eyeOpen }) {
  const share = 1 - Math.min(1, (x / EYE.halfWidth) ** 2);
  const slant = 0.07 * x;
  return [
    slant - 0.0042 * share ** 0.8 * eyeOpen,
    slant + 0.0058 * share ** 0.62 * eyeOpen
  ];
}

// How much thinner the lips are at `side` metres from the middle, and how far their corners go up.
const getLipShare = (side) => 1 - 0.72 * Math.min(1, side / MOUTH.halfWidth) ** 1.7;
const getSmile = (side, { mouth }) => 0.0012 * (side / 0.026) ** 2 * mouth;

function addEyes(d, x, y, f, face) {
  const side = Math.abs(x);
  const [ex, ef] = [side - EYE.x, f - EYE.f];
  const isFront = f > 0.04 ? 1 : 0;
  const ball = Math.hypot(ex, y, ef);
  const [low, high] = getLids(ex, face);
  const shut = Math.max(y - high, low - y, Math.abs(ex) - EYE.halfWidth);
  // Lids round the eyeball, open in the middle.
  const lids = cut(ball - EYE.radius - 0.0016, Math.max(shut, -ef), 0.0009);
  let near = join(d, lids, 0.0035);
  near = cut(near, Math.max(shut, 0.004 - ef, ball - 0.02), 0.0008);
  // The fold of the upper lid, and the bag under the eye.
  const within = Math.exp(-((ex / 0.013) ** 4)) * isFront;
  near += 0.0011 * bump(y - high - 0.0052, 0.0011) * within;
  near -=
    0.0012 * face.age * bump(y + 0.0135 - 0.002 * (ex / 0.012) ** 2, 0.0032) * within;
  return near;
}

function addNose(d, x, y, f, { nose }) {
  const side = Math.abs(x);
  let near = limb(
    x,
    y,
    f,
    [0, 0.012, 0.0735],
    [0, -0.031, 0.094],
    0.0066 * nose,
    0.0088 * nose
  );
  near = join(d, near, 0.011);
  near = join(near, oval(x, y + 0.0345, f - 0.0965, 0.0095 * nose, 0.0085, 0.009), 0.006);
  near = join(
    near,
    oval(side - 0.0118 * nose, y + 0.0385, f - 0.0855, 0.0066 * nose, 0.0068, 0.0092),
    0.0045
  );
  const nostril = oval(
    side - 0.0062 * nose,
    y + 0.0462,
    f - 0.0915,
    0.0036,
    0.0034,
    0.0052
  );
  return cut(near, nostril, 0.0022);
}

// The mound of the teeth, both lips and the line between them.
function addMouth(d, x, y, f, face) {
  const side = Math.abs(x);
  const smile = getSmile(side, face);
  const thin = getLipShare(side);
  const bow = 0.001 * bump(side, 0.0035);
  const lipF = f - 0.0785 + 0.0125 * (side / 0.026) ** 2;
  const ends = Math.max(0, side - 0.0245);
  const upper = Math.hypot(ends, (y + 0.0592 - smile + bow) * 1.05, lipF) - 0.0047 * thin;
  const lower =
    Math.hypot(ends, (y + 0.0688 - smile) * 0.95, lipF + 0.0006) - 0.0062 * thin;
  let near = join(d, oval(x, y + 0.063, f - 0.058, 0.03, 0.021, 0.0225), 0.014);
  near = join(join(near, upper, 0.0035), lower, 0.0035);
  const line = bump(y - MOUTH.y - smile, 0.0011) * easeBetween(0.028, 0.024, side);
  return near + 0.0021 * line * (f > 0.05 ? 1 : 0);
}

// Furrows, folds and lines, more of them with `age`.
function addLines(d, x, y, f, { age }) {
  if (f < 0.04) return d;
  const side = Math.abs(x);
  let near = d + 0.0009 * bump(x, 0.0028) * bump(y + 0.0515, 0.005);
  near += 0.0016 * bump(x, 0.017) * bump(y + 0.0795, 0.0042);
  const fold = limb(side, y, 0, [0.0175, -0.036, 0], [0.0325, -0.067, 0], 0, 0);
  near += 0.0022 * age * bump(fold, 0.0026);
  for (const line of [0.046, 0.056])
    near +=
      0.0005 *
      age *
      bump(y - line - 0.0015 * Math.cos(x * 70), 0.0013) *
      Math.exp(-((x / 0.036) ** 4));
  const crow = Math.abs(noise(y * 260, 3, 1)) * isBetween(side, 0.049, 0.062, 0.003);
  return near + 0.0006 * age * crow * easeBetween(0.016, 0.008, Math.abs(y));
}

function addEar(d, side, y, f) {
  const [ox, oy, of] = [
    side - 0.0705 - 0.16 * Math.max(0, -f - 0.002),
    y + 0.013,
    f + 0.012
  ];
  const lobe = oy < 0 ? 1 - 0.28 * Math.min(1, -oy / 0.03) : 1;
  let ear = oval(ox, oy, of, 0.005, 0.0275, 0.015 * lobe);
  ear = cut(ear, oval(ox - 0.0055, oy - 0.003, of - 0.002, 0.0054, 0.0185, 0.009), 0.003);
  ear = join(ear, oval(ox - 0.001, oy + 0.002, of - 0.0125, 0.0035, 0.007, 0.004), 0.003);
  return join(d, ear, 0.007);
}

// The neck leans forward to the head and gets wide at the shoulders.
function addNeck(d, x, y, f, { neck, age }) {
  const throat = limb(
    x,
    y,
    f,
    [0, -0.07, -0.012],
    [0, -0.185, -0.038],
    0.049 * neck,
    0.056 * neck
  );
  const shoulders = limb(
    Math.abs(x),
    y,
    f,
    [0.03, -0.16, -0.045],
    [0.12, -0.215, -0.05],
    0.034,
    0.04
  );
  let near = join(join(d, throat, 0.02), shoulders, 0.04);
  if (y > -0.1) return near;
  for (const ring of [-0.128, -0.143]) {
    const wavy = 0.12 * (f - 0.02) + 0.002 * noise(x * 40, 1, 2);
    near += 0.0004 * age * bump(y - ring - wavy, 0.0024);
  }
  return near;
}

// The face, neck and ears without hair.
function createSkinField(face) {
  const { jaw, cheeks, age } = face;
  return (x, y, z) => {
    const f = -z;
    const side = Math.abs(x);
    let d = oval(x, y - 0.03, f + 0.008, 0.073, 0.081, 0.092);
    d = join(d, oval(x, y + 0.03, f - 0.022, 0.0595, 0.074, 0.06), 0.022);
    // Jaw, chin, cheeks, and what hangs beside the chin with age.
    d = join(d, oval(x, y + 0.072, f - 0.026, 0.046 * jaw, 0.031, 0.047), 0.02);
    d = join(d, oval(x, y + 0.094, f - 0.06, 0.018 * jaw, 0.0135, 0.0165), 0.018);
    const cheek = oval(
      side - 0.037,
      y + 0.026,
      f - 0.05,
      0.025 * cheeks,
      0.021,
      0.025 * cheeks
    );
    d = join(d, cheek, 0.018);
    const jowl = oval(
      side - 0.034 * jaw,
      y + 0.069,
      f - 0.044,
      0.019,
      0.021,
      0.018 + 0.004 * age
    );
    d = join(d, jowl, 0.02);
    // The edge of the brow, and the sockets below it.
    const ridge = limb(
      side,
      y,
      f,
      [0.006, 0.02, 0.072],
      [0.041, 0.022, 0.055],
      0.0105,
      0.0095
    );
    d = join(d, ridge, 0.016);
    d = cut(d, oval(side - 0.031, y - 0.001, f - 0.088, 0.0205, 0.0125, 0.0165), 0.011);
    d = cut(d, oval(side - 0.0145, y - 0.003, f - 0.085, 0.007, 0.009, 0.0085), 0.008);
    d = addEyes(d, x, y, f, face);
    d = addNose(d, x, y, f, face);
    d = addMouth(d, x, y, f, face);
    d = addLines(d, x, y, f, face);
    d = addEar(d, side, y, f);
    d = addNeck(d, x, y, f, face);
    // The chest, which clothes cover.
    d = join(d, oval(x, y + 0.262, f + 0.012, 0.148, 0.062, 0.082), 0.03);
    // Skin is never quite smooth.
    return d + 0.00008 * noise(x * 420, y * 420, z * 420);
  };
}

// The colour of the skin at a place, with brows, lips, tired eyes and spots.
function createSkinPaint(face) {
  const { skin, lips, brows, stubble = 0, age } = face;
  const base = colour(skin);
  const deep = base.clone().multiply(new THREE.Color(0.62, 0.5, 0.47));
  const red = base.clone().multiply(new THREE.Color(1.06, 0.82, 0.78));
  const line = deep.clone().multiplyScalar(0.35);
  const [lip, brow] = [lips, brows].map(colour);

  function paintFront(tone, x, y) {
    const side = Math.abs(x);
    const ex = side - EYE.x;
    const near = 1 - easeBetween(0.6, 1.7, Math.hypot(ex / 0.02, (y + 0.003) / 0.013));
    tone.lerp(deep, 0.55 * near * (0.6 + 0.4 * age));
    const [low, high] = getLids(ex, face);
    // Lashes make the edge of the lids dark, the upper one more.
    if (Math.abs(ex) < EYE.halfWidth + 0.001) {
      tone.lerp(brow, 0.9 * isBetween(y, high - 0.0008, high + 0.0011, 0.0005));
      tone.lerp(brow, 0.35 * isBetween(y, low - 0.001, low + 0.0004, 0.0005));
    }
    // Brows of single hairs that lie towards the temples.
    const along = (side - 0.0125) / 0.036;
    const rise = Math.sin(Math.min(1, Math.max(0, along)) * 2.35);
    const middle = 0.0195 + 0.0052 * rise + face.browUp;
    const half = 0.0031 * face.browWidth * (1 - 0.6 * along ** 2);
    const hairs = 0.62 + 0.55 * noise(side * 520 - y * 500, y * 800 + side * 90, 5);
    const isBrow =
      isBetween(along, 0, 1, 0.07) * isBetween(y, middle - half, middle + half, 0.0011);
    tone.lerp(brow, Math.max(0, Math.min(1, hairs * isBrow)));
    const thin = getLipShare(side);
    const smile = getSmile(side, face);
    const isMouth = easeBetween(0.027, 0.0245, side);
    const [bottom, top] = [-0.0114, 0.0093].map((edge) => MOUTH.y + smile + edge * thin);
    const isLip = isBetween(y, bottom, top, 0.0009) * isMouth;
    tone.lerp(lip, 0.8 * isLip * (1 + 0.15 * noise(x * 700, y * 90, 1)));
    tone.lerp(line, 0.85 * bump(y - MOUTH.y - smile, 0.0008) * isMouth);
  }

  return (x, y, z, open) => {
    const f = -z;
    const side = Math.abs(x);
    const tone = base.clone();
    tone.multiplyScalar(
      1 + 0.07 * noise(x * 60, y * 60, z * 60) + 0.05 * noise(x * 260, y * 260, z * 260)
    );
    if (f > 0.02) tone.lerp(red, 0.7 * bump(side - 0.04, 0.02) * bump(y + 0.03, 0.018));
    if (f > 0.07) tone.lerp(red, 0.6 * bump(x, 0.016) * bump(y + 0.036, 0.012));
    if (f > 0.03) paintFront(tone, x, y);
    if (stubble > 0 && y > -0.112) {
      const beard =
        easeBetween(-0.03, -0.052, y - side * 0.35) * easeBetween(-0.02, 0, f);
      const dots = 0.55 + 0.6 * noise(x * 900, y * 900, z * 900);
      tone.lerp(brow, Math.max(0, Math.min(0.75, stubble * beard * dots)));
    }
    // Light that goes through skin keeps folds red instead of black.
    const shade = lerp(0.42, 1, open);
    return { r: tone.r * lerp(0.55, 1, open), g: tone.g * shade, b: tone.b * shade };
  };
}

// How far a place is above the edge of the hair. `line` lists [degrees from the middle of the face, height].
function getAboveHairline(x, y, f, line) {
  const angle = Math.abs(Math.atan2(x, f + 0.008)) * (180 / Math.PI);
  const next = Math.max(
    1,
    line.findIndex(([degrees]) => degrees >= angle)
  );
  const [[from, low], [to, high]] = [line[next - 1], line[next]];
  return y - lerp(low, high, easeBetween(from, to, angle));
}

// Strands of hair by their way round the head, each with a height and a shade of its own.
function getStrand(way, along) {
  const bend = 1.6 * noise(way * 9, along * 14, 2);
  return {
    height:
      0.6 * noise(way * 24 + bend, along * 4, 7) +
      0.4 * noise(way * 62 + bend, along * 7, 9),
    shade: noise(way * 44 + bend, along * 3, 13)
  };
}
// Hair that is combed back lies in planes through the axis of the head.
const getWay = (x, y) => Math.atan2(x, y + 0.02);

function createHairField(hair) {
  return (x, y, z) => {
    const f = -z;
    const head = oval(x, y - 0.03, f + 0.008, 0.073, 0.081, 0.092);
    const above = getAboveHairline(x, y, f, hair.line);
    const strand = getStrand(getWay(x, y), f);
    const full = easeBetween(-0.002, hair.softness, above);
    const parting = hair.parting * bump(x, 0.0028) * easeBetween(-0.03, 0.02, f);
    const lift = full * (hair.thickness - parting + 0.0008 * strand.height);
    let d = head - lift + 0.004 * (1 - full) + 0.0008;
    d = keep(d, -above * 0.7, 0.003);
    if (!hair.bun) return d;
    const [by, bf] = [y - hair.bun.y, f + hair.bun.back];
    const turns =
      0.0014 * Math.sin(Math.atan2(by, x) * 3 + Math.hypot(x, by) * 420) +
      0.0007 * noise(x * 400, by * 400, bf * 90);
    return join(d, oval(x, by, bf, 0.038, 0.034, 0.026) + turns, 0.007);
  };
}

function createHairPaint(hair) {
  const [dark, grey, scalp] = [hair.dark, hair.grey, hair.scalp].map(colour);
  return (x, y, z, open) => {
    const f = -z;
    const { shade, height } = getStrand(getWay(x, y), f);
    const above = getAboveHairline(x, y, f, hair.line);
    // Grey comes first at the temples and beside the parting.
    const early = hair.greyness * (0.35 + 0.9 * bump(above, 0.03) + 0.5 * bump(x, 0.018));
    const tone = dark.clone();
    tone.lerp(grey, 0.4 * easeBetween(0.6, 1.2, 0.5 + 0.35 * shade + early * 0.5));
    if (hair.parting > 0)
      tone.lerp(scalp, 0.8 * bump(x, 0.0016) * easeBetween(-0.03, 0.01, f));
    return tone.multiplyScalar(lerp(0.4, 1, open) * (1 + 0.25 * height));
  };
}

// The eyeballs, which look `gaze` to the side and up.
function createEyes({ gaze }) {
  const [white, iris, pupil, red] = [0xb9ada0, 0x2b1609, 0x050404, 0x8a4a3a].map(colour);
  return [-1, 1].map((side) => {
    const ball = new THREE.SphereGeometry(EYE.radius, 64, 48);
    const { position } = ball.attributes;
    const values = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const reach = Math.hypot(x - gaze[0] * EYE.radius, y - gaze[1] * EYE.radius);
      const tone = white
        .clone()
        .lerp(red, 0.35 * easeBetween(0.007, 0.0125, Math.abs(x)));
      if (z < 0) {
        tone.lerp(iris, 1 - easeBetween(0.0054, 0.0062, reach));
        tone.lerp(pupil, 1 - easeBetween(0.0018, 0.0026, reach));
      }
      // The upper lid throws a shade on it.
      tone.multiplyScalar(lerp(1, 0.45, easeBetween(-0.001, 0.0055, y)));
      values.set([tone.r, tone.g, tone.b], i * 3);
    }
    ball.setAttribute('color', new THREE.BufferAttribute(values, 3));
    ball.deleteAttribute('uv');
    return ball.translate(side * EYE.x, 0, -EYE.f);
  });
}

// All parts of a head as shapes { skin, hair, eyes }. `face` and `hair` say how it looks: see kaku.js.
export function createHead({ face, hair }) {
  return {
    skin: carve(
      createSkinField(face),
      { from: [-0.16, -0.27, -0.125], to: [0.16, 0.128, 0.135] },
      STEP,
      createSkinPaint(face)
    ),
    hair: carve(
      createHairField(hair),
      { from: [-0.1, -0.08, -0.125], to: [0.1, 0.135, 0.165] },
      STEP,
      createHairPaint(hair)
    ),
    eyes: createEyes(face)
  };
}
