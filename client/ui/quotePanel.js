import { FARES } from '../../shared/config.js';
import { getKilometres } from '../../shared/match/fares.js';
import { KIND_NAMES } from './matchLines.js';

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

  function choose(option) {
    if (!offer || offer.hasQuoted || option > offer.most) return;
    onQuote(option);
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

  // Shows the offer of a view of shared/match/match.js, or hides the panel for null.
  function show(newOffer) {
    offer = newOffer;
    panel.hidden = offer === null;
    if (!offer) {
      shownRound = null;
      return;
    }
    const { passenger, kind, to, metres, quotes, most, round, hasQuoted } = offer;
    const place = getName(to);
    const way = `${getKilometres(metres).toFixed(1)} km`;
    find('quote-text').textContent = hasQuoted
      ? 'Thinking about it…'
      : `${KIND_NAMES[kind]}${place ? ` to ${place}` : ''}, ${way}. Your fare?`;
    buttons.forEach((button, option) => {
      const key = document.createElement('kbd');
      key.textContent = option + 1;
      button.replaceChildren(key, `₹${quotes[option]}`);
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
