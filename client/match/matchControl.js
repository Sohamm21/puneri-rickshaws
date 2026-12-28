import { findKerbSpots } from '../../shared/match/kerbSpots.js';
import { playMoneySound } from '../audio/moneySound.js';
import { createMatchHud } from '../ui/matchHud.js';
import { createQuotePanel } from '../ui/quotePanel.js';
import { createLocalMatch } from './localMatch.js';
import { createWayFinder } from './wayFinder.js';

// Seconds between two changes of the clock and the distance on the screen.
const HUD_PAUSE = 0.1;
const getNow = () => performance.now() / 1000;

// Joins a match with what the player sees of it, whether the room server runs it or, for somebody
// alone, this page. `onView` gets every new view, or null when there is no match any more, `onQuote`
// the quote that a player in a room asks for, and `onAloneOver` is called at the end of a match alone.
export function createMatchControl({ onView, onQuote, onAloneOver }) {
  const hud = createMatchHud();
  const quotePanel = createQuotePanel({
    onQuote: (option) => (local ? local.quote(option) : onQuote(option)),
    getName: (spot) => wayFinder?.getName(spot) ?? null
  });
  let wayFinder = null;
  let spots = [];
  // The match that this page runs itself, or null in a room.
  let local = null;
  // What is known of the match, and when its clock was right.
  let view = null;
  let heardAt = 0;
  let myId = null;
  let hudAt = 0;

  // Call once the street is built.
  function prepare(map) {
    spots = findKerbSpots(map);
    wayFinder = createWayFinder(map.road, spots);
  }

  // Takes what is new in the view of a match. In a room only a part of it may come.
  function receive(news) {
    view = { ...view, ...news };
    heardAt = getNow();
    // The first message after a reload could be one of the later ones.
    if (!view.players) return;
    hud.show(view, myId);
    quotePanel.show(view.offer ?? null);
    onView(view);
  }

  function tell(event) {
    hud.tell(event);
    if (event.type === 'paid') playMoneySound();
  }

  // Starts a match for somebody who drives alone.
  function startAlone(map, name) {
    stop();
    myId = 'me';
    local = createLocalMatch(map, name, {
      onNews(news) {
        receive(news);
        if (news.isOver) onAloneOver(news);
      },
      onEvent: tell
    });
  }

  // Says who the player is in a room.
  function enterRoom(id) {
    myId = id;
  }

  // Forgets the match.
  function stop() {
    local = null;
    view = null;
    quotePanel.show(null);
    onView(null);
  }

  // Where to go now, and what is there.
  function findWay(state) {
    const { trip, offer, passengers } = view;
    if (trip) {
      const name = wayFinder.getName(trip.to);
      return [wayFinder.findDrop(state, trip.to), name ? `To ${name}` : 'Drop-off'];
    }
    // The question about the fare says it all.
    if (offer) return [null, ''];
    return [wayFinder.findNearest(state, passengers), 'Passenger'];
  }

  // What the mini map shows of the match: the places { x, z } of everybody who waits, and where the
  // passenger on board gets off, or null.
  function getPlaces() {
    const passengers = view?.passengers ?? [];
    return {
      passengers: passengers.flatMap(({ spot }) => spots[spot] ?? []),
      drop: spots[view?.trip?.to] ?? null
    };
  }

  // Call every frame with the driving state and the time in seconds.
  function move(state, now) {
    local?.move(state, now);
    if (!view?.players || !wayFinder || now - hudAt < HUD_PAUSE) return;
    hudAt = now;
    hud.update(view.timeLeft - (getNow() - heardAt), ...findWay(state));
  }

  return {
    prepare,
    startAlone,
    enterRoom,
    receive,
    tell,
    move,
    getPlaces,
    stop,
    setVisible(isVisible) {
      hud.setVisible(isVisible);
      if (!isVisible) quotePanel.show(null);
      else if (view?.offer) quotePanel.show(view.offer);
    },
    getPlayers: () => view?.players ?? [],
    // What happens to somebody who drives alone. In a room the server knows it by itself.
    crash: (hardness) => local?.crash(hardness),
    knockDown: () => local?.knockDown(),
    fall: () => local?.fall(),
    // Returns false in a room, where the server has to hear of it.
    hitPothole(index) {
      local?.hitPothole(index);
      return local !== null;
    }
  };
}
