import { PHASES } from '../shared/room.js';
import { setLoudness } from './audio/audioContext.js';
import { createAccidentSound } from './audio/accidentSound.js';
import { createCarAlarmSound } from './audio/carAlarmSound.js';
import { createCrashSound } from './audio/crashSound.js';
import { createEngineSound } from './audio/engineSound.js';
import { createHornSound } from './audio/hornSound.js';
import { createPotholeSound } from './audio/potholeSound.js';
import { createRivalHorns } from './audio/rivalHorns.js';
import { playSpitSound } from './audio/spitSound.js';
import { createStartSound } from './audio/startSound.js';
import { createVictimSound } from './audio/victimSound.js';
import { createGame } from './game.js';
import { getInvitedCode, showCodeInAddress } from './network/inviteLink.js';
import { joinRoom, openRoom, returnToRoom } from './network/roomConnection.js';
import {
  describeError,
  describeLostRoom,
  describeReturnError
} from './network/roomErrors.js';
import { keepSeatOverReload, takeSavedSeat } from './network/savedSeat.js';
import { loadPlayer, savePlayer } from './playerSettings.js';
import { getLoudness, loadSound, saveSound } from './soundSettings.js';
import { getNextTime, loadTimes, saveTimes } from './timeSettings.js';
import { createHomeScreen } from './ui/homeScreen.js';
import { createLobbyScreen } from './ui/lobbyScreen.js';
import { showStartupError } from './ui/startupError.js';
import { createVolumeControl } from './ui/volumeControl.js';

const container = document.getElementById('app');
const drivingBar = document.getElementById('driving-bar');
const ignitionNote = document.getElementById('ignition');
const reconnectingNote = document.getElementById('reconnecting');
const loadingNote = document.getElementById('loading');
const hornSound = createHornSound();
const rivalHorns = createRivalHorns();
const startSound = createStartSound();
const engineSound = createEngineSound();
const victimSound = createVictimSound();
const crashSound = createCrashSound();
const accidentSound = createAccidentSound();
const potholeSound = createPotholeSound();
const carAlarmSound = createCarAlarmSound();
const sound = loadSound();
let player = loadPlayer();
let room = null;
// Where the room server says that the player is, or null for the usual start.
let place = null;
// Stops the wait for the room server. Only set during that wait.
let waiting = null;
let times = loadTimes();
let timeOfDay = null;
// Set once the street is built, which takes a moment.
let game = null;
let currentScreen = 'home';

const home = createHomeScreen({
  player,
  timeChoice: times.choice,
  invitedTo: getInvitedCode(),
  onHorn: (horn) => hornSound.play(horn, { isInterrupting: true }),
  onTimeChoice(choice) {
    times = { ...times, choice };
    showNextTime();
  },
  // The room gets the time of day that its host sees.
  onOpen(chosen) {
    remember(chosen);
    enterRoom((options) => openRoom({ ...chosen, timeOfDay }, options), {
      message: 'Opening your room…',
      explain: describeError
    });
  },
  onJoin(code, chosen) {
    remember(chosen);
    enterRoom((options) => joinRoom(code, chosen, options), {
      message: `Joining room ${code}…`,
      explain: (error) => describeError(error, code)
    });
  },
  onStopWaiting: () => waiting?.abort(),
  onAlone(chosen) {
    remember(chosen);
    showScreen('driving');
  }
});
const lobby = createLobbyScreen({ onStart: () => room?.start(), onLeave: goHome });
document.getElementById('leave-street').addEventListener('click', goHome);
setLoudness(getLoudness(sound));
createVolumeControl({
  sound,
  onChange(changed) {
    setLoudness(getLoudness(changed));
    saveSound(changed);
  }
});

// Shows one of 'home', 'lobby' or 'driving'.
function showScreen(name) {
  currentScreen = name;
  home.setVisible(name === 'home');
  lobby.setVisible(name === 'lobby');
  drivingBar.hidden = name !== 'driving';
  // A focused button would react to keys meant for driving.
  if (name === 'driving') document.activeElement?.blur();
  updateGame();
}

// Tells the game whether somebody is driving. The street may still be loading when they choose
// to, and the engine only starts once it is there.
function updateGame() {
  if (!game) return;
  const isDriving = currentScreen === 'driving';
  ignitionNote.hidden = !isDriving;
  engineSound.stop();
  if (isDriving) {
    startSound.play();
    hornSound.prepare(player.horn);
    victimSound.prepare();
    crashSound.prepare();
    accidentSound.prepare();
    potholeSound.prepare();
    carAlarmSound.prepare();
  } else startSound.stop();
  if (place || currentScreen === 'lobby') game.prepareRivals();
  game.shareStreet(isDriving && place !== null);
  game.setDriving(isDriving, place);
}

function remember(chosen) {
  player = chosen;
  savePlayer(player);
}

// Changes how late it is on the street, now or once it is built.
function setTimeOfDay(name) {
  timeOfDay = name;
  game?.setTimeOfDay(name);
}

// Shows the time of day that the player chose, or another random one.
function showNextTime() {
  const next = getNextTime(times);
  times = { ...times, last: next };
  saveTimes(times);
  setTimeOfDay(next);
}

function goHome() {
  room?.leave();
  room = null;
  place = null;
  game?.showRivals([]);
  reconnectingNote.hidden = true;
  showCodeInAddress(null);
  showScreen('home');
  showNextTime();
}

function handleRoomChange(state, ownPlace) {
  place = ownPlace;
  lobby.show(state);
  reconnectingNote.hidden = !state.isReconnecting;
  // The same for everybody in the room.
  setTimeOfDay(state.timeOfDay);
  const wanted = state.phase === PHASES.driving ? 'driving' : 'lobby';
  if (wanted !== currentScreen) showScreen(wanted);
}

function handleRoomClosed() {
  const { code } = room.getSeat();
  const isDriving = currentScreen === 'driving';
  goHome();
  home.showCode(isDriving ? '' : code);
  home.showRoomProblem(describeLostRoom({ code, isDriving }));
}

// Gets into a room with `getRoom`, and stays on the home page if that fails. `message` says what
// the player is waiting for, and `explain` turns an error into words.
async function enterRoom(getRoom, { message, explain }) {
  if (waiting || room) return;
  waiting = new AbortController();
  const { signal } = waiting;
  home.setWaiting(message);
  try {
    room = await getRoom({
      signal,
      onSlow: () =>
        home.setWaiting('The room server is waking up. This can take about a minute.'),
      onChange: handleRoomChange,
      onRivals: (rivals) => game?.showRivals(rivals),
      onPutBack: (lastPlace) => game?.putBack(lastPlace),
      onStreet: (bytes, delay) => game?.showStreet(bytes, delay),
      onCrash: (numbers) => game?.showCrash(numbers),
      onKnockdown: (numbers) => game?.showKnockdown(numbers),
      onClosed: handleRoomClosed
    });
    showCodeInAddress(room.getSeat().code);
  } catch (error) {
    if (!signal.aborted) home.showRoomProblem(explain(error));
  } finally {
    waiting = null;
    home.setWaiting(null);
  }
}

// Goes back into the room that this tab was in before a reload, unless its link names another one.
function returnAfterReload() {
  const seat = takeSavedSeat();
  if (!seat || seat.code !== getInvitedCode()) return;
  enterRoom((options) => returnToRoom(seat, options), {
    message: `Getting you back into room ${seat.code}…`,
    explain: (error) => describeReturnError(error, seat.code)
  });
}

showNextTime();
keepSeatOverReload(() => room?.getSeat() ?? null);
returnAfterReload();
createGame(
  container,
  { timeOfDay },
  {
    onHorn() {
      hornSound.play(player.horn);
      room?.honk();
    },
    onMove: (state, now) => room?.move(state, now),
    onRivalHorn: rivalHorns.play,
    onSpit: playSpitSound,
    onSpitHit: victimSound.play,
    onScooterKnock: crashSound.play,
    onAccident: accidentSound.play,
    onSharedCrash: (numbers) => room?.crash(numbers),
    onSharedKnockdown: (numbers) => room?.knockDown(numbers),
    onBump: potholeSound.play,
    onCarAlarm: carAlarmSound.update,
    onEngineStarted: () => (ignitionNote.hidden = true),
    onEngineTurn: engineSound.update
  }
)
  .then((created) => {
    game = created;
    // Somebody may have joined a room while the street was being built.
    game.setTimeOfDay(timeOfDay);
    updateGame();
  })
  .catch((error) => {
    console.error('The game failed to start:', error);
    showStartupError(container);
  })
  .finally(() => loadingNote.remove());
