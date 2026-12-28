// What the loading screen says while the player waits. A new one each time.
const LINES = [
  'The driver is finishing his chai. Do not rush him.',
  'Filling potholes… no, sorry, making new ones.',
  'Asking three people for directions. Getting four answers.',
  'Between one and four, please wait quietly.',
  'Meter is being repaired. Since 2009.',
  'Convincing the rickshaw to go where you want.',
  'Everybody is honking, so it will open soon.',
  'We will leave when we leave.'
];

// Picks a line. `random` returns a number from 0 to 1.
export function pickLoadingLine(random = Math.random) {
  return LINES[Math.floor(random() * LINES.length)];
}
