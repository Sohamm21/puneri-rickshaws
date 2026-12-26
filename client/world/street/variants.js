// Shares placements out between looks by each one's `variant`, a number from 0 to 1.
export function createVariants(looks, placements, create) {
  return looks.map((look, i) =>
    create(
      look,
      placements.filter(({ variant }) => Math.floor(variant * looks.length) === i)
    )
  );
}
