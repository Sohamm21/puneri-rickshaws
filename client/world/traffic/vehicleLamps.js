// Remembers on a model where its lamps are, so indicatorLights.js and drivingLights.js light up
// exactly those. Lamps are points [x, y, z] on the outside of the model, which faces -z.
export function setLamps(model, { indicators, front, rear }) {
  model.userData.indicators = indicators;
  model.userData.lights = { front, rear };
}

// The middle of each shape in the parts called `name`.
function findMiddles(parts, name) {
  return parts
    .flatMap((part) => part[name] ?? [])
    .map((geometry) => {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      return [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2];
    });
}

// The first lamp on the left and on the right, or the one in the middle of a two-wheeler. Cars have
// more shapes that shine, such as fog lamps, but one glow on each side is enough.
function pickMainLamps(lamps) {
  const findOn = (side) => lamps.find(([x]) => x * side > 0.01);
  const pair = [findOn(-1), findOn(1)].filter(Boolean);
  return pair.length > 0 ? pair : lamps.slice(0, 1);
}

// All lamps of a model, from the shapes it is made of.
export function findLamps(parts) {
  return {
    indicators: findMiddles(parts, 'indicator'),
    // The ones at the back are for reversing.
    front: pickMainLamps(findMiddles(parts, 'lamp').filter(([, , z]) => z < 0)),
    rear: pickMainLamps(findMiddles(parts, 'tailLamp'))
  };
}
