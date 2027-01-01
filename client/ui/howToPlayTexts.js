import {
  BARGAIN,
  FARES,
  GOAL,
  GUTKA,
  HONKING,
  MATCH,
  PASSENGERS,
  SERIES,
  TEAMS,
  UPPER_BEAM
} from '../../shared/config.js';
import { MODES } from '../../shared/modes.js';
import { CHAMPION } from './seriesLines.js';
import { countTrips, formatMoney } from './teamNames.js';

// The words of "How to play", with all numbers from the config. Nothing here is drawn. A name in square brackets, such
// as [passenger], stands for the sign that the mini map has for it.

const MINUTES = MATCH.length / 60;

// How a match goes, in the order in which it happens. The same in both modes.
const STEPS = [
  {
    title: 'Stop beside a passenger',
    text: 'The small map shows who is waiting: [passenger]. A blinking one is about to give up.'
  },
  {
    title: `Choose a price within ${FARES.quoteTime} seconds`,
    text: `If they find it too high, ask for less. After ${FARES.mostRefusals} refusals they leave.`
  },
  {
    title: 'Drive to the drop-off and stop',
    text: 'Follow the line on the small map to [drop] and you are paid.'
  },
  {
    title: `Last ${MATCH.rushLength} seconds`,
    text: `New fares are ${MATCH.rushDemand} times higher. Whoever is still on board at the end pays nothing.`
  }
];

// What makes a passenger leave. `troubles` lists what costs mood.
const describeMood = (troubles) => ({
  title: 'Keep passengers happy',
  text: `Above ${PASSENGERS.tip.above}% they tip ${formatMoney(PASSENGERS.tip.amount)}. ${troubles} cost mood. At zero, or if you run somebody over, they leave without paying.`
});

// What the horn and the upper beam do to others, and what several matches are for. The same in both modes.
const HORN_AND_BEAM = {
  title: 'Horn and upper beam',
  text: `Honks annoy a rival’s passenger, but more than ${HONKING.free} in ${HONKING.window} seconds annoy yours. The beam blinds rivals for ${UPPER_BEAM.front.time} seconds. ${UPPER_BEAM.bulb.flashes} flashes within ${UPPER_BEAM.bulb.window} seconds blow the bulb.`
};
const TITLE = {
  title: CHAMPION,
  text: `The first to win ${SERIES.wins} matches in a room gets this title and the number plate ${SERIES.plate}.`
};

// The rules of each of the MODES: what wins, the steps of a match, and what else to know.
export const RULES = {
  autos: {
    name: 'Most money',
    goal: `Everybody drives an auto. Most money after ${MINUTES} minutes wins.`,
    steps: STEPS,
    notes: [
      describeMood('Potholes, crashes and being late'),
      HORN_AND_BEAM,
      {
        title: 'Two autos, one passenger',
        text: `Take turns to go lower, or give up. Say nothing for ${BARGAIN.turnTime} seconds and you are out.`
      },
      {
        title: 'Practice alone',
        text: `You get a target to reach in ${Math.min(...GOAL.minutes)} to ${Math.max(...GOAL.minutes)} minutes.`
      },
      TITLE
    ]
  },
  mafia: {
    name: MODES.find(({ id }) => id === 'mafia').name,
    goal: `Two random teams. Autos need ${formatMoney(TEAMS.perMember.auto)} for each driver, bikes ${countTrips(TEAMS.perMember.bike)}. First team there wins, or the closest after ${MINUTES} minutes.`,
    steps: STEPS,
    notes: [
      {
        title: 'In an auto',
        text: `Ram bikes to knock them down. Spit gutka to your right: you have ${GUTKA.spits}, and get more at a paan stall, [stall].`
      },
      {
        title: 'On a bike',
        text: 'You are faster. Bang to leave black smoke, which slows autos down. Wipe off gutka to see again.'
      },
      describeMood('Potholes, crashes, delays, smoke and gutka'),
      HORN_AND_BEAM,
      TITLE
    ]
  }
};

// The keys on a computer in groups, each control as { keys, action }.
export const KEY_GROUPS = [
  {
    title: 'Driving',
    controls: [
      { keys: ['W', 'A', 'S', 'D'], action: 'Drive, or arrow keys' },
      { keys: ['Space'], action: 'Slide round a corner' },
      { keys: ['E'], action: 'Horn, moves traffic' }
    ]
  },
  {
    title: 'Passengers and rivals',
    controls: [
      { keys: ['1–4'], action: 'Choose a price' },
      { keys: ['Q'], action: 'Auto: spit. Bike: bang' },
      { keys: ['F'], action: 'Upper beam, blinds rivals' },
      { keys: ['R'], action: 'Bike: wipe off gutka' }
    ]
  },
  {
    title: 'View and map',
    controls: [
      { keys: ['V'], action: 'Change the view' },
      { keys: ['M'], action: 'Big map' }
    ]
  },
  {
    title: 'Sound and settings',
    controls: [
      { keys: ['C'], action: 'Sounds for everybody' },
      { keys: ['N'], action: 'Mute' },
      { keys: ['Esc'], action: 'Settings' }
    ]
  }
];

// The buttons on a touch screen, as { icons, action }. The icons are those of howToPlayPictures.js.
export const TOUCHES = [
  { icons: ['forward', 'back'], action: 'Drive, brake and reverse' },
  { icons: ['left', 'right'], action: 'Steer. Brake as well to slide' },
  { icons: ['horn'], action: 'Horn, moves traffic' },
  { icons: ['spit', 'bang'], action: 'Auto: spit. Bike: bang' },
  { icons: ['beam'], action: 'Upper beam, blinds rivals' },
  { icons: ['chat'], action: 'Sounds for everybody' },
  { icons: ['view'], action: 'Change the view' },
  { icons: ['map'], action: 'Tap the small map: big map' }
];
