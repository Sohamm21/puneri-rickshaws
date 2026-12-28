// Puts players in order, the most money first and then the most trips. Each gets a `rank`, and those
// with the same money and trips share theirs. `players` are { money, trips } with anything else.
export function rankPlayers(players) {
  const sorted = [...players].sort(
    (one, other) => other.money - one.money || other.trips - one.trips
  );
  const isEqual = (one, other) => one.money === other.money && one.trips === other.trips;
  return sorted.map((player) => ({
    ...player,
    rank: sorted.findIndex((other) => isEqual(other, player)) + 1
  }));
}
