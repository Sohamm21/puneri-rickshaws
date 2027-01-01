const SWAP = { duration: 380, easing: 'ease-in-out' };
const FLASH = { duration: 700, easing: 'ease-out' };
const CROWN = 'M2 18V6l5.500 5L12 3l4.500 8L22 6v12Z';

const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// An element with a class and some text or other elements in it.
export function create(tag, className, ...content) {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...content);
  return element;
}

// Changes a text only if it is different, because this happens many times a second.
export function setText(element, text) {
  if (element.textContent !== String(text)) element.textContent = text;
}

// A crown for the best driver, with a `label` for those who cannot see it.
export function createCrown(label = 'Best') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 21');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.classList.add('board-crown');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', CROWN);
  svg.append(path);
  return svg;
}

// Keeps one row in `list` for each item with an `id`, in the order of the items. `createRow` makes an empty one as
// { element, update }, and rows that change places glide there.
export function createRows(list, createRow) {
  const rows = new Map();

  // Puts the rows in the order of `elements`, and moves them from where they were.
  function sort(elements) {
    const { children } = list;
    const isSame = children.length === elements.length;
    if (isSame && elements.every((element, i) => children[i] === element)) return;
    const before = new Map([...children].map((row) => [row, row.offsetTop]));
    list.replaceChildren(...elements);
    if (isCalm()) return;
    for (const element of elements) {
      const moved = (before.get(element) ?? element.offsetTop) - element.offsetTop;
      if (moved === 0) continue;
      // Two rows that pass each other cannot be read through one another.
      const backgroundColor = 'rgb(22 20 15 / 95%)';
      element.animate(
        [
          { transform: `translateY(${moved}px)`, backgroundColor },
          { transform: 'none', backgroundColor }
        ],
        SWAP
      );
    }
  }

  return function show(items) {
    for (const id of rows.keys()) {
      if (!items.some((item) => item.id === id)) rows.delete(id);
    }
    for (const item of items) {
      if (!rows.has(item.id)) rows.set(item.id, createRow());
      rows.get(item.id).update(item);
    }
    sort(items.map(({ id }) => rows.get(id).element));
  };
}

// A row for createRows with a driver of standings.js: the `rank` if there is one, the name and what they made.
export function createPlayerRow() {
  const rank = create('span', 'board-rank');
  const name = create('span', 'board-name');
  const away = create('span', 'board-away', 'Offline');
  const score = create('span', 'board-part');
  const crown = createCrown();
  const element = create('li', 'board-player', rank, crown, name, away, score);
  return {
    element,
    update(player) {
      element.classList.toggle('is-me', player.isMe);
      crown.style.visibility = player.hasCrown ? '' : 'hidden';
      rank.hidden = player.rank === undefined;
      away.hidden = !player.isAway;
      setText(rank, player.rank ?? '');
      setText(name, player.name);
      setText(score, player.score);
    }
  };
}

// The line on top of the board `board`, which says who leads. It lights up once when somebody else does.
export function createHeadline(board) {
  const who = create('span', 'board-who');
  const does = create('span', '');
  const between = create('span', 'board-between');
  const line = create('p', 'board-headline', create('strong', '', who, does), between);
  board.prepend(line);
  let lastLeader = null;

  // `isNew` says that this match has only just been opened, which is no change.
  return function show({ headline, between: gap, leader }, isNew) {
    setText(who, headline[0]);
    setText(does, headline[1] ?? '');
    setText(between, gap);
    if (leader !== lastLeader && leader !== null && !isNew && !isCalm()) {
      line.animate([{ backgroundColor: 'rgb(246 241 228 / 65%)' }, {}], FLASH);
    }
    lastLeader = leader;
  };
}
