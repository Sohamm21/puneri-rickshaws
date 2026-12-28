import { FARES } from '../../shared/config.js';
import { getKilometres } from '../../shared/match/fares.js';
import kakuFace from './faces/kaku.svg';
import officeFace from './faces/office.svg';
import touristFace from './faces/tourist.svg';
import { KIND_NAMES, saySomething } from './matchLines.js';

const FACES = { kaku: kakuFace, office: officeFace, tourist: touristFace };
// How each of FARES.quotes sounds, from the right fare to twice as much.
const GREED = ['Fair', 'Bit extra', 'Greedy', 'Loot!'];

const find = (id) => document.getElementById(id);
const KEYS = FARES.quotes.flatMap((_, i) => [
  [`Digit${i + 1}`, i],
  [`Numpad${i + 1}`, i]
]);
const OPTION_BY_KEY = Object.fromEntries(KEYS);

// The buttons to ask a passenger for a fare, which also work with the keys 1 to 4. `onQuote` gets the
// number of the quote. `getName` turns the number of a spot into the name of a place, or null.
export function createQuotePanel({ onQuote, getName }) {
  const panel = find('quote');
  const timeBar = find('quote-time');
  let offer = null;
  // Starts the bar again only for a new question.
  let shownRound = null;
  // What the passenger said last, so that they say it only once, and the fare that was asked for.
  let saidAt = null;
  let chosen = null;

  function choose(option) {
    if (!offer || offer.hasQuoted || option > offer.most) return;
    onQuote(option);
    chosen = option;
    // The answer may take a moment, and nobody should ask twice.
    show({ ...offer, hasQuoted: true });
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

  // Lets the passenger say something when they ask, ask again or think.
  function speak({ passenger, kind, round, hasQuoted, most }) {
    const isAgain = most < FARES.quotes.length - 1;
    const now = `${passenger} ${round} ${hasQuoted}`;
    if (now === saidAt) return;
    saidAt = now;
    const moment = hasQuoted ? 'think' : isAgain ? 'askAgain' : 'ask';
    find('quote-words').textContent = saySomething(kind, moment);
  }

  // Shows the offer of a view of shared/match/match.js, or hides the panel for null.
  function show(newOffer) {
    offer = newOffer;
    panel.hidden = offer === null;
    if (!offer) {
      shownRound = saidAt = chosen = null;
      return;
    }
    const { passenger, kind, to, metres, quotes, most, round, hasQuoted } = offer;
    const place = getName(to);
    find('quote-face').src = FACES[kind];
    find('quote-text').textContent = `${KIND_NAMES[kind]}${place ? ` to ${place}` : ''}`;
    find('quote-way').textContent = `${getKilometres(metres).toFixed(1)} km`;
    speak(offer);
    if (!hasQuoted) chosen = null;
    buttons.forEach((button, option) => {
      const key = document.createElement('kbd');
      key.textContent = option + 1;
      const amount = document.createElement('strong');
      amount.textContent = `₹${quotes[option]}`;
      button.replaceChildren(key, amount, GREED[option]);
      button.classList.toggle('is-refused', option > most);
      button.classList.toggle('is-chosen', hasQuoted && option === chosen);
      button.disabled = hasQuoted || option > most;
    });
    const thisRound = `${passenger} ${round}`;
    if (thisRound === shownRound) return;
    shownRound = thisRound;
    timeBar.style.animation = 'none';
    // Reading a size makes the browser notice, so that the bar starts anew.
    void timeBar.offsetWidth;
    timeBar.style.animation = `quote-time ${FARES.quoteTime}s linear forwards`;
  }

  return { show };
}
