import { AWARDS } from '../config.js';

// Gives every driver of a match one award for what they did more than usual, as [{ id, award, count }]. `drivers` are
// { id, trips, refused, potholes, counts } of match.js, and `award` is a name of AWARDS. Nobody gets two, and no award is
// given twice except for the last two, which are for those who did nothing special.
export function giveAwards(drivers) {
  const claims = drivers.flatMap(({ id, refused, potholes, counts }) => {
    const all = { ...counts, refused, potholes };
    return Object.entries(AWARDS)
      .filter(([award, least]) => all[award] >= least)
      .map(([award, least]) => ({
        id,
        award,
        count: all[award],
        share: all[award] / least
      }));
  });
  claims.sort((one, other) => other.share - one.share);
  const given = new Map();
  const taken = new Set();
  for (const { id, award, count } of claims) {
    if (given.has(id) || taken.has(award)) continue;
    given.set(id, { id, award, count });
    taken.add(award);
  }
  return drivers.map(
    ({ id, trips }) =>
      given.get(id) ?? { id, award: trips === 0 ? 'noTrips' : 'nothing', count: trips }
  );
}
