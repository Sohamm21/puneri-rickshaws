// Lets a wall of fire go up at `place` { x, y, z }, with black smoke rolling in it, and stones and sparks thrown out of it.
// `effects` are those of index.js, and `seconds` is how long its light shines on the street.
export function lightFire(effects, place, { seconds = 1.4 } = {}) {
  const { debris, smoke, sparks, random } = effects;
  // Any way out from the middle of the fire, at most `pace` metres a second.
  const flyOut = (pace) => ({
    x: (random() - 0.5) * 2 * pace,
    y: random() * pace * 1.5,
    z: (random() - 0.5) * 2 * pace
  });
  effects.flare({ ...place, y: place.y + 2 }, 260, seconds);
  for (let i = 0; i < 260; i++)
    smoke.add('flame', place, flyOut(32), {
      size: 0.9 + 1.2 * random(),
      growth: 3.6,
      life: 1.3,
      opacity: 0.1,
      softness: 0.6
    });
  for (let i = 0; i < 320; i++)
    smoke.add('soot', place, flyOut(42), {
      size: 0.8 + random(),
      growth: 4,
      life: 2.6,
      opacity: 0.5,
      softness: 0.6
    });
  const spray = { x: 0, y: 7, z: 0 };
  sparks.burst(place, spray, { count: 700, spread: 17, life: 1.6, brightness: 3 });
  debris.burst('stone', place, spray, { count: 60, spread: 9 });
}
