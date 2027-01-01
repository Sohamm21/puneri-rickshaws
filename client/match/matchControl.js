import { GUTKA, MATCH } from '../../shared/config.js';
import { findKerbSpots } from '../../shared/match/kerbSpots.js';
import { playMoneySound } from '../audio/moneySound.js';
import { playTick } from '../audio/tickSound.js';
import { createMatchHud } from '../ui/matchHud.js';
import { createQuotePanel } from '../ui/quotePanel.js';
import { createCountdown } from './countdown.js';
import { createLocalMatch } from './localMatch.js';
import { createWayFinder } from './wayFinder.js';
import { isSignShown } from './signBlink.js';

// Seconds between two changes of the clock, and between two looks for the way.
const HUD_PAUSE = 0.1;
const WAY_PAUSE = 0.25;
const getNow = () => performance.now() / 1000;

// Joins a match with what the player sees of it, whether the room server runs it or, for somebody
// alone, this page. `onView` gets every new view, or null when there is no match any more, `onQuote`
// the quote that a player in a room asks for, `onAloneOver` is called at the end of a match
// alone, `onSmoked` when the player's auto drives into the smoke of a bike, `onSpatOn` when gutka lands on their bike,
// `onBlinded` when the upper beam of a rival dazzles them, with its side of shared/upperBeam.js, and `onEvent` gets every event of the match.
export function createMatchControl({
  onView,
  onQuote,
  onAloneOver,
  onSmoked,
  onSpatOn,
  onBlinded,
  onEvent = () => {}
}) {
  const hud = createMatchHud();
  const countdown = createCountdown();
  const quotePanel = createQuotePanel({
    onQuote: (option) => (local ? local.quote(option) : onQuote(option)),
    getName: (spot) => wayFinder?.getName(spot) ?? null
  });
  let wayFinder = null;
  let spots = [];
  let paanStalls = [];
  // The match that this page runs itself, or null in a room.
  let local = null;
  // What is known of the match, and when its clock was right.
  let view = null;
  let heardAt = 0;
  let myId = null;
  let awayIds = new Set();
  let hudAt = 0;
  // The way to the drop-off, from wayFinder.js, or null while nobody is on board.
  let way = null;
  let wayAt = -Infinity;

  // Call once the street is built.
  function prepare(map) {
    spots = findKerbSpots(map);
    paanStalls = map.paanStalls;
    wayFinder = createWayFinder(map, spots);
  }

  // Takes what is new in the view of a match. In a room only a part of it may come.
  function receive(news) {
    const lastDrop = view?.trip?.to;
    view = { ...view, ...news };
    // The old way goes at once, and a new one does not have to wait.
    if (view.trip?.to !== lastDrop) {
      way = null;
      wayAt = -Infinity;
    }
    heardAt = getNow();
    // The first message after a reload could be one of the later ones.
    if (!view.players) return;
    showView();
    quotePanel.show(view.offer ?? null);
    onView(view);
  }

  function tell(event) {
    if (event.type === 'news') {
      hud.announce(event);
      return;
    }
    onEvent(event);
    // The passenger says it on the board with the fares.
    if (event.type !== 'tooHigh') hud.tell(event);
    if (event.type === 'paid') playMoneySound();
    if (event.type === 'smoked') onSmoked();
    if (event.type === 'spatOn') onSpatOn();
    if (event.type === 'blinded') onBlinded(event.side);
  }

  // Starts a match for somebody who drives alone, a `player` with { name, vehicle }.
  function startAlone(map, player) {
    stop();
    myId = 'me';
    local = createLocalMatch(map, player, {
      onNews(news) {
        receive(news);
        if (news.isOver) onAloneOver(news);
      },
      onEvent: tell
    });
  }

  // Takes the room as in roomConnection.js: who the player is, and who has lost the connection.
  function showRoom({ myId: id, players }) {
    myId = id;
    const away = players.filter(({ isConnected }) => !isConnected).map((one) => one.id);
    if (away.join() === [...awayIds].join()) return;
    awayIds = new Set(away);
    if (view?.players) showView();
  }

  // Shows the view, with a note at everybody who has lost the connection.
  function showView() {
    const players = view.players.map((one) => ({ ...one, isAway: awayIds.has(one.id) }));
    hud.show({ ...view, players }, myId);
  }

  // Forgets the match.
  function stop() {
    local = null;
    view = null;
    way = null;
    awayIds = new Set();
    quotePanel.show(null);
    onView(null);
  }

  // Whether the player has gutka left, which is only counted in a match with teams. Says so if not.
  function canSpit() {
    if (view?.spits !== 0) return true;
    hud.tell({ type: 'noGutka' });
    return false;
  }

  // What the maps show of the match: the places { x, z } of everybody the driver can still pick up, blinking for those
  // who are about to give up, which is nobody
  // while a seat is taken, where the passenger on board gets off, or null, the way of wayFinder.js, or null, and the paan stalls for a driver who has
  // less gutka than he can carry.
  function getPlaces() {
    const passengers = view?.trip ? [] : (view?.passengers ?? []);
    return {
      passengers: passengers.flatMap(({ spot, isLost, isLeavingSoon }) =>
        isLost || !isSignShown(isLeavingSoon, getNow()) ? [] : (spots[spot] ?? [])
      ),
      drop: spots[view?.trip?.to] ?? null,
      way,
      stalls: (view?.spits ?? GUTKA.spits) < GUTKA.spits ? paanStalls : []
    };
  }

  // Shows the clock. The last seconds tick, and in a room they also stand large over the street.
  function showClock() {
    const timeLeft = view.timeLeft - (getNow() - heardAt);
    hud.update(timeLeft, view.goal?.length);
    const news = view.isOver ? null : countdown.read(timeLeft);
    if (!news) return;
    if (news.count) playTick(news.count <= MATCH.countdown.lastTicks);
    if (!local) hud.count(news);
  }

  // Call every frame with the driving state and the time in seconds.
  function move(state, now) {
    local?.move(state, now);
    if (!view?.players || !wayFinder) return;
    if (now - hudAt >= HUD_PAUSE) {
      hudAt = now;
      showClock();
    }
    if (now - wayAt < WAY_PAUSE) return;
    wayAt = now;
    way = wayFinder.findWay(state, view.trip);
  }

  return {
    prepare,
    startAlone,
    showRoom,
    receive,
    tell,
    move,
    getPlaces,
    canSpit,
    stop,
    setVisible(isVisible) {
      hud.setVisible(isVisible);
      if (!isVisible) quotePanel.show(null);
      else if (view?.offer) quotePanel.show(view.offer);
    },
    getPlayers: () => view?.players ?? [],
    // The kind of passenger on board, or null.
    getPassenger: () => view?.trip?.kind ?? null,
    // The awards of shared/match/awards.js, which are only there once a match in a room is over.
    getAwards: () => view?.awards ?? [],
    // The score of both teams, or null in a match without them.
    getTeams: () => view?.teams ?? null,
    // How far somebody alone got with their goal and what the clock shows, as { goal, timeLeft }, or null in a room.
    getGoal: () => (view?.goal ? { goal: view.goal, timeLeft: view.timeLeft } : null),
    // What happens to somebody who drives alone. In a room the server knows it by itself.
    honk: () => local?.honk(),
    crash: (hardness) => local?.crash(hardness),
    knockDown: () => local?.knockDown(),
    fall: () => local?.fall(),
    // These two return false in a room, where the server has to hear of it.
    runOver(passenger) {
      local?.runOver(passenger);
      return local !== null;
    },
    hitPothole(index) {
      local?.hitPothole(index);
      return local !== null;
    }
  };
}
