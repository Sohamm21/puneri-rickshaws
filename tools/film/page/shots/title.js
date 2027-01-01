import { easeBetween } from '../../../../shared/math.js';

const MIDDLE = 540;
// The number plate of the landing page (client/ui/landing.css), in the pixels of the full picture.
const PLATE = {
  top: 330,
  width: 760,
  nameHeight: 300,
  lineHeight: 190,
  edge: 16,
  corner: 42
};
const COLOURS = { yellow: '#ffc52e', ink: '#1a0b16', white: '#ffffff', chalk: '#f6f1e4' };
const SIGN_FONT = 'Haettenschweiler, Impact, "Arial Narrow", sans-serif';
const TILT = (-3 * Math.PI) / 180;

function fillBox(context, colour, box, corners) {
  context.fillStyle = colour;
  context.beginPath();
  context.roundRect(...box, corners);
  context.fill();
}

function paintScrew(context, x, y) {
  for (const [colour, radius] of [
    [COLOURS.ink, 17],
    ['#d9d4d8', 7]
  ]) {
    context.fillStyle = colour;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
}

// The plate with its name, and the line below it on its black strip as far as `line` says, from 0 to 1.
function paintPlate(context, line) {
  const { width, nameHeight, lineHeight, edge, corner } = PLATE;
  const left = -width / 2;
  context.shadowColor = 'rgba(26, 11, 22, 0.55)';
  context.shadowBlur = 50;
  context.shadowOffsetY = 18;
  fillBox(context, COLOURS.ink, [left, 0, width, nameHeight + lineHeight], corner);
  context.shadowColor = 'transparent';
  const inside = corner - edge;
  const white = [left + edge, edge, width - edge * 2, nameHeight - edge];
  fillBox(context, COLOURS.white, white, [inside, inside, 0, 0]);
  paintScrew(context, left + 62, edge + (nameHeight - edge) / 2);
  paintScrew(context, -left - 62, edge + (nameHeight - edge) / 2);
  context.fillStyle = COLOURS.ink;
  context.font = `400 236px ${SIGN_FONT}`;
  context.letterSpacing = '6px';
  context.fillText('MH 12', 6, edge + nameHeight / 2 + 6);
  context.letterSpacing = '0px';
  context.globalAlpha *= line;
  context.fillStyle = COLOURS.yellow;
  context.font = '700 142px Khand, "Nirmala UI", sans-serif';
  context.fillText('आम्ही बाराचे', 0, nameHeight + lineHeight / 2 + 8);
}

// The name of the game, the line below it, and then the address. `time` is the second of the shot.
export function paintTitle(context, time) {
  const [name, line, address] = [0.2, 0.62, 1.1].map((start) =>
    easeBetween(start, start + 0.28, time)
  );
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  // A soft dark patch behind it, so that it can be read over lit windows.
  const shade = context.createRadialGradient(MIDDLE, 640, 60, MIDDLE, 640, 800);
  shade.addColorStop(0, `rgba(10, 10, 18, ${0.5 * name})`);
  shade.addColorStop(1, 'rgba(10, 10, 18, 0)');
  context.fillStyle = shade;
  context.fillRect(0, 0, 1080, 1500);

  context.save();
  context.globalAlpha = name;
  context.translate(MIDDLE, PLATE.top);
  context.rotate(TILT);
  paintPlate(context, line);
  context.restore();

  context.save();
  context.globalAlpha = address;
  context.fillStyle = COLOURS.chalk;
  context.shadowColor = 'rgba(10, 10, 18, 0.8)';
  context.shadowBlur = 18;
  context.font = '500 116px Teko, sans-serif';
  context.letterSpacing = '3px';
  context.fillText('mh12.bhatakgo.com', MIDDLE, 935);
  context.restore();
}
