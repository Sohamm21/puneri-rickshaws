import { BARGAIN, FARES } from '../../shared/config.js';
import { getKilometres } from '../../shared/match/fares.js';
import kakuFace from './faces/kaku.svg';
import officeFace from './faces/office.svg';
import touristFace from './faces/tourist.svg';
import { sayAsDriver, sayAsPassenger } from './fareTalk.js';
import { KIND_NAMES, SPEAKER_NAMES } from './matchLines.js';

const FACES = { kaku: kakuFace, office: officeFace, tourist: touristFace };
// How each of FARES.quotes sounds, from the right fare to twice as much.
const GREED = ['Fair', 'Bit extra', 'Greedy', 'Loot!'];

// The moves of shared/match/bargain.js, in the order of the buttons.
const MOVES = [
  { answer: 'lower', label: 'Go lower' },
  { answer: 'drop', label: 'Much lower' },
  { answer: 'giveUp', label: 'Let it go' }
];

const find = (id) => document.getElementById(id);
const KEYS = FARES.quotes.flatMap((_, i) => [
  [`Digit${i + 1}`, i],
  [`Numpad${i + 1}`, i]
]);
const OPTION_BY_KEY = Object.fromEntries(KEYS);

// What each button offers, as { answer, amount, label, isRefused, isOpen }: a quote, or a move while drivers bargain,
// where giving up has no amount.
function listChoices({ quotes, most, hasQuoted, bargain }) {
  if (!bargain) {
    return quotes.map((amount, i) => {
      const isRefused = i > most;
      const isOpen = !hasQuoted && !isRefused;
      return { answer: i, amount: `₹${amount}`, label: GREED[i], isRefused, isOpen };
    });
  }
  return MOVES.map(({ answer, label }) => ({
    answer,
    amount: answer === 'giveUp' ? null : `₹${bargain.bids[answer]}`,
    label,
    isRefused: false,
    isOpen: bargain.isOwnTurn
  }));
}

// The buttons to ask a passenger for a fare, which also work with the keys 1 to 4. `onQuote` gets the
// number of the quote, or the name of a move while drivers bargain. `getName` turns the number of a spot into the name of a place, or null.
export function createQuotePanel({ onQuote, getName }) {
  const panel = find('quote');
  const timeBar = find('quote-time');
  let offer = null;
  // Starts the bar again only for a new question.
  let shownRound = null;
  // What the passenger said last, so that they say it only once, and the fare that was asked for.
  let saidAt = null;
  let chosen = null;
  // The lowest price while drivers bargain, as last shown.
  let lastPrice = null;

  function choose(option) {
    const choice = offer && listChoices(offer)[option];
    if (!choice?.isOpen) return;
    onQuote(choice.answer);
    chosen = choice.answer;
    // The answer may take a moment, and nobody should ask twice.
    const bargain = offer.bargain && { ...offer.bargain, isOwnTurn: false };
    show({ ...offer, bargain, hasQuoted: true });
  }

  const buttons = FARES.quotes.map((share, option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quote-button';
    // The keys do the same, and a focused button would react to the brake.
    button.tabIndex = -1;
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      choose(option);
    });
    // For screen readers, which click without a pointer.
    button.addEventListener('click', () => choose(option));
    return button;
  });
  find('quote-buttons').append(...buttons);

  window.addEventListener('keydown', (event) => {
    const option = OPTION_BY_KEY[event.code];
    if (option === undefined || event.repeat || panel.hidden) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    choose(option);
  });

  // Lets the passenger answer whatever has just been said, once.
  function speak() {
    const { passenger, round, hasQuoted, bargain } = offer;
    // The player has made a move, and what comes of it is not known yet.
    if (bargain && !bargain.isOwnTurn && !bargain.isLeading && chosen !== null) return;
    const now = bargain
      ? `${passenger} ${bargain.amount} ${bargain.isOwnTurn}`
      : `${passenger} ${round} ${hasQuoted}`;
    if (now === saidAt) return;
    saidAt = now;
    // With their name, because they often talk about another driver.
    find('quote-speaker').textContent = `${SPEAKER_NAMES[offer.kind]}:`;
    find('quote-words').textContent = `“${sayAsPassenger(offer, chosen)}”`;
  }

  // Shows the lowest price while drivers bargain, and what its driver says with it.
  function showPrice({ bargain }) {
    find('quote-price').hidden = !bargain;
    if (!bargain) {
      lastPrice = null;
      return;
    }
    const { amount, leader, isLeading } = bargain;
    if (amount === lastPrice) return;
    find('quote-price').classList.toggle('is-own', isLeading);
    find('quote-sum').textContent = `₹${amount}`;
    find('quote-driver').textContent = isLeading ? 'You' : leader;
    find('quote-driver-words').textContent = `“${sayAsDriver(amount, lastPrice)}”`;
    lastPrice = amount;
  }

  function showChoices(newOffer) {
    const choices = listChoices(newOffer);
    buttons.forEach((button, option) => {
      const choice = choices[option];
      button.hidden = !choice;
      if (!choice) return;
      const key = document.createElement('kbd');
      key.textContent = option + 1;
      const amount = document.createElement('strong');
      // Letting it go has no price, so its words stand there.
      amount.textContent = choice.amount ?? choice.label;
      button.replaceChildren(key, amount, choice.amount ? choice.label : '');
      button.classList.toggle('is-way-out', !choice.amount);
      button.classList.toggle('is-refused', choice.isRefused);
      button.classList.toggle('is-chosen', !choice.isOpen && choice.answer === chosen);
      button.disabled = !choice.isOpen;
    });
  }

  // Shows the offer of a view of shared/match/match.js, or hides the panel for null.
  function show(newOffer) {
    offer = newOffer;
    panel.hidden = offer === null;
    if (!offer) {
      shownRound = saidAt = chosen = lastPrice = null;
      return;
    }
    const { passenger, kind, to, metres, round, hasQuoted, bargain } = offer;
    const place = getName(to);
    find('quote-face').src = FACES[kind];
    find('quote-text').textContent = `${KIND_NAMES[kind]}${place ? ` to ${place}` : ''}`;
    find('quote-way').textContent = `${getKilometres(metres).toFixed(1)} km`;
    if (bargain ? bargain.isOwnTurn : !hasQuoted) chosen = null;
    speak();
    showPrice(offer);
    showChoices(offer);
    const thisRound = `${passenger} ${round}`;
    if (thisRound === shownRound) return;
    shownRound = thisRound;
    timeBar.style.animation = 'none';
    // Reading a size makes the browser notice, so that the bar starts anew.
    void timeBar.offsetWidth;
    timeBar.style.animation = `quote-time ${bargain ? BARGAIN.turnTime : FARES.quoteTime}s linear forwards`;
  }

  return { show };
}
