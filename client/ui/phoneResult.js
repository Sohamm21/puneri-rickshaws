import { createAward } from './awardList.js';
import { create, createCrown } from './boardParts.js';
import { summarizeResult } from './resultSummary.js';

const find = (id) => document.getElementById(id);

// The drawn auto or bike of a team, in its colour.
function createIcon(team) {
  const icon = create('span', 'board-icon');
  icon.dataset.team = team;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

// A team with how far it got, as a bar.
function createTeamBar({ id, name, percent, filled, isLeader }) {
  const bar = create('span', '');
  bar.style.width = `${filled * 100}%`;
  const row = create(
    'li',
    isLeader ? 'phone-team is-winner' : 'phone-team',
    createIcon(id),
    create('span', '', name),
    create('strong', '', percent),
    create('span', 'phone-bar', bar)
  );
  row.dataset.team = id;
  return row;
}

// What the player made, such as the money, with its label.
const createFact = ({ label, value }) =>
  create('div', '', create('dt', '', label), create('dd', '', value));

// One of the best players, with a place or the icon of the team.
function createBest({ team, rank, name, score, isMe, hasCrown }) {
  return create(
    'li',
    isMe ? 'is-me' : '',
    team ? createIcon(team) : create('span', 'phone-rank', rank),
    create('span', 'phone-name', name),
    ...(hasCrown ? [createCrown()] : []),
    create('span', 'phone-score', score)
  );
}

// Everybody of a team, or of the match, each with their award of awardList.js.
function createGroup({ team, title, players }, awards) {
  const table = create('table', 'phone-group');
  const head = table.createTHead().insertRow();
  for (const text of [title, 'Money', 'Trips']) {
    const cell = create('th', '', text);
    cell.scope = 'col';
    head.append(cell);
  }
  if (team) {
    table.dataset.team = team;
    head.firstChild.prepend(createIcon(team));
  }
  const body = table.createTBody();
  for (const { id, name, money, trips, isMe } of players) {
    const who = create('div', 'phone-who', create('span', 'phone-name', name));
    if (awards.has(id)) who.append(createAward(awards.get(id)));
    const cell = create('th', '', who);
    cell.scope = 'row';
    body.append(
      create(
        'tr',
        isMe ? 'is-me' : '',
        cell,
        create('td', '', money),
        create('td', '', trips)
      )
    );
  }
  return table;
}

// The end of a match on a phone: one thing at a glance after another, and everybody on a second page.
export function createPhoneResult({ onAgain, onLeave }) {
  const screen = find('phone-result');
  const pages = { summary: find('phone-summary'), everybody: find('phone-everybody') };
  const goalBar = find('phone-goal');
  const againButton = find('phone-again');
  const openButton = find('phone-open-everybody');
  const closeButton = find('phone-close');

  function showPage(name) {
    for (const [id, page] of Object.entries(pages)) page.hidden = id !== name;
  }
  function close() {
    showPage('summary');
    openButton.focus();
  }

  againButton.addEventListener('click', onAgain);
  find('phone-leave').addEventListener('click', onLeave);
  closeButton.addEventListener('click', close);
  openButton.addEventListener('click', () => {
    showPage('everybody');
    closeButton.focus();
  });
  pages.everybody.addEventListener('keydown', ({ code }) => {
    if (code === 'Escape') close();
  });

  return {
    setVisible(isVisible) {
      if (isVisible && screen.hidden) showPage('summary');
      screen.hidden = !isVisible;
    },
    // Shows the same as the result screen, with its joke as `line`. `goalResult` is that of goalLines.js, and `awards`
    // are those of awardList.js.
    show(players, myId, { teams = null, goalResult = null, line, awards }) {
      const result = summarizeResult(players, teams, myId, goalResult);
      screen.dataset.winner = result.winner ?? '';
      screen.classList.toggle('is-alone', result.groups.length === 0);
      screen.classList.toggle('is-missed', goalResult?.isReached === false);
      goalBar.hidden = !goalResult;
      goalBar.firstElementChild.style.width = `${(goalResult?.filled ?? 0) * 100}%`;
      find('phone-title').textContent = result.title;
      find('phone-outcome').textContent = result.outcome;
      find('phone-teams').replaceChildren(...result.teams.map(createTeamBar));
      find('phone-place').textContent = result.place;
      find('phone-facts').replaceChildren(...result.facts.map(createFact));
      find('phone-best').replaceChildren(...result.best.map(createBest));
      const award = awards.get(myId);
      find('phone-award').replaceChildren(
        ...(award ? ['Your award: ', createAward(award)] : [])
      );
      find('phone-line').textContent = line;
      find('phone-groups').replaceChildren(
        ...result.groups.map((group) => createGroup(group, awards))
      );
      openButton.hidden = result.groups.length === 0;
    },
    // Says who can go on. `room` is as in roomConnection.js, or null alone, and `host` is the player who can.
    showRoom(room, isHost, host) {
      againButton.hidden = !isHost;
      againButton.disabled = Boolean(room?.isReconnecting);
      againButton.textContent = room ? 'Back to lobby' : 'Play again';
      find('phone-leave').textContent = room ? 'Leave' : 'Menu';
      find('phone-status').textContent = room?.isReconnecting
        ? 'Connection lost. Getting you back…'
        : isHost
          ? ''
          : `Waiting for ${host?.name ?? 'the host'}…`;
    }
  };
}
