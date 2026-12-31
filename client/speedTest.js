// How many times the calculation goes round. It takes a laptop about a millisecond.
const ROUNDS = 6000;
const SIZE = 4;

// Multiplies matrices over and over, which is what a phone does most while it draws the street.
function calculate() {
  const turn = Array.from({ length: SIZE * SIZE }, (_, i) => Math.cos(i) / SIZE);
  let current = turn.map((value) => value + 1);
  for (let round = 0; round < ROUNDS; round++) {
    const next = new Array(SIZE * SIZE);
    for (let row = 0; row < SIZE; row++) {
      for (let column = 0; column < SIZE; column++) {
        let sum = 0.1;
        for (let i = 0; i < SIZE; i++)
          sum += turn[row * SIZE + i] * current[i * SIZE + column];
        next[row * SIZE + column] = sum;
      }
    }
    current = next;
  }
  return current[0];
}

// How many milliseconds this device needs for a short calculation. The best of `tries` counts, because the browser
// has to warm up first, and something else may be going on.
export function measureSpeed(tries, getNow = () => performance.now()) {
  let best = Infinity;
  for (let i = 0; i < tries; i++) {
    const startedAt = getNow();
    calculate();
    best = Math.min(best, getNow() - startedAt);
  }
  return best;
}
