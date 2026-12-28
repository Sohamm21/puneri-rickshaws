import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';

const SEED = 1630;
const SIZE = 512;
// Metres of wall that the picture covers, across and up.
export const PICTURE_SIZE = 2.4;
const STONE_COURSES = 8;
const BRICK = { courses: 32, perCourse: 10 };
const MORTAR = 225;
const CRACKS = 5;

const grey = (value) => `rgb(${value},${value},${value})`;

// Calls `draw` with the picture moved by its own size as well, so that it goes on over its edges.
function drawWrapped(context, moves, draw) {
  for (const [x, y] of moves) {
    context.save();
    context.translate(x * SIZE, y * SIZE);
    draw();
    context.restore();
  }
}

// One rough stone or brick, with light on its upper edge and shade below.
function drawBlock(context, x, y, width, height, corner, value) {
  context.fillStyle = grey(value);
  context.beginPath();
  context.roundRect(x, y, width, height, corner);
  context.fill();
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x + corner, y, width - corner * 2, 2);
  context.fillStyle = 'rgba(0,0,0,0.3)';
  context.fillRect(x + corner, y + height - 2, width - corner * 2, 2);
}

// Basalt blocks of all lengths, in uneven courses.
function drawStones(context, random) {
  context.fillStyle = grey(MORTAR);
  context.fillRect(0, 0, SIZE, SIZE);
  const height = SIZE / STONE_COURSES;
  for (let course = 0; course < STONE_COURSES; course++) {
    const start = random() * SIZE;
    let along = 0;
    while (along < SIZE) {
      let width = 52 + random() * 66;
      if (SIZE - along - width < 45) width = SIZE - along;
      const x = start + along + 3 + random() * 2;
      const y = course * height + 3 + random() * 3;
      const value = Math.round(90 + random() * 62);
      const tall = height - 8 - random() * 3;
      const moves = [
        [0, 0],
        [-1, 0]
      ];
      drawWrapped(context, moves, () =>
        drawBlock(context, x, y, width - 7, tall, 9, value)
      );
      along += width;
    }
  }
}

// Thin bricks, each course half a brick further than the last.
function drawBricks(context, random) {
  context.fillStyle = grey(MORTAR);
  context.fillRect(0, 0, SIZE, SIZE);
  const height = SIZE / BRICK.courses;
  const width = SIZE / BRICK.perCourse;
  for (let course = 0; course < BRICK.courses; course++) {
    for (let i = 0; i < BRICK.perCourse; i++) {
      const x = (i + (course % 2) / 2) * width + 1.5;
      const value = Math.round(95 + random() * 60);
      const moves = [
        [0, 0],
        [-1, 0]
      ];
      drawWrapped(context, moves, () =>
        drawBlock(context, x, course * height + 1.5, width - 3, height - 3, 1, value)
      );
    }
  }
}

// Cracks that wander downwards and sometimes fork.
function drawCracks(context, random) {
  context.fillStyle = grey(0);
  context.fillRect(0, 0, SIZE, SIZE);
  context.strokeStyle = grey(255);
  context.lineJoin = 'round';
  const grow = (x, y, angle, steps, width) => {
    const points = [[x, y]];
    for (let i = 0; i < steps; i++) {
      angle += (random() - 0.5) * 1.1;
      x += Math.cos(angle) * 9;
      y += Math.sin(angle) * 9;
      points.push([x, y]);
      if (random() < 0.07 && steps > 8) {
        grow(
          x,
          y,
          angle + (random() < 0.5 ? 0.9 : -0.9),
          Math.floor(steps / 3),
          width * 0.7
        );
      }
    }
    const moves = [-1, 0, 1].flatMap((right) => [-1, 0, 1].map((down) => [right, down]));
    context.lineWidth = width;
    drawWrapped(context, moves, () => {
      context.beginPath();
      points.forEach((point) => context.lineTo(...point));
      context.stroke();
    });
  };
  for (let i = 0; i < CRACKS; i++) {
    const angle = Math.PI / 2 + (random() - 0.5) * 1.6;
    grow(random() * SIZE, random() * SIZE, angle, 16 + Math.floor(random() * 18), 1.5);
  }
}

// Adds a grey picture to one colour channel of another.
function addChannel(context, colour, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const channel = canvas.getContext('2d');
  draw(channel);
  channel.globalCompositeOperation = 'multiply';
  channel.fillStyle = colour;
  channel.fillRect(0, 0, SIZE, SIZE);
  context.globalCompositeOperation = 'lighter';
  context.drawImage(canvas, 0, 0);
}

let pictures = null;

// What walls are made of, drawn once: red is stone, green is brick and blue are cracks in plaster.
export function getWallPictures() {
  if (pictures) return pictures;
  const random = createRandom(SEED);
  pictures = createCanvasTexture(SIZE, SIZE, (context) => {
    context.fillStyle = '#000';
    context.fillRect(0, 0, SIZE, SIZE);
    addChannel(context, '#f00', (channel) => drawStones(channel, random));
    addChannel(context, '#0f0', (channel) => drawBricks(channel, random));
    addChannel(context, '#00f', (channel) => drawCracks(channel, random));
  });
  pictures.colorSpace = THREE.NoColorSpace;
  pictures.wrapS = THREE.RepeatWrapping;
  pictures.wrapT = THREE.RepeatWrapping;
  pictures.anisotropy = 8;
  return pictures;
}
