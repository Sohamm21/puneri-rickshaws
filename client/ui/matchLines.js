// What passengers are called on the screen.
export const KIND_NAMES = {
  kaku: 'Kaku',
  office: 'Late IT employee',
  tourist: 'Tourist'
};

const LINES = {
  pickedUp: [
    'Basa, basa! Hold on to something.',
    'Meter? What meter? Let’s go.',
    'Seat belt? Hold the pipe.'
  ],
  tooHigh: {
    kaku: ['Kaku: “I asked for a ride, not the rickshaw.” Ask for less.'],
    office: ['“My loan costs less than that.” Ask for less.'],
    tourist: ['“The internet said half.” Ask for less.']
  },
  walkedOff: {
    kaku: ['Kaku walks. She walked to school in 1974 too.'],
    office: ['“I’ll work from home.” Passenger gone.'],
    tourist: ['“We’ll take photos and walk.” Passenger gone.']
  },
  tooSlow: {
    kaku: ['Too slow! Kaku found her own legs faster.'],
    office: ['Too slow! “I have a deadline, not a lifetime.”'],
    tourist: ['Too slow! “Is the rickshaw loading?” Passenger gone.']
  },
  undercut: ['Somebody asked for less. There goes your passenger.'],
  crashed: [
    '“Kaka, the brake is the other one!”',
    '“I would like to arrive in one piece.”'
  ],
  rushHour: ['Rush hour! All new fares are 1.5 times higher.']
};
const CANCELLED = {
  potholes: ['Three potholes! “My back and I are getting off.” No pay.'],
  knockdown: ['You ran somebody over! Passenger gone, no pay.'],
  smoke: ['Three clouds! “I will smell like a silencer for a week.” No pay.'],
  fall: ['Down you go! “I’ll walk, thanks.” No pay.'],
  time: ['Time’s up. The passenger on board pays nothing.']
};
const POTHOLES_LEFT = {
  1: ['One more pothole like that and they get off.'],
  2: ['“Was that a road or a well?” Two more and they get off.']
};
const SMOKED = 'Smoke! You can’t see a thing.';
const CLOUDS_LEFT = {
  1: ' One more and your passenger gets off.',
  2: ' Your passenger is coughing.'
};
const SMOKE_HITS = [
  (name) => `${name} drives through your smoke. Beautiful.`,
  (name) => `Got ${name}! That auto needs a wash.`
];
const TEAM_CLOSE = {
  own: { auto: 'One good fare and you win!', bike: 'One more trip and you win!' },
  other: {
    auto: 'The Autos are one fare away from winning!',
    bike: 'The Bikes are one trip away from winning!'
  }
};
const NO_CHANGE = ['Sutte nahit!', 'Keep the change? Obviously.', 'Next!'];
const RESULTS = {
  won: [
    'The whole stand salutes you. For five minutes.',
    'Richest in Pune. Tea is on you.'
  ],
  lost: ['Tell everybody the meter was broken.', 'Blame the potholes. Everybody does.'],
  nothing: ['Not one rupee. A true artist refuses everybody.']
};

const pick = (lines) => lines[Math.floor(Math.random() * lines.length)];

// What a passenger says while the fare is settled: when they ask, when the first one was too high, and while
// they think about it.
const BARGAINING = {
  ask: {
    kaku: [
      'Kiti ghenar? And I know the right fare.',
      'Meter ne chala. Or tell me a sum.'
    ],
    office: ['Fast, I have a meeting! How much?', 'My boss is calling. How much?'],
    tourist: ['Hello bhaiya! How much is it?', 'Is that the famous rickshaw? How much?']
  },
  askAgain: {
    kaku: ['Arey! For that I could buy the rickshaw. Less!'],
    office: ['My loan costs less than that. Less!'],
    tourist: ['The internet said half. Less, please!']
  },
  think: {
    kaku: ['Hmm… let me count my coins.'],
    office: ['Wait, let me check my balance…'],
    tourist: ['One second, converting…']
  }
};

// The words of a passenger of this `kind` at a `moment` of BARGAINING.
export const saySomething = (kind, moment) => pick(BARGAINING[moment][kind]);

// The words for an event of shared/match/match.js.
export function describeEvent({ type, kind, amount, left, reason, name, team, isOwn }) {
  if (type === 'paid') return `₹${amount}. ${pick(NO_CHANGE)}`;
  if (type === 'cancelled') return pick(CANCELLED[reason]);
  if (type === 'smoked') return SMOKED + (CLOUDS_LEFT[left] ?? '');
  if (type === 'smokeHit') return pick(SMOKE_HITS)(name);
  if (type === 'teamClose') return TEAM_CLOSE[isOwn ? 'own' : 'other'][team];
  if (type === 'pothole') return pick(POTHOLES_LEFT[left]);
  return pick(LINES[type][kind] ?? LINES[type]);
}

// A line below the final ranking, for a player who has { money, rank }.
export function describeResult({ money, rank }) {
  if (money === 0) return pick(RESULTS.nothing);
  return pick(rank === 1 ? RESULTS.won : RESULTS.lost);
}
