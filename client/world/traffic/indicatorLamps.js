// Remembers on a model where its indicator lamps are, so indicatorLights.js lights up exactly
// those. `lamps` are points [x, y, z] on the outside of the model.
export function setIndicators(model, lamps) {
  model.userData.indicators = lamps;
}

// The middle of each lamp, from the shapes it is made of.
export function findLamps(parts) {
  return parts
    .flatMap(({ indicator = [] }) => indicator)
    .map((geometry) => {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      return [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2];
    });
}
