import { createRandom } from '../../../shared/random.js';
import { lerp } from '../../../shared/math.js';
import { line } from '../street/paintBoard.js';

const PRIMER = [118, 112, 104];
const RUST = [104, 54, 28];
const MOST_WIDTH = 0.0055;

// Short scratches down to the primer, some of them rusty, at random places within `bounds`. `size` is the length of
// the longest.
export function drawScratches(area, { seed, count, bounds, size }) {
  const random = createRandom(seed);
  const [left, bottom, right, top] = bounds;
  for (let i = 0; i < count; i++) {
    const x = lerp(left, right, random());
    const y = lerp(bottom, top, random());
    const length = size * (0.25 + 0.75 * random());
    const slope = (random() - 0.5) * 0.5;
    area.paint(
      line(
        [
          [x, y],
          [x + length, y + length * slope]
        ],
        MOST_WIDTH * (0.35 + 0.65 * random())
      ),
      {
        colour: random() < 0.4 ? RUST : PRIMER,
        roughness: 0.85,
        opacity: 0.35 + 0.4 * random(),
        rise: -0.0006
      }
    );
  }
}

// Rust that rain has washed down from a hinge or a bolt at [x, y], `length` metres long.
export function drawRustStreak(area, [x, y], length) {
  area.paint(
    line(
      [
        [x, y],
        [x + 0.004, y - length]
      ],
      0.022
    ),
    {
      colour: RUST,
      roughness: 0.9,
      opacity: (atX, atY, away) =>
        0.5 * Math.min(1, -away / 0.01) * Math.max(0, 1 - (y - atY) / length)
    }
  );
}
