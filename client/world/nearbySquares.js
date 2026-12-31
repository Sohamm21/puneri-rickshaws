// The map is divided into squares this big, in metres.
const SQUARE = 60;
// How many squares around that of the player are on, so everything up to 60 m away is there.
const AROUND_PLAYER = 1;
// Metres around something loose, such as a scooter that slides, in which it can touch something.
const AROUND_LOOSE = 5;

const toSquare = (value) => Math.floor(value / SQUARE);

// The keys of all squares from one [x, z] to another, both counted in squares.
function listSquares([fromColumn, fromRow], [toColumn, toRow]) {
  const keys = [];
  for (let column = fromColumn; column <= toColumn; column++) {
    for (let row = fromRow; row <= toRow; row++) keys.push(`${column},${row}`);
  }
  return keys;
}

// The squares in which solid things are needed, for the player and everything loose at { x, z }.
function findNeeded(player, loose) {
  const [column, row] = [toSquare(player.x), toSquare(player.z)];
  const aroundPlayer = listSquares(
    [column - AROUND_PLAYER, row - AROUND_PLAYER],
    [column + AROUND_PLAYER, row + AROUND_PLAYER]
  );
  const aroundLoose = loose.flatMap(({ x, z }) =>
    listSquares(
      [toSquare(x - AROUND_LOOSE), toSquare(z - AROUND_LOOSE)],
      [toSquare(x + AROUND_LOOSE), toSquare(z + AROUND_LOOSE)]
    )
  );
  return new Set([...aroundPlayer, ...aroundLoose]);
}

// Switches solid things off while nothing can touch them, because each one costs the physics engine time in every
// step, even asleep. All are on until `keepNear` is called for the first time.
export function createNearbySquares() {
  const squares = new Map();
  let latest = '';

  // Adds something that stands at { x, z }. `setEnabled` is called with true or false when that changes.
  function add({ x, z }, setEnabled) {
    const key = `${toSquare(x)},${toSquare(z)}`;
    if (!squares.has(key)) squares.set(key, { isOn: true, switches: [] });
    squares.get(key).switches.push(setEnabled);
  }

  // Call before each physics step with the place { x, z } of the player and of everything else that moves or
  // may start to.
  function keepNear(player, loose = []) {
    const needed = findNeeded(player, loose);
    const now = [...needed].join(' ');
    if (now === latest) return;
    latest = now;
    for (const [key, square] of squares) {
      const isOn = needed.has(key);
      if (isOn === square.isOn) continue;
      square.isOn = isOn;
      for (const setEnabled of square.switches) setEnabled(isOn);
    }
  }

  return { add, keepNear };
}
