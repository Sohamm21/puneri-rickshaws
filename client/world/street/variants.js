// The one of `looks` that belongs to `variant`, a number from 0 to 1.
export function pickVariant(looks, variant) {
  return looks[Math.floor(variant * looks.length)];
}

// Shares placements out between looks by each one's `variant`, a number from 0 to 1.
export function createVariants(looks, placements, create) {
  return looks.map((look) =>
    create(
      look,
      placements.filter(({ variant }) => pickVariant(looks, variant) === look)
    )
  );
}
