import { DEFAULT_MODE, hasTeams } from '../shared/modes.js';
import { PHASES } from '../shared/room.js';
import { isEvening } from '../shared/timeOfDay.js';
import { loadConsent, saveConsent } from './analytics/consent.js';
import { getMatchEvent } from './analytics/matchEvents.js';
import { createVisitCounter, isCountedPage } from './analytics/visitCounter.js';
import { setLoudness } from './audio/audioContext.js';
import { getFarShare } from './audio/farSound.js';
import { createAccidentSound } from './audio/accidentSound.js';
import { createBackfireSound } from './audio/backfireSound.js';
import { createChatSound } from './audio/chatSound.js';
import { createCarAlarmSound } from './audio/carAlarmSound.js';
import { createCrashSound } from './audio/crashSound.js';
import { createEngineSound } from './audio/engineSound.js';
import { createSkidSound } from './audio/skidSound.js';
import { createHomeMusic } from './audio/homeMusic.js';
import { createHornSound } from './audio/hornSound.js';
import { createPotholeSound } from './audio/potholeSound.js';
import { createRivalHorns } from './audio/rivalHorns.js';
import { bulbSound, switchSound } from './audio/lampSound.js';
import { playSpitSound } from './audio/spitSound.js';
import { playWipeSound } from './audio/wipeSound.js';
import { createStartSound } from './audio/startSound.js';
import { createPassengerCallSound } from './audio/passengerCallSound.js';
import { createPassengerVoiceSound } from './audio/passengerVoiceSound.js';
import { createVictimSound } from './audio/victimSound.js';
import { enterFullScreen } from './input/fullScreen.js';
import { watchTouch } from './input/touchScreen.js';
import { createWakeLock } from './input/wakeLock.js';
import { createMatchControl } from './match/matchControl.js';
import { createPassengerVoices } from './match/passengerVoices.js';
import { getInvitedCode, showCodeInAddress } from './network/inviteLink.js';
import { createLineNote } from './ui/lineNote.js';
import { createPerformanceDisplay } from './ui/performanceDisplay.js';
import { joinRoom, openRoom, returnToRoom } from './network/roomConnection.js';
import {
  describeError,
  describeLostRoom,
  describeReturnError
} from './network/roomErrors.js';
import { keepSeatOverReload, takeSavedSeat } from './network/savedSeat.js';
import { loadPlayer, savePlayer } from './playerSettings.js';
import { createQuality } from './quality.js';
import { getLoudness, loadSound, saveSound } from './soundSettings.js';
import { getNextTime, loadTimes, saveTimes } from './timeSettings.js';
import { createBeamButton } from './ui/beamButton.js';
import { createChatMenu } from './ui/chatMenu.js';
import { createChatNote } from './ui/chatNote.js';
import { createRivalColours } from './rivalColours.js';
import { createConsentPopup } from './ui/consentPopup.js';
import { showFullScreenTip } from './ui/fullScreenTip.js';
import { createGlare } from './ui/glare.js';
import { createHomeScreen } from './ui/homeScreen.js';
import { createHowToPlay } from './ui/howToPlay.js';
import { createLeaveQuestion } from './ui/leaveQuestion.js';
import { createLoadingScreen } from './ui/loadingScreen.js';
import { createLobbyScreen } from './ui/lobbyScreen.js';
import { createMiniMap } from './ui/miniMap.js';
import { createResultScreen } from './ui/resultScreen.js';
import { createSettingsMenu } from './ui/settingsMenu.js';
import { createSettingsPanel } from './ui/settingsPanel.js';
import { createSoot } from './ui/soot.js';
import { createGutkaStain } from './ui/gutkaStain.js';
import { showStartupError } from './ui/startupError.js';
import { findChatSound } from '../shared/chatSounds.js';
import { RIVALS } from '../shared/config.js';
import { cleanLook } from '../shared/looks.js';
import { DEFAULT_VEHICLE } from '../shared/vehicles.js';
import { createVolumeControl } from './ui/volumeControl.js';
import { isWomanKind } from './world/passengers/looks.js';

// What a page shows in each phase of its room.
const SCREENS = {
  [PHASES.lobby]: 'lobby',
  [PHASES.loading]: 'loading',
  [PHASES.driving]: 'driving',
  [PHASES.results]: 'results'
};
// Milliseconds without another change on the home screen before the vehicles on the street are painted.
const PAINT_PAUSE = 300;
const container = document.getElementById('app');
const drivingBar = document.getElementById('driving-bar');
const ignitionNote = document.getElementById('ignition');
const trickNotes = document.querySelectorAll('.trick-name');
const touchTrick = document.getElementById('touch-trick');
const lineNote = createLineNote();
const homeMusic = createHomeMusic();
const wakeLock = createWakeLock();
const hornSound = createHornSound();
const rivalHorns = createRivalHorns();
const chatSound = createChatSound();
const startSound = createStartSound();
const engineSound = createEngineSound();
const skidSound = createSkidSound();
const victimSound = createVictimSound();
const passengerCallSound = createPassengerCallSound();
const passengerVoiceSound = createPassengerVoiceSound();
const crashSound = createCrashSound();
const accidentSound = createAccidentSound();
const potholeSound = createPotholeSound();
const carAlarmSound = createCarAlarmSound();
const backfireSound = createBackfireSound();
const visitCounter = createVisitCounter();
const sound = loadSound();
let player = loadPlayer();
// Chosen before the street is built.
const quality = createQuality((numbers) => game?.setQuality(numbers), {
  isWaiting: () => game?.isQualityWaiting() ?? false
});
let room = null;
// The room as last described by roomConnection.js, or null outside one.
let roomState = null;
// Where the room server says that the player is, or null for the usual start.
let place = null;
// Stops the wait for the room server. Only set during that wait.
let waiting = null;
let times = loadTimes();
let timeOfDay = null;
// Paints the vehicles a moment after the last change on the home screen.
let paintTimer = null;
// Set once the street is built, which takes a moment.
let game = null;
let currentScreen = 'home';
// Counts what the street had to get ready for, so that only the latest goes on.
let preparations = 0;
// The modes for which the street and the vehicles of the others are there.
const readyModes = new Set();

const performanceDisplay = createPerformanceDisplay(() => room?.getPing() ?? null);

const home = createHomeScreen({
  player,
  timeChoice: times.choice,
  invitedTo: getInvitedCode(),
  onHorn(horn) {
    remember({ horn });
    hornSound.play(horn, { isInterrupting: true });
    volumeControl.remind();
  },
  onTimeChoice(choice) {
    times = { ...times, choice };
    showNextTime();
  },
  onVehicleChoice(vehicle) {
    remember({ vehicle });
    updateGame();
  },
  // Any of the choices about the player, as soon as it changes. A text comes with every key, and painting it on the
  // vehicles each time would stutter.
  onChange(chosen) {
    remember(chosen);
    clearTimeout(paintTimer);
    paintTimer = setTimeout(paintVehicles, PAINT_PAUSE);
  },
  // The room gets the time of day that its host sees.
  onOpen(chosen) {
    enterFullScreen();
    remember(chosen);
    enterRoom((options) => openRoom({ ...player, timeOfDay }, options), {
      message: 'Opening your room…',
      explain: describeError,
      onEntered: () => visitCounter.count('room_opened')
    });
  },
  onJoin(code, chosen) {
    enterFullScreen();
    remember(chosen);
    enterRoom((options) => joinRoom(code, player, options), {
      message: `Joining room ${code}…`,
      explain: (error) => describeError(error, code)
    });
  },
  onStopWaiting: () => waiting?.abort(),
  onAlone(chosen) {
    enterFullScreen();
    remember(chosen);
    paintVehicles();
    showScreen('driving');
  }
});
const loading = createLoadingScreen({ onLeave: goHome });
const lobby = createLobbyScreen({
  onStart: () => room?.start(),
  onLeave: goHome,
  onMode: (mode) => room?.setMode(mode)
});
const results = createResultScreen({
  onAgain: () => (room ? room.playAgain() : showScreen('driving')),
  onLeave: goHome
});
const miniMap = createMiniMap();
const addRivalColours = createRivalColours();
// The other players on the road, with their colours.
let shownRivals = [];
const chatNote = createChatNote();
const chatMenu = createChatMenu({
  onOpen: () => settings.close(),
  onChoose(id) {
    chatSound.play(id);
    room?.playChatSound(id);
    chatNote.show({ name: 'You', colour: '#ffffff', sound: findChatSound(id).name });
  }
});
// Comes after the chat, which uses up the Esc key first.
const settings = createSettingsPanel({ isAlone: () => room === null, onLeave: goHome });
const leaveQuestion = createLeaveQuestion({
  isAlone: () => room === null,
  onLeave: goHome
});
// Practising alone has the rules of the default mode.
const howToPlay = createHowToPlay({ getMode: () => roomState?.mode ?? DEFAULT_MODE });
const settingsMenu = createSettingsMenu({ quality });
const soot = createSoot();
const gutkaStain = createGutkaStain({ onWipe: playWipeSound });
const glare = createGlare();
const match = createMatchControl({
  onQuote: (option) => room?.quote(option),
  onView(view) {
    game?.showMatch(currentScreen === 'driving' ? view : null);
    // After a reload the ranking may come later than the news that the match is over.
    if (view && currentScreen === 'results') showResult(room?.describe() ?? null);
  },
  onAloneOver: () => showScreen('results'),
  onSmoked: () => game?.feelSmoke(),
  onSpatOn: () => gutkaStain.start(isEvening(timeOfDay)),
  onBlinded: (side) => glare.start(side, isEvening(timeOfDay)),
  onEvent: (event) => voices.tell(event)
});
const voices = createPassengerVoices({
  getPassenger: match.getPassenger,
  isWoman: isWomanKind,
  isOnBike,
  getNow: () => performance.now() / 1000,
  play: passengerVoiceSound.play
});
const beamButton = createBeamButton({
  onBlown() {
    bulbSound.play(0);
    match.tell({ type: 'bulbBlown' });
  }
});
setLoudness(getLoudness(sound));
// The page opens on the home screen without showScreen.
homeMusic.setPlaying(true);
const volumeControl = createVolumeControl({
  sound,
  onChange(changed) {
    setLoudness(getLoudness(changed));
    saveSound(changed);
  }
});

// Asks whether this player may be counted, unless they answered before. Only the published page counts.
function startCounting() {
  if (!isCountedPage(window.location.hostname)) return;
  const answer = loadConsent();
  if (answer) visitCounter.setAllowed(true);
  createConsentPopup({
    answer,
    onAnswer(isAllowed) {
      saveConsent(isAllowed);
      visitCounter.setAllowed(isAllowed);
    }
  });
}

// Shows one of 'home', 'lobby', 'loading', 'driving' or 'results'.
function showScreen(name) {
  const event = getMatchEvent(currentScreen, name, roomState);
  if (event) visitCounter.count(event.name, event.details);
  currentScreen = name;
  // Nobody misses the start because of the rules, but they can be read while the street loads.
  if (name !== 'loading') howToPlay.close();
  settingsMenu.close();
  home.setVisible(name === 'home');
  homeMusic.setPlaying(name === 'home');
  // Also while the street loads and between two matches, or a dark phone would fall out of its room.
  wakeLock.setWanted(name !== 'home');
  lobby.setVisible(name === 'lobby');
  results.setVisible(name === 'results');
  if (name === 'lobby') match.stop();
  if (name === 'results') showResult(room?.describe() ?? null);
  // A focused button would react to keys meant for driving.
  if (name === 'driving') document.activeElement?.blur();
  updateGame();
}

// Shows who made how much. `state` is the room, or null for somebody alone.
function showResult(state) {
  results.show(match.getPlayers(), state?.myId ?? 'me', {
    teams: match.getTeams(),
    goal: match.getGoal(),
    awards: match.getAwards()
  });
  results.showRoom(state);
}

// Shows the loading screen, or what belongs to driving, or neither.
function showLoading(isLoading) {
  const isOnTheRoad = currentScreen === 'driving' && !isLoading;
  loading.setVisible(isLoading);
  match.setVisible(isOnTheRoad);
  miniMap.setVisible(isOnTheRoad);
  drivingBar.hidden = !isOnTheRoad;
  chatMenu.setVisible(isOnTheRoad);
  settings.setVisible(isOnTheRoad);
  if (!isOnTheRoad) leaveQuestion.close();
  if (isOnTheRoad) return;
  gutkaStain.reset();
  glare.reset();
  beamButton.reset();
  chatSound.stop();
  chatNote.hide();
}

// Whether the player shares the street, or will do so soon.
function isWithOthers() {
  return room !== null || place !== null || ['lobby', 'loading'].includes(currentScreen);
}

// What the player drives. In a room the server decides that.
function getVehicle() {
  if (!isWithOthers()) return player.vehicle;
  const me = roomState?.players.find(({ id }) => id === roomState.myId);
  return me?.vehicle ?? DEFAULT_VEHICLE;
}

// How the player's vehicles look. In a room it is what the others see, even if another tab has saved something else.
function getLook() {
  const me = roomState?.players.find(({ id }) => id === roomState.myId);
  return me?.look ?? player.look;
}

// The plate on the player's vehicles. In a room the champion gets another one.
function getPlate() {
  const me = roomState?.players.find(({ id }) => id === roomState.myId);
  return me?.plate ?? player.plate;
}

function isOnBike() {
  return getVehicle() === 'bike';
}

// Gets the player's vehicle ready, and in a room all that its mode needs, which the room is then told.
async function prepareGame() {
  const mode = isWithOthers() ? (roomState?.mode ?? DEFAULT_MODE) : null;
  await game.prepare({
    vehicle: getVehicle(),
    hasRivals: mode !== null,
    hasBikes: hasTeams(mode),
    looks: (roomState?.players ?? []).map(({ look }) => look)
  });
  if (mode === null) return;
  readyModes.add(mode);
  tellReady();
}

// Gets the street ready for the screen of now, and then tells it whether somebody is driving. It
// may still be loading when they choose to, and the engine only starts once it is there.
async function updateGame() {
  const turn = ++preparations;
  showLoading(['loading', 'driving'].includes(currentScreen));
  if (!game) return;
  game.setCovered(currentScreen === 'home');
  await prepareGame();
  if (turn !== preparations) return;
  // The server ends this once everybody is ready.
  if (currentScreen === 'loading') return;
  showLoading(false);
  startGame();
}

// Tells the room if this page is ready for its mode. The street may be ready before or after getting in.
function tellReady() {
  if (roomState && readyModes.has(roomState.mode)) room?.setReady(roomState.mode);
}

// Names what Q and its button do, which depends on the vehicle.
function showTrick() {
  const name = isOnBike() ? 'Bang!' : 'Spit';
  for (const note of trickNotes) note.textContent = name;
  document.getElementById('wipe-key').hidden = !isOnBike();
  touchTrick.dataset.trick = isOnBike() ? 'bang' : 'spit';
  touchTrick.querySelector('span').textContent = name;
}

// Lets the player drive, or parks the vehicle for the menus.
function startGame() {
  const isDriving = currentScreen === 'driving';
  ignitionNote.hidden = !isDriving;
  showTrick();
  engineSound.stop();
  skidSound.stop();
  if (isDriving) {
    startSound.play();
    hornSound.prepare(player.horn);
    victimSound.prepare();
    passengerCallSound.prepare();
    passengerVoiceSound.prepare();
    crashSound.prepare();
    accidentSound.prepare();
    potholeSound.prepare();
    carAlarmSound.prepare();
    backfireSound.prepare();
    switchSound.prepare();
    bulbSound.prepare();
  } else startSound.stop();
  game.shareStreet(isDriving && place !== null);
  game.setDriving(isDriving, place);
  // In a room the server runs the match.
  if (isDriving && !room) match.startAlone(game.map, player);
  else if (!isDriving) game.showMatch(null);
}

// Keeps what the player has chosen for now and for the next visit. `chosen` has any of the choices of
// playerSettings.js.
function remember(chosen) {
  player = { ...player, ...chosen };
  player.look = cleanLook(player.look);
  savePlayer(player);
}

// Shows the plate and the look of now on the player's vehicles, once there is a street.
function paintVehicles() {
  clearTimeout(paintTimer);
  game?.setPlate(getPlate());
  game?.setLook(getLook());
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

// Shows the other players on the street and on the mini map.
function showRivals(rivals) {
  shownRivals = addRivalColours(rivals);
  // Whoever has been away for a while is not on the street, and comes back with the same colour.
  const there = shownRivals.filter(({ isOnStreet }) => isOnStreet);
  game?.showRivals(there);
  miniMap.showRivals(there);
}

// Plays a sound that another player chose, and says who it was.
function playForeignSound({ from, id }) {
  const sender = shownRivals.find((rival) => rival.id === from);
  const sound = findChatSound(id);
  if (!sender || !sound || drivingBar.hidden) return;
  chatSound.play(id);
  chatNote.show({ name: sender.name, colour: sender.colour, sound: sound.name });
}

function goHome() {
  room?.leave();
  room = null;
  roomState = null;
  place = null;
  paintVehicles();
  loading.showRoom(null);
  match.stop();
  showRivals([]);
  lineNote.show('good');
  showCodeInAddress(null);
  showScreen('home');
  showNextTime();
}

function handleRoomChange(state, ownPlace) {
  const isNewMode = state.mode !== roomState?.mode;
  const hasJustEntered = roomState === null;
  const lastPlate = getPlate();
  roomState = state;
  if (hasJustEntered || getPlate() !== lastPlate) paintVehicles();
  place = ownPlace;
  match.showRoom(state);
  lobby.show(state);
  loading.showRoom(state);
  lineNote.show(state.line);
  // The same for everybody in the room.
  setTimeOfDay(state.timeOfDay);
  const wanted = SCREENS[state.phase] ?? 'lobby';
  if (wanted !== currentScreen) showScreen(wanted);
  else if (wanted === 'results') results.showRoom(state);
  // Gets the vehicles of the new mode ready while everybody is still in the lobby.
  else if (isNewMode && game) prepareGame();
  tellReady();
}

function handleRoomClosed() {
  const { code } = room.getSeat();
  // Nobody gets back in once the host has started the match.
  const isDriving = ['loading', 'driving'].includes(currentScreen);
  goHome();
  home.showCode(isDriving ? '' : code);
  home.showRoomProblem(describeLostRoom({ code, isDriving }));
}

// Gets into a room with `getRoom`, and stays on the home page if that fails. `message` says what
// the player is waiting for, and `explain` turns an error into words. `onEntered` is called once inside.
async function enterRoom(getRoom, { message, explain, onEntered }) {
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
      onRivals: showRivals,
      onPutBack: (lastPlace) => game?.putBack(lastPlace),
      onStreet: (bytes, delay) => game?.showStreet(bytes, delay),
      onCrash: (numbers) => game?.showCrash(numbers),
      onPlayerCrash: (crash) => game?.showPlayerCrash(crash),
      onShove: (shove) => game?.showShove(shove),
      onKnockdown: (numbers) => game?.showKnockdown(numbers),
      onMatch: match.receive,
      onMatchEvent: match.tell,
      onChatSound: playForeignSound,
      onClosed: handleRoomClosed
    });
    showCodeInAddress(room.getSeat().code);
    tellReady();
    onEntered?.();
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

// Loads and builds the street, which tells `listeners` what happens there. Its code comes separately, because
// it is so big that the menu would have to wait for it.
async function startStreet(listeners) {
  const { createGame } = await import('./game.js');
  return createGame(
    container,
    {
      timeOfDay,
      plate: getPlate(),
      look: getLook(),
      quality: quality.getNumbers()
    },
    listeners
  );
}

watchTouch();
startCounting();
// Somebody who was invited wants to join their friends, and the game on the home screen would not know the room.
if (!getInvitedCode()) showFullScreenTip();
showNextTime();
keepSeatOverReload(() => room?.getSeat() ?? null);
returnAfterReload();
startStreet({
  onHorn() {
    hornSound.play(player.horn);
    room?.honk();
    match.honk();
  },
  onRivalBang: (distance) => backfireSound.play(0, getFarShare(distance, RIVALS.bang)),
  onMove(state, now) {
    room?.move(state, now);
    match.move(state, now);
    miniMap.update(state, now, match.getPlaces);
  },
  onRivalHorn: rivalHorns.play,
  onPassengerCall: passengerCallSound.play,
  onSoot: soot.show,
  canSpit: match.canSpit,
  onSpit() {
    playSpitSound();
    room?.spit();
  },
  onFlash() {
    const now = performance.now() / 1000;
    // Not before the engine runs, nor from a bike on the road.
    if (!beamButton.isReady(now) || !game.flashUpperBeam()) return;
    beamButton.use(now);
    switchSound.play(0);
    room?.flash();
  },
  onRivalSpit: (distance) => playSpitSound(getFarShare(distance, RIVALS.spit)),
  onRivalFlash: (distance) => switchSound.play(0, getFarShare(distance, RIVALS.flash)),
  onSpitRival: (id) => room?.spitAt(id),
  onWipe: gutkaStain.wipe,
  onFrame(frameTime) {
    gutkaStain.update(frameTime);
    performanceDisplay.update(frameTime);
    if (currentScreen === 'driving') quality.watch(frameTime);
  },
  onSpitHit: victimSound.play,
  onBackfire(heat) {
    backfireSound.play(heat);
    room?.bang();
  },
  onScooterKnock: crashSound.play,
  onAccident: accidentSound.play,
  onSharedCrash: (numbers) => room?.crash(numbers),
  onPlayerCrash: (id, numbers) => room?.crashWithPlayer(id, numbers),
  onShoveBike: (id, numbers) => room?.shoveBike(id, numbers),
  onSharedKnockdown: (numbers) => room?.knockDown(numbers),
  onOwnCrash: match.crash,
  onOwnKnockdown() {
    voices.runOver();
    match.knockDown();
  },
  onFall(side) {
    voices.fall();
    match.fall();
    room?.fall(side);
  },
  onPothole(index) {
    if (!match.hitPothole(index)) room?.hitPothole(index);
  },
  onRunOver(passenger) {
    voices.runOver();
    if (!match.runOver(passenger)) room?.runOver(passenger);
  },
  onBump: potholeSound.play,
  onBreaker: (hardness) => voices.hitBreaker(hardness),
  onCarAlarm: carAlarmSound.update,
  onEngineStarted() {
    ignitionNote.hidden = true;
    // The recording is that of a rickshaw, which takes longer to start than a bike.
    if (isOnBike()) startSound.stop();
  },
  onEngineTurn: engineSound.update,
  onSkid: skidSound.update,
  onMap: miniMap.toggleWhole,
  onLoading: loading.showProgress
})
  .then((created) => {
    game = created;
    match.prepare(game.map);
    miniMap.prepare(game.map);
    // Somebody may have joined a room or changed the graphics while the street was being built.
    game.setQuality(quality.getNumbers());
    game.setTimeOfDay(timeOfDay);
    paintVehicles();
    updateGame();
  })
  .catch((error) => {
    console.error('The game failed to start:', error);
    // Nothing can be played, so no menu may cover the message.
    document.querySelector('main').hidden = true;
    showStartupError(container);
  });
