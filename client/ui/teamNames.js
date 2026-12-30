// What the teams are called, by what they drive.
export const TEAM_NAMES = { auto: 'Autos', bike: 'Bikes' };

// Rupees as they are written in India.
export const formatMoney = (amount) => `₹${amount.toLocaleString('en-IN')}`;

// Trips with the right word.
export const countTrips = (count) => `${count} ${count === 1 ? 'trip' : 'trips'}`;

// What counts for the team of a driver { money, trips } who has this `vehicle`.
export const describeOwnPart = (vehicle, { money, trips }) =>
  vehicle === 'bike' ? countTrips(trips) : formatMoney(money);

// The score of a team as in teamScore.js, such as "₹320 / ₹1,000" or "5 / 8 trips".
export function describeScore(vehicle, { done, target }) {
  return vehicle === 'bike'
    ? `${done} / ${countTrips(target)}`
    : `${formatMoney(done)} / ${formatMoney(target)}`;
}
