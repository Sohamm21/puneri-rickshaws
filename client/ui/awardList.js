import { create } from './boardParts.js';

const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;

// The awards of shared/match/awards.js, each with its title and what it is for.
const AWARD_TEXTS = {
  ranOver: ['Footpath Inspector', (n) => `${count(n, 'person', 'people')} run over`],
  potholes: ['Pothole Tester', (n) => `${n} potholes checked in person`],
  crashes: ['Dent Collector', (n) => `${n} crashes, and it was never their fault`],
  honks: ['Horn OK Please', (n) => `${n} honks. Traffic did not move`],
  lost: ['Lift Nahi, Walk Better', (n) => `${n} passengers got off without paying`],
  refused: ['Tikde Nahi Jaanar', (n) => `${n} passengers let go`],
  tips: ['Are You Really from Pune?', (n) => `${n} tips for smooth driving`],
  spitHits: ['Gutka Artist', (n) => `${n} bikers painted`],
  smokeHits: ['Mosquito Fogging Service', (n) => `${n} autos smoked`],
  falls: ['Road Surface Expert', (n) => `Looked at it from close by ${n} times`],
  noTrips: ['Came for the Chai', () => 'Not one trip'],
  nothing: ['Suspiciously Decent', () => 'Nothing to report. The RTO is worried']
};

// The words of each award by the id of its player, as a Map of { title, reason }.
export function describeAwards(awards) {
  const known = awards.filter(({ award }) => AWARD_TEXTS[award]);
  return new Map(
    known.map(({ id, award, count: number }) => {
      const [title, explain] = AWARD_TEXTS[award];
      return [id, { title, reason: explain(number) }];
    })
  );
}

// An award as its title and what it is for. The styles of each screen say how the two stand.
export function createAward({ title, reason }) {
  return create(
    'span',
    'award',
    create('strong', 'award-title', title),
    ' ',
    create('span', 'award-reason', reason)
  );
}
