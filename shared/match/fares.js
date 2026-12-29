import { BARGAIN, FARES, MATCH, PASSENGER_KINDS } from '../config.js';
import { lerp } from '../math.js';

// How many kilometres of the game some metres of road are.
export function getKilometres(metres) {
  return metres / FARES.metresPerKilometre;
}

// How much more than usual a trip is worth with this many seconds left.
export function getDemand(timeLeft) {
  return timeLeft <= MATCH.rushLength ? MATCH.rushDemand : 1;
}

// The right fare for a trip, in rupees.
export function getFare(metres, demand = 1) {
  return (FARES.base + getKilometres(metres) * FARES.perKilometre) * demand;
}

// What the driver can ask for, in whole rupees, from the lowest to the highest.
export function getQuotes(metres, demand) {
  return FARES.quotes.map((share) => Math.round(getFare(metres, demand) * share));
}

// Whether somebody pays the quote numbered `option`. `stinginess` is from 0 to 1 and stays the same,
// so that whoever refuses a price also refuses a higher one.
export function acceptsQuote(kind, stinginess, option) {
  return stinginess < PASSENGER_KINDS[kind].accepts[option];
}

// The same for any price, as a `share` of the right fare. At the lowest price of all everybody agrees.
export function acceptsShare(kind, stinginess, share) {
  const shares = [BARGAIN.floor, ...FARES.quotes];
  const chances = [1, ...PASSENGER_KINDS[kind].accepts];
  const above = shares.findIndex((one) => share <= one);
  if (above === 0) return true;
  if (above < 0) return stinginess < chances.at(-1);
  const [from, to] = [shares[above - 1], shares[above]];
  const part = (share - from) / (to - from);
  return stinginess < lerp(chances[above - 1], chances[above], part);
}
