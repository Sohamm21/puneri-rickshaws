// What everybody else in the room reads about a driver. `name` is that driver, and `by` the rival who is to blame.
const LINES = {
  ranOver: [
    ({ name }) => `${name} ran somebody over. “Arre, they came in between!”`,
    ({ name }) => `${name} ran somebody over. The footpath is not safe either.`
  ],
  knockdown: [
    ({ name }) => `${name} ran somebody over. The passenger got off without a word.`,
    ({ name }) => `${name} ran somebody over and lost the passenger too.`
  ],
  potholes: [
    ({ name }) => `${name} did not miss a single pothole. The passenger got off.`,
    ({ name }) => `${name}’s passenger has gone to see a back doctor.`
  ],
  crash: [
    ({ name }) => `${name} crashed once too often. The passenger is walking.`,
    ({ name }) => `${name}’s passenger would like to live. Got off.`
  ],
  late: [
    ({ name }) => `${name} was so slow that the passenger walked.`,
    ({ name }) => `${name}’s passenger got old on the way, and left.`
  ],
  smoke: [({ name }) => `${name}’s passenger has had enough smoke for one life.`],
  gutka: [({ name }) => `${name}’s passenger got off to wash a shirt.`],
  fall: [
    ({ name }) => `${name} fell off the bike. So did the fare.`,
    ({ name }) => `${name} is lying on the road. The passenger has left.`
  ],
  horn: [
    ({ name }) => `${name} honked their own passenger away.`,
    ({ name }) => `${name} loves the horn. The passenger did not.`
  ],
  rivalHorn: [
    ({ name, by }) => `${by} honked ${name}’s passenger right out of the seat.`,
    ({ name, by }) => `${name}’s passenger ran away from ${by}’s horn.`
  ]
};

// The words for an event 'news' of shared/match/match.js, or null for news that this page does not know yet.
export function describeNews({ news, name, by }, random = Math.random) {
  const lines = LINES[news];
  return lines ? lines[Math.floor(random() * lines.length)]({ name, by }) : null;
}
