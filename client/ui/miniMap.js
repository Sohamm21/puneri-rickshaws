import { listRoads } from '../../shared/match/roadGraph.js';
import { unpackMove } from '../../shared/moves.js';
import { drawLabels, listLabels } from './mapLabels.js';
import {
  createMapView,
  createWholeView,
  findNorth,
  getBounds,
  isOnMap,
  stickToEdge
} from './miniMapMath.js';

// Seconds between two pictures.
const PAUSE = 0.05;
const SHARPEST = 2;
// Metres between two points of a road, and the least width that can still be seen.
const ROAD_STEP = 6;
const NARROWEST = 5;
// Pixels, for a map with a radius of FULL_RADIUS. Smaller maps get smaller signs, but not by as much.
const FULL_RADIUS = 85;
const SMALLEST_SIGNS = 0.8;
const SIZES = {
  passenger: 7.5,
  farPassenger: 5.5,
  drop: 8,
  stall: 7,
  rival: 5,
  arrow: 11,
  north: 7
};
// The line to the drop-off, and the dark rim that sets it off from the roads.
const WAY_WIDTH = 4.5;
const WAY_RIM = 1.75;
const STALL_COLOURS = { ground: '#1f7a3a', leaf: '#d8f5b0' };
// Room between the edge and what sticks to it. North has the rim for itself.
const EDGE_ROOM = 22;
const NORTH_ROOM = 8;
// Free pixels round the roads of the full map.
const FULL_MAP_ROOM = 48;

// Carries a line on along a road, from one distance to another, which may be the smaller one.
function followRoad(line, { path, from, to }) {
  const count = Math.max(1, Math.ceil(Math.abs(to - from) / ROAD_STEP));
  for (let i = 0; i <= count; i++) {
    const { x, z } = path.at(from + (i / count) * (to - from));
    line.lineTo(x, z);
  }
}

// The line of a way of wayFinder.js, from the road that the player is on to the kerb where it ends.
function drawWay({ legs, spot }) {
  const line = new Path2D();
  for (const leg of legs) followRoad(line, leg);
  line.lineTo(spot.x, spot.z);
  return line;
}

// All roads of a map as { width, line }, one line for each width, the narrow ones first.
function drawRoads(map) {
  const lines = new Map();
  for (const { path, kerbHalfWidth, start, end } of listRoads(map)) {
    const width = Math.max(NARROWEST, 2 * kerbHalfWidth);
    if (!lines.has(width)) lines.set(width, new Path2D());
    const line = lines.get(width);
    const { x, z } = path.at(start);
    line.moveTo(x, z);
    followRoad(line, { path, from: start, to: end });
  }
  return [...lines]
    .map(([width, line]) => ({ width, line }))
    .sort((one, other) => one.width - other.width);
}

// The colours of the page by their names in menu.css.
function readColours() {
  const style = getComputedStyle(document.documentElement);
  const names = ['hood', 'meter', 'body', 'chalk', 'chalk-dim'];
  return Object.fromEntries(
    names.map((name) => [name, style.getPropertyValue(`--${name}`).trim()])
  );
}

// The round map in the corner, which turns with the player. `toggleWhole` makes it a big one of all roads,
// with north up and with names, and so does a tap on it where miniMap.css allows that.
export function createMiniMap() {
  const box = document.getElementById('mini-map');
  const canvas = document.getElementById('mini-map-picture');
  const wayNote = document.getElementById('mini-map-way');
  const wayPlace = document.getElementById('mini-map-place');
  const wayDistance = document.getElementById('mini-map-distance');
  const context = canvas.getContext('2d');
  let colours = {};
  let roads = [];
  // Whether all of the map is shown, and what only that needs.
  let isWhole = false;
  let bounds = null;
  let labels = [];
  // The way that is shown, and its line. There is a new one a few times a second.
  let shownWay = null;
  let wayLine = null;
  // The other players as { x, z, colour }.
  let rivals = [];
  let size = 0;
  let ratio = 1;
  let drawnAt = -Infinity;

  // Gives the canvas as many pixels as the screen has for it.
  function fit() {
    size = canvas.clientWidth;
    ratio = Math.min(SHARPEST, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(size * ratio);
    drawnAt = -Infinity;
  }
  new ResizeObserver(fit).observe(canvas);
  // Zooming can change the sharpness and leave the size.
  window.addEventListener('resize', fit);

  function drawDot({ x, y }, radius, colour) {
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fillStyle = colour;
    context.fill();
    context.lineWidth = 1.5;
    context.strokeStyle = colours.body;
    context.stroke();
  }

  function drawText(text, { x, y }, height, colour) {
    context.font = `700 ${height}px system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = colour;
    context.fillText(text, x, y + height * 0.06);
  }

  // A square on its corner with a white rim, so that it differs from the round passengers.
  function drawDrop({ x, y }, radius) {
    context.beginPath();
    context.moveTo(x, y - radius);
    context.lineTo(x + radius, y);
    context.lineTo(x, y + radius);
    context.lineTo(x - radius, y);
    context.closePath();
    context.fillStyle = colours.meter;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = colours.chalk;
    context.stroke();
  }

  // A paan leaf on green, where an auto driver gets gutka.
  function drawStall({ x, y }, radius) {
    drawDot({ x, y }, radius, STALL_COLOURS.ground);
    const reach = radius * 0.62;
    context.beginPath();
    context.moveTo(x, y + reach);
    context.bezierCurveTo(x - 1.5 * reach, y, x - reach, y - reach, x, y - reach * 0.55);
    context.bezierCurveTo(x + reach, y - reach, x + 1.5 * reach, y, x, y + reach);
    context.fillStyle = STALL_COLOURS.leaf;
    context.fill();
  }

  // `turn` is how far it points to the right of straight up.
  function drawArrow({ x, y }, radius, turn = 0) {
    context.save();
    context.translate(x, y);
    context.rotate(turn);
    context.translate(-x, -y);
    context.beginPath();
    context.moveTo(x, y - radius);
    context.lineTo(x + radius * 0.75, y + radius * 0.8);
    context.lineTo(x, y + radius * 0.4);
    context.lineTo(x - radius * 0.75, y + radius * 0.8);
    context.closePath();
    context.lineJoin = 'round';
    context.lineWidth = 4;
    context.strokeStyle = colours.body;
    context.stroke();
    context.fillStyle = colours.chalk;
    context.fill();
    context.restore();
  }

  // The line lies on the roads, and is as wide in pixels on every screen.
  function drawWayLine(pixel) {
    const width = WAY_WIDTH * pixel;
    context.lineWidth = width + 2 * WAY_RIM * pixel;
    context.strokeStyle = colours.body;
    context.stroke(wayLine);
    context.lineWidth = width;
    context.strokeStyle = colours.meter;
    context.stroke(wayLine);
  }

  // Says beside the map where the way leads and how far that is.
  function describeWay({ spot, isThere, kilometres }) {
    wayPlace.textContent = isThere ? '' : `To ${spot.name ?? 'drop-off'}`;
    wayDistance.textContent = isThere ? 'Stop here' : `${kilometres.toFixed(1)} km`;
  }

  // Takes a new way of wayFinder.js, or null.
  function showWay(way) {
    if (way === shownWay) return;
    shownWay = way;
    wayLine = way && drawWay(way);
    wayNote.hidden = !way;
    if (way) describeWay(way);
  }

  function drawPassenger(dot, radius) {
    drawDot(dot, radius, colours.hood);
    drawText('₹', dot, radius * 1.5, colours.body);
  }

  // Everybody who waits. Those beyond the map are smaller and wait at its edge, under the near ones.
  function drawPassengers(spots, player, radius, signs) {
    const near = SIZES.passenger * signs;
    const far = SIZES.farPassenger * signs;
    const isNear = (spot) => isOnMap(spot, radius - near);
    for (const spot of spots.filter((one) => !isNear(one))) {
      drawPassenger(stickToEdge(spot, player, radius - far - 1), far);
    }
    for (const spot of spots.filter(isNear)) drawPassenger(spot, near);
  }

  function drawGround(matrix, radius, signs) {
    context.clearRect(-radius, -radius, 2 * radius, 2 * radius);
    context.save();
    context.beginPath();
    if (isWhole) context.rect(-radius, -radius, 2 * radius, 2 * radius);
    else context.arc(0, 0, radius, 0, 2 * Math.PI);
    context.clip();
    context.globalAlpha = isWhole ? 0.9 : 0.75;
    context.fillStyle = colours.body;
    context.fill();
    context.globalAlpha = 1;
    context.transform(...matrix);
    context.lineCap = context.lineJoin = 'round';
    context.strokeStyle = colours['chalk-dim'];
    for (const { width, line } of roads) {
      context.lineWidth = width;
      context.stroke(line);
    }
    if (wayLine) drawWayLine(signs / Math.hypot(matrix[0], matrix[1]));
    context.restore();
  }

  // All roads with their names, everybody on them, and where the player is and looks.
  function drawWhole(state, { passengers, drop, stalls }, radius) {
    const { player, matrix, toMap } = createWholeView(
      state,
      bounds,
      radius,
      FULL_MAP_ROOM
    );
    drawGround(matrix, radius, 1);
    drawLabels(context, labels, toMap, colours);
    for (const spot of passengers) drawPassenger(toMap(spot), SIZES.passenger);
    for (const stall of stalls) drawStall(toMap(stall), SIZES.stall);
    for (const rival of rivals) drawDot(toMap(rival), SIZES.rival, rival.colour);
    if (drop) drawDrop(toMap(drop), SIZES.drop);
    drawArrow(player, SIZES.arrow, -state.yaw);
  }

  function draw(state, places) {
    const { passengers, drop, way, stalls } = places;
    showWay(way);
    const radius = size / 2;
    context.setTransform(ratio, 0, 0, ratio, radius * ratio, radius * ratio);
    if (isWhole) {
      drawWhole(state, places, radius);
      return;
    }
    const signs = Math.max(SMALLEST_SIGNS, radius / FULL_RADIUS);
    const reach = radius - EDGE_ROOM * signs;
    const { player, matrix, toMap } = createMapView(state, radius);
    const place = (thing) => stickToEdge(toMap(thing), player, reach);
    drawGround(matrix, radius, signs);
    drawPassengers(passengers.map(toMap), player, radius, signs);
    // After the passengers, so that none of them covers it.
    const north = findNorth(state, radius - NORTH_ROOM * signs);
    drawDot(north, SIZES.north * signs, colours.body);
    drawText('N', north, 1.7 * SIZES.north * signs, colours.chalk);

    for (const stall of stalls) drawStall(place(stall), SIZES.stall * signs);
    for (const rival of rivals) drawDot(place(rival), SIZES.rival * signs, rival.colour);
    if (drop) drawDrop(place(drop), SIZES.drop * signs);
    drawArrow(player, SIZES.arrow * signs);
  }

  // Takes the other players, as listed by roomConnection.js and with the colours of rivalColours.js.
  function showRivals(players) {
    rivals = players.map(({ move, colour }) => {
      const { x, z } = unpackMove(move);
      return { x, z, colour };
    });
  }

  canvas.addEventListener('click', () => showWhole(!isWhole));

  // On a touch screen the full map also closes with a touch anywhere beside it. It listens before the buttons
  // for driving do, and they still work.
  function closeFromOutside({ target }) {
    const hasTouch = document.documentElement.classList.contains('has-touch');
    if (isWhole && hasTouch && target !== canvas) showWhole(false);
  }
  window.addEventListener('pointerdown', closeFromOutside, true);

  function showWhole(isOn) {
    isWhole = isOn;
    box.classList.toggle('is-whole', isOn);
  }

  return {
    // Call once the street is built.
    prepare(map) {
      roads = drawRoads(map);
      bounds = getBounds(listRoads(map));
      labels = listLabels(map);
    },
    toggleWhole: () => showWhole(!isWhole),
    showRivals,
    setVisible(isVisible) {
      box.hidden = !isVisible;
      // Not sooner: Safari can run this script before it has the styles, and the map would be black.
      if (isVisible) colours = readColours();
      else showWhole(false);
    },
    // Call every frame with the driving state and the time in seconds. `getPlaces` returns the
    // { passengers, drop, way, stalls } of matchControl.js, and is only asked when there is something to draw.
    update(state, now, getPlaces) {
      if (size === 0 || now - drawnAt < PAUSE) return;
      drawnAt = now;
      draw(state, getPlaces());
    }
  };
}
