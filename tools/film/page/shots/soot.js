import * as THREE from 'three';
import { clamp, easeBetween, lerp } from '../../../../shared/math.js';
import { createRandom } from '../../../../shared/random.js';
import { getPoint, getVelocity } from '../effects/driving.js';
import { getPush } from '../lens.js';
import { createTrack } from '../track.js';
import { bang } from './bang.js';
import { RIVAL, RIVAL_BIKE } from './cast.js';
import { chooseTraffic } from './tools.js';

const START = 667;
const BANG = 0.12;
// When the smoke reaches the auto, and from when to when it blackens the glass.
const HITS = 0.24;
const BLACKENS = [HITS, HITS + 0.24];
// When it tears open for a moment, and when he comes out of it.
const GAP = [0.55, 0.92];
const CLOUD_ENDS = 1.25;
// The picture on the windscreen, 1.08 m wide.
const GLASS = { width: 1024, height: 576 };
// The wiper turns round this place of it, below its lower edge, and goes across once.
const WIPER = { x: 512, y: 640, inner: 90, outer: 590, from: -2.95, to: -0.2 };
const WIPE = [1.34, 1.6];

// How much longer than wide its patches are, because soot runs down: 1 for not at all, and less for longer.
const STREAKS = 0.3;

// Uneven numbers from 0 to 1 over a picture, in patches of about `size` pixels.
function createPatches(random, size) {
  const columns = Math.ceil(GLASS.width / size) + 2;
  const grid = Array.from({ length: columns * columns }, random);
  return (x, y) => {
    const [column, row] = [Math.floor(x / size), Math.floor(y / size)];
    const [across, down] = [x / size - column, y / size - row].map((share) =>
      easeBetween(0, 1, share)
    );
    const read = (i, j) => grid[(row + j) * columns + column + i];
    return lerp(
      lerp(read(0, 0), read(1, 0), across),
      lerp(read(0, 1), read(1, 1), across),
      down
    );
  };
}

// Paints soot as a cloud leaves it on glass: nearly black, thinner in uneven places, with fine specks and greasy drops
// that ran down.
function paintSoot(context, { width, height }) {
  const random = createRandom(77);
  const layers = [
    [150, 0.5],
    [52, 0.3],
    [15, 0.2]
  ].map(([size, share]) => [createPatches(random, size), share]);
  const picture = context.createImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    const [x, y] = [i % width, Math.floor(i / width)];
    const thick = layers.reduce(
      (sum, [read, share]) => sum + share * read(x, y * STREAKS),
      0
    );
    const cover = lerp(0.5, 0.985, easeBetween(0.34, 0.54, thick));
    const speck = (random() - 0.5) * 0.05;
    picture.data.set([9, 8, 7, 255 * clamp(cover + speck, 0, 1)], i * 4);
  }
  context.putImageData(picture, 0, 0);
  context.lineCap = 'round';
  for (let i = 0; i < 30; i++) {
    const [x, y] = [random() * width, random() * height * 0.8];
    context.strokeStyle = `rgba(6, 5, 5, ${0.5 + 0.4 * random()})`;
    context.lineWidth = 2 + 3 * random();
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + (random() - 0.5) * 6, y + 20 + 70 * random());
    context.stroke();
  }
}

// Shot 9: the bang through the eyes of the driver behind the bike. The black cloud hits his windscreen, he steers blindly
// past somebody else, and the lights of the street come back.
export const soot = {
  timeOfDay: 'blue',
  looks: 40,
  clears: bang.clears,
  finish: { exposure: 1.9 },
  direct(kit) {
    const { at, onRoad, effects, actors, getGround, stage, getLevel } = kit;
    const { smoke, sparks, random } = effects;
    const drive = (points, more = {}) =>
      createTrack({
        ...more,
        points: onRoad(
          points.map(([t, ahead, offset]) => ({ t, along: START + ahead, offset }))
        )
      });
    const hero = drive([
      [-1.5, -16.5, -0.9],
      [0, 0, -0.85],
      [0.45, 4.7, -0.85],
      [0.85, 8, -1.3],
      [1.15, 10.6, 0],
      [1.5, 13.8, 0.4],
      [2.3, 22.5, 0],
      [2.8, 28.5, -0.2]
    ]);
    const bike = drive(
      [
        [-1.5, -12, -0.7],
        [0, 4.2, -0.7],
        [0.45, 10.5, -0.6],
        [1.2, 23, -0.2],
        [2.3, 43, 0.4],
        [2.8, 52, 0.6]
      ],
      { vehicle: 'bike' }
    );
    const slow = drive([
      [-1.5, 3, -2.7],
      [0, 9.4, -2.5],
      [0.85, 12.3, -2.4],
      [1.5, 14.6, -2.4],
      [2.8, 19.2, -2.4]
    ]);
    const glass = new OffscreenCanvas(GLASS.width, GLASS.height);
    paintSoot(glass.getContext('2d'), GLASS);
    // What is on the glass together with the wiper.
    const shown = new OffscreenCanvas(GLASS.width, GLASS.height);
    const shownContext = shown.getContext('2d');
    const texture = new THREE.CanvasTexture(shown);
    texture.colorSpace = THREE.SRGBColorSpace;
    let hasBanged = false;
    let owed = 0;

    // The flame out of the pipe, and light on the dashboard and his hands.
    function explode() {
      actors.bang('bike');
      const place = getPoint(
        actors.getRival('bike'),
        { right: 0.2, front: -0.85, up: 0.36 },
        getGround
      );
      effects.flare({ ...place, y: place.y + 0.6 }, 70, 0.34);
      const { x, z } = getVelocity(actors.getRival('bike'));
      for (let i = 0; i < 20; i++) {
        const force = random();
        const away = {
          x: x * (0.95 - 0.6 * force) + (random() - 0.5) * 3,
          y: random() * 2.6,
          z: z * (0.95 - 0.6 * force) + (random() - 0.5) * 3
        };
        const look = { size: 0.09 + 0.1 * random(), growth: 4, life: 0.12 };
        smoke.add('flame', place, away, { ...look, opacity: 0.4, softness: 0.1 });
      }
      sparks.burst(
        place,
        { x: x * 0.7, y: 0.9, z: z * 0.7 },
        { count: 160, spread: 3, life: 0.3, brightness: 2 }
      );
    }

    // The cloud before the glass, and rags of it that slide off to both sides at last. Its puffs go along with the auto and
    // do not live long, or they would come in to the driver.
    function roll(time, dt) {
      if (time < BANG || time > CLOUD_ENDS + 0.35) return;
      const { x, z } = getVelocity(actors.getHero());
      const isRag = time > CLOUD_ENDS;
      // It starts at the pipe of the bike and rolls up to him.
      const share = easeBetween(BANG, HITS + 0.05, time);
      const [nearest, wide] = [lerp(3.6, 2.5, share), lerp(1.6, 5, share)];
      owed += dt * (isRag ? 50 : 380);
      for (; owed > 1; owed--) {
        const side = (random() - 0.5) * wide;
        // On the side of the other auto.
        if (side < 0 && time > GAP[0] && time < GAP[1]) continue;
        const place = getPoint(
          actors.getHero(),
          {
            right: isRag ? Math.sign(side) * (0.7 + Math.abs(side) * 0.5) : side,
            front: nearest + random() * lerp(0.8, 2.6, share),
            up: 0.3 + random() * lerp(1, 2.1, share)
          },
          getLevel
        );
        const along = 0.72 + 0.3 * random();
        const away = {
          x: x * along + (random() - 0.5) * 2,
          y: 0.4 + random() * 2,
          z: z * along + (random() - 0.5) * 2
        };
        smoke.add('black', place, away, {
          size: 0.45 + 0.35 * random(),
          growth: 2.6,
          life: 0.36,
          opacity: isRag ? 0.4 : 0.75,
          softness: 0.5
        });
      }
    }

    const getAngle = (time) =>
      lerp(WIPER.from, WIPER.to, easeBetween(WIPE[0], WIPE[1], time));

    // The soot at a `time`: gone where the wiper has been. Its worn rubber leaves lines behind.
    function drawSoot(context, time) {
      const { x, y, inner, outer, from } = WIPER;
      context.clearRect(0, 0, GLASS.width, GLASS.height);
      context.globalAlpha = easeBetween(...BLACKENS, time);
      context.filter = 'blur(5px)';
      context.drawImage(glass, 0, 0);
      context.filter = 'none';
      context.globalAlpha = 1;
      if (time <= WIPE[0]) return;
      context.save();
      context.globalCompositeOperation = 'destination-out';
      context.lineWidth = 11;
      const lines = createRandom(5);
      for (let radius = inner; radius < outer; radius += 3 + 7 * lines()) {
        context.strokeStyle = `rgba(0, 0, 0, ${0.5 + 0.45 * lines()})`;
        context.beginPath();
        context.arc(x, y, radius, from, getAngle(time));
        context.stroke();
      }
      context.restore();
    }

    // The arm of the wiper on its way.
    function drawArm(context, time) {
      const { x, y, inner, outer } = WIPER;
      if (time <= WIPE[0] || time >= WIPE[1]) return;
      const angle = getAngle(time);
      const reach = (length) => [
        x + Math.cos(angle) * length,
        y + Math.sin(angle) * length
      ];
      context.strokeStyle = 'rgb(5, 5, 6)';
      context.lineWidth = 13;
      context.beginPath();
      context.moveTo(...reach(inner));
      context.lineTo(...reach(outer));
      context.stroke();
    }

    return {
      cast: {
        hero,
        springs: 0.4,
        others: [
          { id: 'bike', vehicle: 'bike', ...RIVAL_BIKE, track: bike },
          { id: 'slow', vehicle: 'auto', ...RIVAL, track: slow }
        ],
        keepsTraffic: chooseTraffic(kit, ({ along }) => along < 610)
      },
      // His own, the street lamp of bang.js over the footpath, and the tail lamps of the one whom he nearly hits.
      lamps: () => [
        { ...actors.getHero(), share: 0.07 },
        { ...at(680.5, 4.5, 4.6), glow: { colour: [7, 4.4, 2.6], reach: 22 } },
        {
          ...getPoint(actors.getRival('slow'), { front: -1.6, up: 0.7 }, getLevel),
          glow: { colour: [4.2, 0.3, 0.12], reach: 5 }
        }
      ],
      prepare() {
        stage.smoke.group.visible = false;
        const { model } = stage.getRide();
        model.showFromInside(true);
        model.setSoot(1);
        // The film paints the glass of the game, and nobody else may clean it.
        model.setSoot = () => {};
        model.root.traverse(({ material, skeleton }) => {
          if (material?.forceSinglePass) material.map = texture;
          // Of himself he only sees his arms: the bones of client/rickshaw/seatedSkin.js.
          if (skeleton?.bones.length === 9)
            for (const i of [0, 1, 2]) skeleton.bones[i].scale.setScalar(0.001);
        });
      },
      act(time, dt) {
        if (time >= BANG && !hasBanged) {
          hasBanged = true;
          explode();
        }
        roll(time, dt);
        drawSoot(shownContext, time);
        drawArm(shownContext, time);
        texture.needsUpdate = true;
      },
      view(time) {
        const state = actors.getHero();
        return {
          from: getPoint(state, { front: 0, up: 1.45 }, getLevel),
          at: getPoint(state, { front: 10, up: -0.45 }, getLevel),
          lens: 32,
          aperture: 11,
          focus: 3,
          push: 1.5 * getPush(time, HITS),
          roll: -0.1 * state.tilt
        };
      }
    };
  }
};
