import { FARES, MATCH, PASSENGER_KINDS } from '../config.js';
import { clamp } from '../math.js';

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

// Rupees on top of the fare. Only for a trip in good time, and more in a better mood.
export function getTip(amount, { mood, isLate }) {
  const { mostShare, leastMood } = FARES.tip;
  if (isLate) return 0;
  const share = clamp((mood - leastMood) / (100 - leastMood), 0, 1);
  return Math.round(amount * mostShare * share);
}
