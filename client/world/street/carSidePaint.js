import { lerp } from '../../../shared/math.js';
import {
  BLACK,
  CHROME,
  PLASTIC,
  RUBBER,
  dirtyBottom,
  drawGap,
  drawGlass,
  drawOpening,
  shadeLedge
} from './carPaints.js';
import { circle, clip, line, polygon, rectangle } from './paintBoard.js';

// The side windows start here, just behind the front post, and never reach the rear corner.
const FIRST_COLUMN = 1.03;
const LAST_COLUMN = 1.95;
const GLASS_ROWS = 5;
const POST_HALF_WIDTH = 0.04;
const HANDLE = { width: 0.17, height: 0.042, belowWindow: 0.115 };

// Where the doors begin and end, as metres along the car, which carFittings.js puts the handles by.
export function getDoorEdges({ axles, wheelRadius, sideGlass }) {
  return {
    front: axles[0] + wheelRadius + 0.13,
    post: sideGlass.post,
    rear: axles[1] - (wheelRadius + 0.05) * 0.55
  };
}

// Middle of the handles of the front and the rear door, as [z, y].
export function getHandlePlaces(shape) {
  const { post, rear } = getDoorEdges(shape);
  const y = shape.belt - HANDLE.belowWindow;
  return [
    [post - 0.14, y],
    [rear - 0.06, y + 0.012]
  ];
}

// The front and the rear edge of the side windows at every height, as [y, front, rear].
function listGlassEdges(surface, { belt, glassTop, sideGlass }) {
  return Array.from({ length: GLASS_ROWS + 1 }, (_, i) => {
    const share = i / GLASS_ROWS;
    const y = lerp(belt, glassTop, share);
    const last = surface.getPoint(LAST_COLUMN, y)[2];
    const rear = lerp(sideGlass.rearBottom, sideGlass.rearTop, share ** 1.6);
    return [y, surface.getPoint(FIRST_COLUMN, y)[2], Math.min(rear, last)];
  });
}

// Windows with a black post between the doors, and head rests behind the glass.
function drawWindows(area, surface, shape) {
  const { sideGlass, belt } = shape;
  const edges = listGlassEdges(surface, shape);
  const outline = [
    ...edges.map(([y, front]) => [front, y]),
    ...edges.toReversed().map(([y, , rear]) => [rear, y])
  ];
  const { post } = sideGlass;
  const [, , rear] = edges[0];
  drawGlass(area, outline, {
    radius: 0.03,
    border: 0.02,
    addInside(pane) {
      for (const z of [post - 0.24, post + 0.62]) {
        const seat = polygon(
          [
            [z - 0.02, belt],
            [z + 0.2, belt],
            [z + 0.22, belt + 0.12],
            [z + 0.17, belt + 0.24],
            [z + 0.06, belt + 0.24],
            [z + 0.03, belt + 0.12]
          ],
          0.04
        );
        area.paint(clip(seat, pane), { colour: BLACK, roughness: 0.05, opacity: 0.75 });
      }
      // The small fixed pane at the back of the rear door.
      const bar = [
        [rear - 0.28, belt],
        [rear - 0.25, shape.glassTop]
      ];
      area.paint(clip(line(bar, 0.022), pane), RUBBER);
    }
  });
  const [bottom, top] = [belt + 0.012, shape.glassTop - 0.012];
  area.paint(
    polygon([
      [post - POST_HALF_WIDTH, bottom],
      [post + POST_HALF_WIDTH, bottom],
      [post + POST_HALF_WIDTH * 0.8, top],
      [post - POST_HALF_WIDTH * 0.8, top]
    ]),
    { ...RUBBER, roughness: 0.25, rise: 0.003 }
  );
  drawGap(area, [
    [post, bottom],
    [post, top]
  ]);
  const [, front] = edges[0];
  // The black corner that the mirror sits on.
  area.paint(
    polygon([
      [front + 0.01, belt + 0.004],
      [front + 0.17, belt + 0.004],
      [front + 0.17, belt + 0.12]
    ]),
    { ...RUBBER, rise: 0.003 }
  );
  area.paint(
    line(
      [
        [front, belt - 0.006],
        [rear, belt - 0.006]
      ],
      0.018
    ),
    { ...(shape.sides.chrome ? CHROME : RUBBER), rise: 0.005 }
  );
  // The gap between the doors and the roof.
  drawGap(
    area,
    edges
      .filter(([y]) => y > belt + 0.05)
      .map(([y, z]) => [z - 0.035, y + 0.012])
      .concat(
        edges
          .at(-1)
          .slice(2)
          .map((z) => [z + 0.02, shape.glassTop + 0.028])
      )
  );
}

// The gaps round all four doors.
function drawDoors(area, shape) {
  const { belt, sill, axles, wheelRadius } = shape;
  const { front, post, rear } = getDoorEdges(shape);
  const bottom = sill + 0.085;
  const arch = wheelRadius + 0.13;
  const top = belt - 0.012;
  drawGap(area, [
    [front - 0.05, top],
    [front - 0.012, top - 0.1],
    [front, top - 0.3],
    [front, bottom + 0.05],
    [front + 0.012, bottom + 0.012],
    [front + 0.05, bottom],
    [post - 0.01, bottom],
    [post + 0.01, bottom]
  ]);
  drawGap(area, [
    [post, top],
    [post, bottom]
  ]);
  // The rear door leaves room for the wheel.
  const roundWheel = [2.45, 2.65, 2.85, 3.05].map((angle) => [
    axles[1] + Math.cos(angle) * arch,
    wheelRadius + Math.sin(angle) * arch
  ]);
  drawGap(area, [
    [shape.sideGlass.rearBottom - 0.05, top],
    [rear + 0.1, top - 0.1],
    [rear + 0.045, roundWheel[0][1] + 0.09],
    ...roundWheel,
    [axles[1] - arch - 0.02, bottom + 0.02],
    [axles[1] - arch - 0.05, bottom],
    [post, bottom]
  ]);
}

// Hollows that a hand reaches into, with the handle across them.
function drawHandles(area, shape) {
  for (const [z, y] of getHandlePlaces(shape)) {
    const { width, height } = HANDLE;
    area.paint(
      rectangle(z - width / 2, y - height / 2, z + width / 2, y + height / 2, 0.02),
      { colour: [0, 0, 0], paintLeft: 0.72, rise: -0.009, bevel: 0.016 }
    );
    area.paint(
      line(
        [
          [z - width / 2 + 0.012, y],
          [z + width / 2 - 0.012, y]
        ],
        0.017
      ),
      { colour: [0, 0, 0], paintLeft: 1, rise: 0.012, bevel: 0.006 }
    );
  }
}

// Paints one side of a car, which both of its sides use.
export function paintSide(area, { shape, surface, relief, front, rear }) {
  const { axles, wheelRadius, sill, belt, sides, cladding } = shape;
  area.shape(relief.getSide);
  dirtyBottom(area, sill);
  const arch = wheelRadius + 0.05;
  // The black lower parts of the bumpers go on round the corners.
  for (const [end, axle, { lowerCorner }] of [
    [-2.2, axles[0], front],
    [2.2, axles[1], rear]
  ]) {
    if (!lowerCorner) continue;
    const outline = [
      [end, 0],
      [axle, 0],
      [axle, lowerCorner],
      [end, lowerCorner]
    ];
    drawOpening(area, { outline, radius: 0, style: 'plain' });
  }
  if (cladding) {
    const [from, to] = [axles[0] + arch, axles[1] - arch];
    area.paint(rectangle(from - 0.05, 0.1, to + 0.05, cladding, 0.01), {
      ...PLASTIC,
      rise: 0.008,
      bevel: 0.01
    });
    for (const z of axles) {
      area.paint(circle(z, wheelRadius, arch + 0.055), {
        ...PLASTIC,
        rise: 0.008,
        bevel: 0.012
      });
    }
  } else {
    area.paint(rectangle(-1.95, 0.1, 1.95, sill + 0.032), PLASTIC);
  }
  drawDoors(area, shape);
  drawWindows(area, surface, shape);
  drawHandles(area, shape);
  if (sides.strip) {
    const { front: from, rear: to } = getDoorEdges(shape);
    area.paint(
      line(
        [
          [from + 0.03, sides.strip],
          [to - 0.1, sides.strip]
        ],
        0.034
      ),
      {
        ...PLASTIC,
        rise: 0.008,
        bevel: 0.008
      }
    );
  }
  // The flap over the fuel cap.
  const flap = circle(axles[1] + 0.04, belt - 0.15, 0.068);
  drawGap(
    area,
    Array.from({ length: 25 }, (_, i) => {
      const angle = (i / 24) * Math.PI * 2;
      return [
        (flap.bounds[0] + flap.bounds[2]) / 2 + Math.cos(angle) * 0.07,
        (flap.bounds[1] + flap.bounds[3]) / 2 + Math.sin(angle) * 0.062
      ];
    }),
    0.0045
  );
  // Where both bumpers meet the wings.
  const rearEdge = axles[1] + arch * 0.86;
  drawGap(area, [
    [rearEdge, rear.bumperTop - 0.055],
    [rearEdge + 0.14, rear.bumperTop + 0.002],
    [1.95, rear.bumperTop + 0.002]
  ]);
  shadeLedge(area, rear.bumperTop, rearEdge + 0.12, 1.95);
  const frontEdge = axles[0] - arch * 0.8;
  const lampBottom = Math.min(...front.lamps.headLamp.outline.map(([, y]) => y));
  drawGap(area, [
    [frontEdge, wheelRadius + arch * 0.62],
    [frontEdge - 0.08, lampBottom + 0.09],
    [frontEdge - 0.16, lampBottom + 0.13]
  ]);
  // The dark inside of the wheel arches, for cars too far away to have real ones.
  for (const z of axles) {
    area.paint(circle(z, wheelRadius, arch), { ...RUBBER, roughness: 0.9 });
  }
}
