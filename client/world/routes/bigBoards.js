import { STREET } from '../../../shared/config.js';
import { box, createInstances, mergeColoured } from '../../geometry.js';
import { pole } from '../street/pole.js';
import { SIGN_ASPECT } from '../street/signs.js';
import { BOARD_COLOUR } from './nameBoards.js';

// The roads that are big enough for a board above the road at both ends, by the width of their tar.
const LEAST_KERB_HALF_WIDTH = 7;
const LEAST_LENGTH = 800;
const BOARD = { y: 5.9, width: 5.2 };
// Metres from where the kerb begins to the post.
const FROM_CORNER = 7;
const POST_FROM_KERB = 0.7;
// From the post to the middle of the board, over the lane of those who drive in.
const ARM = 3.6;

// A big board over the left lane at both ends of each long wide road, for those who turn into it.
export function placeBigBoards({ network }) {
  const isBig = ({ name, kerbHalfWidth, path }) =>
    name && kerbHalfWidth > LEAST_KERB_HALF_WIDTH && path.length > LEAST_LENGTH;
  return network.routes.filter(isBig).flatMap((route) => {
    const { path, kerbs, kerbHalfWidth, name, marathi } = route;
    // Drivers keep left, which is the other side for those who come from the end.
    return [-1, 1].map((side) => {
      const own = kerbs.filter((kerb) => kerb.side === side);
      const along =
        side < 0
          ? Math.min(...own.map(({ from }) => from)) + FROM_CORNER
          : Math.max(...own.map(({ to }) => to)) - FROM_CORNER;
      const { x, z, yaw } = path.at(along, side * (kerbHalfWidth + POST_FROM_KERB - ARM));
      const turned = side < 0 ? yaw : yaw + Math.PI;
      return { name, marathi, colour: BOARD_COLOUR, x, z, yaw: turned, ...BOARD };
    });
  });
}

// The posts that carry the big boards, each with an arm over the road and the sheet behind the board.
export function createBigBoardPosts(boards) {
  const { y, width } = BOARD;
  const height = width / SIGN_ASPECT;
  const top = y + height / 2;
  const model = mergeColoured({ metal: 0x6d7276, sheet: 0x8b9094 }, [
    {
      metal: [
        pole([-ARM, 0, -0.14], [-ARM, top + 0.1, -0.14], 0.15, 0.11),
        ...[-1, 1].map((edge) =>
          pole(
            [-ARM, y + edge * height * 0.3, -0.14],
            [width / 2, y + edge * height * 0.3, -0.14],
            0.06
          )
        )
      ],
      sheet: [box(width + 0.12, height + 0.12, 0.03, 0, y, -0.03)]
    }
  ]);
  return createInstances(
    model,
    boards.map(({ x, z, yaw }) => ({ x, y: STREET.footpathHeight, z, yaw }))
  );
}
