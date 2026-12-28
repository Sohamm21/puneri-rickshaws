import { PHASES } from '../shared/room.js';
import { setLoudness } from './audio/audioContext.js';
import { createAccidentSound } from './audio/accidentSound.js';
import { createCarAlarmSound } from './audio/carAlarmSound.js';
import { createCrashSound } from './audio/crashSound.js';
import { createEngineSound } from './audio/engineSound.js';
import { createHornSound } from './audio/hornSound.js';
import { createPotholeSound } from './audio/potholeSound.js';
import { playSpitSound } from './audio/spitSound.js';
import { createStartSound } from './audio/startSound.js';
import { createVictimSound } from './audio/victimSound.js';
import { createGame } from './game.js';
import { describeError, joinRoom, openRoom } from './network/roomConnection.js';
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
const loadingNote = document.getElementById('loading');
const hornSound = createHornSound();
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
let times = loadTimes();
let timeOfDay = null;
// Set once the street is built, which takes a moment.
let game = null;
let currentScreen = 'home';

const home = createHomeScreen({
  player,
  timeChoice: times.choice,
  invitedTo: new URLSearchParams(window.location.search).get('room'),
  onHorn: (horn) => hornSound.play(horn, { isInterrupting: true }),
  onTimeChoice(choice) {
    times = { ...times, choice };
    showNextTime();
  },
  // The room gets the time of day that its host sees.
  onOpen: (chosen) =>
    enterRoom(chosen, (handlers) => openRoom({ ...chosen, timeOfDay }, handlers)),
  onJoin: (code, chosen) =>
    enterRoom(chosen, (handlers) => joinRoom(code, chosen, handlers), code),
  onAlone(chosen) {
    remember(chosen);
    showScreen('driving');
  }
});
const lobby = createLobbyScreen({ onStart: () => room.start(), onLeave: goHome });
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
  game.setDriving(isDriving);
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
  showScreen('home');
  showNextTime();
}

function handleRoomChange(state) {
  lobby.show(state);
  // The same for everybody in the room.
  setTimeOfDay(state.timeOfDay);
  const wanted = state.phase === PHASES.driving ? 'driving' : 'lobby';
  if (wanted !== currentScreen) showScreen(wanted);
}

function handleRoomClosed() {
  goHome();
  home.showRoomProblem('The connection to the room was lost. Join again with the code.');
}

// Opens or joins a room, and stays on the home page with a message if that fails.
async function enterRoom(chosen, getRoom, code) {
  remember(chosen);
  home.setBusy(true);
  try {
    room = await getRoom({ onChange: handleRoomChange, onClosed: handleRoomClosed });
  } catch (error) {
    home.showRoomProblem(describeError(error, code));
  } finally {
    home.setBusy(false);
  }
}

showNextTime();
createGame(
  container,
  { timeOfDay },
  {
    onHorn: () => hornSound.play(player.horn),
    onSpit: playSpitSound,
    onSpitHit: victimSound.play,
    onScooterKnock: crashSound.play,
    onAccident: accidentSound.play,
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
