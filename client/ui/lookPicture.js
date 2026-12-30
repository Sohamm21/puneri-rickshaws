import { getSwatches } from '../garage/paints.js';

// Small flat drawings of the auto and the bike from the side, in the paint of a look and with one mark of its own idea.
// All are drawn in a box of 64 by 40.

const TYRE = '#1f2022';
const RIM = '#9aa0a3';
const GLASS = '#86a5b1';
const RUST = '#96502a';
const SHIRT = '#34445c';
const TROUSERS = '#4c607d';
const LEATHER = '#6b3f22';
const SACK = '#a08a5c';

// A wheel from the side. A `cover` hides its rim.
const drawWheel = ({ x, y, radius, cover }) =>
  `<circle cx="${x}" cy="${y}" r="${radius}" fill="${TYRE}"/><circle cx="${x}" cy="${y}" r="${radius * (cover ? 0.7 : 0.45)}" fill="${cover ?? RIM}"/>`;

// Dots of one size at [x, y] places.
const drawDots = (colour, radius, ...places) =>
  places
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${colour}"/>`)
    .join('');

// A line with round ends through [x, y] points: a fork, an exhaust, or a limb of the rider.
const drawLine = (colour, width, ...points) =>
  `<path fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="M${points.map((point) => point.join(' ')).join('L')}"/>`;

const AUTO_WHEELS = [
  { x: 14, y: 34, radius: 5.5 },
  { x: 53, y: 34, radius: 5.5 }
];
// The parts of every auto, with the front on the right. A look can have its own `roof`, `tub` or `front` instead, and
// `extras` for what stands on it or hangs from it.
const AUTO_PARTS = {
  roof: 'M5 23V12Q5 5 12 5H43Q48 5 50 9L57 23H53L47 10H42V23H39V10H22V23Z',
  tub: 'M4 22H24V29H39V32H4Z',
  front: 'M39 22H54Q61 23 61 31V32H39Z',
  wheels: AUTO_WHEELS,
  // Which of the three colours the roof and the bumper have.
  roofPaint: 'main',
  bumperPaint: 'second',
  extras: () => ''
};
// What differs from these parts, by the id of the look.
const AUTOS = {
  classic: {},
  // Closed nose, covers on the wheels and a panel for the sun.
  electric: {
    front: 'M39 22H55Q62 25 62 32H39Z',
    wheels: AUTO_WHEELS.map((wheel) => ({ ...wheel, cover: '#e3e8e4' })),
    extras: ({ detail }) => `<path fill="${detail}" d="M13 2.500H39L40 5H12Z"/>`
  },
  // A heap of flowers on a carrier.
  wedding: {
    extras: ({ second }) =>
      drawDots('#ee8a12', 2, [10, 3.5], [14, 2.5], [18, 3], [22, 3.5]) +
      drawDots(second, 1.6, [12, 3.5], [16, 3.5], [20, 2.5]) +
      drawLine(TYRE, 1, [7, 5], [25, 5])
  },
  // Lower at the back, with a visor and jasmine round the roof.
  night: {
    roof: 'M5 23V15Q5 9 12 8L43 5Q48 5 50 9L57 23H53L47 10H42V23H39V11H22V23Z',
    bumperPaint: 'main',
    extras: ({ main, second, detail }) =>
      `<path fill="${main}" d="M47 5 54.500 9 50 9.800Z"/>` +
      drawDots(
        second,
        1.4,
        ...Array.from({ length: 13 }, (_, i) => [8 + i * 3.4, 10.4 - i * 0.25])
      ) +
      drawDots(detail, 1.4, [57, 29])
  },
  // Higher in the middle, with ribs and a large mudguard.
  royal: {
    roof: 'M5 23V13Q6 6 14 4 28-1 42 4 48 5 50 9L57 23H53L47 10H42V23H39V10H22V23Z',
    roofPaint: 'second',
    bumperPaint: 'detail',
    extras: ({ main, detail }) =>
      `<path fill="none" stroke="${detail}" stroke-width="1.200" d="M14 4V11M20 2.500V11M27 1.800V11M34 2.500V11M41 4V11"/>
      <path fill="${main}" d="M44 33Q46 25 53 25 60 25 62 33Z"/>`
  },
  // A roof that sags below a spare tyre and a bundle.
  old: {
    roof: 'M5 23V12Q6 6 12 6 20 9 28 7.500T43 6Q48 5 50 9L57 23H53L47 10H42V23H39V11H22V23Z',
    extras: () =>
      `<rect x="11" y="3.500" width="13" height="4" rx="2" fill="${TYRE}"/>
      <path fill="${SACK}" d="M27 7.500Q26 2 32 2.500 38 2 38 7Z"/>` +
      drawLine('#5b4a35', 0.8, [32, 2.5], [32, 7])
  }
};

const getAutoParts = (lookId) => ({ ...AUTO_PARTS, ...AUTOS[lookId] });

// Hood, windscreen, tub with the seat behind the door, bumper line and lamp.
function drawAuto(colours, lookId) {
  const { roof, tub, front, roofPaint, bumperPaint, extras } = getAutoParts(lookId);
  const { main, detail } = colours;
  return `
    <path fill="${GLASS}" d="M41 9H47L53 22H41Z"/>
    <path fill="${TYRE}" d="M22 17H29V28H22Z"/>
    <path fill="${colours[roofPaint]}" d="${roof}"/>
    <path fill="${main}" d="${tub}${front}"/>
    <path fill="${colours[bumperPaint]}" d="M3 30H62V33.500H3Z"/>
    <path fill="${detail}" d="M52 24H58V27H52Z"/>${extras(colours)}`;
}

// Somebody on a bike, from the places of the body. The helmet belongs to the look.
function drawRider({ head, shoulder, hand, hip, knee, foot }, helmet) {
  const [x, y] = head;
  return `
    ${drawLine(SHIRT, 6.5, hip, shoulder)}
    ${drawLine(TROUSERS, 4.5, hip, knee, foot)}
    ${drawLine(SHIRT, 3, shoulder, hand)}
    <circle cx="${x}" cy="${y}" r="4.800" fill="${helmet}"/>
    <path fill="${TYRE}" d="M${x + 1} ${y - 1.5}H${x + 4.8}V${y + 1.5}H${x + 1}Z"/>`;
}

const ENGINE = `<path fill="#5d6468" d="M25 24H39L37 33H27Z"/>`;

// The body of each bike, with the front on the right, and how its rider sits. The looks are different machines.
const BIKES = {
  // Everyday bike with a cowl round the lamp.
  classic: {
    rider: {
      head: [31, 5],
      shoulder: [29, 12],
      hand: [42, 16],
      hip: [22, 18],
      knee: [33, 23],
      foot: [30, 32]
    },
    wheels: [
      { x: 13, y: 32, radius: 7 },
      { x: 52, y: 32, radius: 7 }
    ],
    draw: ({ main, second }) => `
      ${drawLine(RIM, 2, [46, 16], [52, 32])}${ENGINE}
      <path fill="${TYRE}" d="M9 19H31V22H11Z"/>
      <path fill="${second}" d="M12 21H28L25 27H17Z"/>
      <path fill="${main}" d="M27 25V20Q30 16 38 17L45 19 40 26ZM41 12 47 11 51 19 44 21Z"/>`
  },
  // Scooter with a flat floor and small wheels.
  electric: {
    rider: {
      head: [26, 5],
      shoulder: [24, 11],
      hand: [44, 14],
      hip: [21, 17],
      knee: [35, 20],
      foot: [38, 29]
    },
    wheels: [
      { x: 13, y: 34, radius: 5 },
      { x: 53, y: 34, radius: 5 }
    ],
    draw: ({ main, second }) => `
      
      ${drawLine(TYRE, 2, [47, 14], [43, 12])}
      <path fill="${TYRE}" d="M8 18H29V21H8Z"/>
      <path fill="${main}" d="M5 30Q5 20 13 20H28L31 31H20Q18 27 13 27 8 27 7 31Z"/>
      <path fill="${second}" d="M28 30H46V33H28Z"/>
      <path fill="${main}" d="M43 33 45 12H50L54 25Q59 26 59 31H54L48 33Z"/>`
  },
  // Naked bike for the city: a high tail, a big tank and a short nose.
  college: {
    rider: {
      head: [35, 5],
      shoulder: [31, 11],
      hand: [44, 15],
      hip: [21, 15],
      knee: [33, 21],
      foot: [26, 30]
    },
    wheels: [
      { x: 13, y: 32, radius: 7 },
      { x: 52, y: 32, radius: 7 }
    ],
    draw: ({ main, second }) => `
      ${drawLine(RIM, 2.4, [45, 16], [52, 32])}${ENGINE}
      <path fill="${TYRE}" d="M12 14 28 18V21L16 18Z"/>
      <path fill="${main}" d="M5 12 24 19 23 24 15 20ZM26 23Q26 14 40 15L44 19 37 27H28ZM44 12 49 11 51 17 45 18Z"/>
      <path fill="${second}" d="M25 30H40L36 35H28Z"/>`
  },
  // Café racer: low bars, a hump behind the seat and a bare round lamp.
  night: {
    rider: {
      head: [39, 7],
      shoulder: [33, 12],
      hand: [45, 18],
      hip: [20, 16],
      knee: [32, 23],
      foot: [22, 30]
    },
    wheels: [
      { x: 13, y: 32, radius: 7 },
      { x: 52, y: 32, radius: 7 }
    ],
    draw: ({ main }) => `
      ${drawLine(RIM, 2, [45, 15], [52, 32])}${ENGINE}
      <path fill="${LEATHER}" d="M13 18H28V21H13Z"/>
      <path fill="${main}" d="M6 18Q6 12 11 13L16 18 24 21V23H12Z"/>
      <path fill="${main}" d="M24 23V20Q28 16 42 17L43 20 37 25H25Z"/>
      <circle cx="49" cy="16" r="3.200" fill="${RIM}"/>`
  },
  // Cruiser: low, with a tank like a drop, a saddle for each and high bars.
  royal: {
    rider: {
      head: [24, 5],
      shoulder: [22, 12],
      hand: [39, 13],
      hip: [19, 21],
      knee: [32, 24],
      foot: [32, 33]
    },
    wheels: [
      { x: 13, y: 32, radius: 7 },
      { x: 52, y: 32, radius: 7 }
    ],
    draw: ({ main, second }) => `
      
      ${drawLine(RIM, 2.4, [43, 16], [52, 32])}${drawLine(TYRE, 1.8, [43, 17], [39, 12])}${ENGINE}
      ${drawLine(second, 2.4, [30, 33], [24, 35], [7, 35])}
      <path fill="${main}" d="M4 29Q6 22 14 23L25 25V28H14Q9 28 7 31ZM25 24Q31 15 41 16 46 18 42 21 35 25 25 25ZM45 25Q54 21 60 29L57 28Q52 24 46 27Z"/>
      ${drawLine(TYRE, 3.4, [8, 20], [13, 20.5])}${drawLine(TYRE, 3.6, [17, 23], [24, 23])}
      <circle cx="46" cy="17" r="2.600" fill="${second}"/>`
  },
  // Old commuter: all corners, with a rolled sack on the carrier and a square lamp.
  old: {
    rider: {
      head: [29, 5],
      shoulder: [27, 12],
      hand: [42, 15],
      hip: [22, 18],
      knee: [33, 23],
      foot: [31, 32]
    },
    wheels: [
      { x: 13, y: 32, radius: 7 },
      { x: 52, y: 32, radius: 7 }
    ],
    draw: ({ main, second }) => `
      ${drawLine(RIM, 2, [46, 16], [52, 32])}${ENGINE}
      ${drawLine('#6b6055', 1.6, [2, 17], [13, 17], [13, 22])}${drawLine('#6b6055', 1.6, [4, 17], [8, 23])}
      ${drawLine(SACK, 5, [4, 13.5], [10, 13.5])}
      ${drawLine(RIM, 1.6, [41, 23], [44, 31], [39, 33])}
      <path fill="${TYRE}" d="M12 18H28V21H12Z"/>
      <path fill="${second}" d="M9 21H26V27H13Z"/>
      <path fill="${main}" d="M26 17H41V25H26ZM43 11H49V18H43Z"/>`
  }
};

// The bike of a look with its rider. The knee is in front of the tank.
function drawBike(colours, lookId) {
  const { draw, rider } = BIKES[lookId];
  return draw(colours) + drawRider(rider, colours.detail);
}

// Five petals round a middle.
function drawFlower(x, y, size) {
  const petals = Array.from({ length: 5 }, (_, i) => {
    const turn = i * 72;
    return `<ellipse cx="${x}" cy="${y - size * 0.6}" rx="${size * 0.36}" ry="${size * 0.55}" fill="#fff" transform="rotate(${turn} ${x} ${y})"/>`;
  });
  return `${petals.join('')}<circle cx="${x}" cy="${y}" r="${size * 0.28}" fill="#f2b21a"/>`;
}

// Marigolds on a cord that hangs down between the two ends of the roof.
const drawGarland = () =>
  Array.from({ length: 10 }, (_, i) => {
    const down = Math.abs(Math.sin((i * Math.PI) / 4.5)) * 4;
    const colour = i % 3 === 1 ? '#b3202c' : '#ee8a12';
    return `<circle cx="${7 + i * 4.3}" cy="${8 + down}" r="2.200" fill="${colour}"/>`;
  }).join('');

// The mark of each look, in the boxes above.
const MARKS = {
  auto: {
    classic: () => '',
    electric: ({ second }) =>
      `<path fill="${second}" d="M15 9 9 18H13L11 25 18 15H14Z"/>`,
    wedding: drawGarland,
    night: () => drawFlower(13, 15, 5.5),
    royal: ({ detail }) =>
      `<path fill="${detail}" d="M5 11H50L51 13H5ZM5 13 8 16 11 13 14 16 17 13 20 16 22 13ZM4 27H24V29H4ZM39 27H60V29H39Z"/>`,
    old: ({ detail }) =>
      `<path fill="${RUST}" d="M5 15 10 13 13 17 10 21 5 20ZM43 24 49 23 50 28 45 29Z"/><path fill="${detail}" d="M10 23H21V29H10Z"/>`
  },
  bike: {
    classic: () => '',
    electric: ({ second }) =>
      `<path fill="${second}" d="M16 20 11 26H14L13 30 19 24H16Z"/>`,
    college: ({ second }) =>
      `<path fill="${second}" d="M37 15H39.500L37 26.500H34.500ZM41 15.500 43 17.500 40 23.500 39 25Z"/>`,
    night: () => drawFlower(37, 20.5, 3.6),
    royal: ({ second }) =>
      `<path fill="${second}" d="M27 22.500Q34 21 43 19L42 21Q35 25 26 24.500Z"/>`,
    old: () =>
      `<path fill="${RUST}" d="M36 17 41 17V22L38 21ZM13 22 18 21 19 25 15 26Z"/>`
  }
};

// The layers of a look: its `body` as the inside of an SVG and its `wheels` as { x, y, radius }. The wheels of an auto are
// in front of the body, those of a bike behind it.
function describeLook(vehicle, lookId) {
  const colours = getSwatches(vehicle, lookId);
  const mark = MARKS[vehicle][lookId](colours);
  return vehicle === 'auto'
    ? { body: drawAuto(colours, lookId) + mark, wheels: getAutoParts(lookId).wheels }
    : { body: drawBike(colours, lookId) + mark, wheels: BIKES[lookId].wheels };
}

const wrap = (className, content) =>
  `<svg class="${className}" viewBox="0 0 64 40" aria-hidden="true">${content}</svg>`;

// The picture of one look as the text of an SVG. `vehicle` is 'auto' or 'bike', and `lookId` one of shared/looks.js.
export function drawLook(vehicle, lookId) {
  const { body, wheels } = describeLook(vehicle, lookId);
  const round = wheels.map(drawWheel).join('');
  return wrap('look-picture', vehicle === 'auto' ? body + round : round + body);
}

// A wheel in a box of its own, with spokes, so that it can be seen turning.
function drawTurningWheel({ x, y, radius, cover }) {
  const box = `left:${((x - radius) / 64) * 100}%;top:${((y - radius) / 40) * 100}%;width:${((radius * 2) / 64) * 100}%`;
  return `<svg class="loader-wheel" style="${box}" viewBox="-10 -10 20 20" aria-hidden="true"><circle r="10" fill="${TYRE}"/><circle r="${cover ? 7 : 6}" fill="${cover ?? RIM}"/><path stroke="${TYRE}" stroke-width="1.800" d="M0-6V6M-5.200-3 5.200 3M-5.200 3 5.200-3"/></svg>`;
}

// The same picture for the time of loading, as HTML. Its body and wheels are elements of their own, because a browser
// only keeps whole elements moving while it is busy with the 3D.
export function drawLoader(vehicle, lookId) {
  const { body, wheels } = describeLook(vehicle, lookId);
  const bodyLayer = wrap('loader-body', body);
  const wheelLayers = wheels.map(drawTurningWheel).join('');
  const layers = vehicle === 'auto' ? bodyLayer + wheelLayers : wheelLayers + bodyLayer;
  return `${layers}<div class="loader-road"><div></div></div>`;
}
