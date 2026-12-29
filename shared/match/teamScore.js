import { TEAMS } from '../config.js';

const { perMember, closeLeft } = TEAMS;
// What a driver of each team adds to its score.
const COUNTS = { auto: ({ money }) => money, bike: ({ trips }) => trips };
const VEHICLES = Object.keys(COUNTS);
// How far a team is on the way to its target, where 1 is there. Equal shares of different targets are exactly equal.
const getShare = ({ done, target }) => (target > 0 ? done / target : 0);

// The score of both teams in one match, by what they drive. `players` are { id, vehicle }. A driver is
// { id, money, trips }, as in match.js.
export function createTeamScore(players) {
  const vehicles = new Map(players.map(({ id, vehicle }) => [id, vehicle]));
  const teams = Object.fromEntries(
    VEHICLES.map((vehicle) => {
      const members = players.filter((player) => player.vehicle === vehicle).length;
      const target = members * perMember[vehicle];
      return [vehicle, { members, done: 0, target, gone: null, isClose: false }];
    })
  );
  let result = null;

  // Who has won now, as { winner, reason }, or null if the match goes on.
  function judge(isTimeOver) {
    const isGone = (vehicle) => teams[vehicle].members === 0;
    const left = VEHICLES.filter((vehicle) => !isGone(vehicle));
    if (left.length === 1) return { winner: left[0], reason: 'gone' };
    if (left.length === 0) return { winner: null, reason: 'gone' };
    const isThere = VEHICLES.some((name) => teams[name].done >= teams[name].target);
    if (!isThere && !isTimeOver) return null;
    const [auto, bike] = [teams.auto, teams.bike].map(getShare);
    const winner = auto === bike ? null : auto > bike ? 'auto' : 'bike';
    return { winner, reason: isThere ? 'target' : 'time' };
  }

  // Counts what the `drivers` have now. Call once per step, after all of them have been paid, so that both
  // teams can get there together. Returns the teams that have just come close to winning.
  function update(drivers, isTimeOver) {
    if (result) return [];
    for (const vehicle of VEHICLES) {
      const team = teams[vehicle];
      const members = drivers.filter(({ id }) => vehicles.get(id) === vehicle);
      const count = COUNTS[vehicle];
      team.done =
        members.reduce((sum, driver) => sum + count(driver), 0) +
        (team.gone ? count(team.gone) : 0);
    }
    result = judge(isTimeOver);
    if (result) return [];
    const isNewlyClose = (vehicle) => {
      const { done, target, isClose } = teams[vehicle];
      return !isClose && target - done <= closeLeft[vehicle];
    };
    const close = VEHICLES.filter(isNewlyClose);
    for (const vehicle of close) teams[vehicle].isClose = true;
    return close;
  }

  // A driver left for good. What they earned stays, and the target gets smaller by their part, but never so
  // small that this alone would win.
  function leave(driver) {
    const vehicle = vehicles.get(driver.id);
    if (!vehicle || result) return;
    vehicles.delete(driver.id);
    const team = teams[vehicle];
    const { money = 0, trips = 0 } = team.gone ?? {};
    team.gone = { money: money + driver.money, trips: trips + driver.trips };
    team.members--;
    // The result shows what an empty team was after.
    if (team.members > 0) {
      const target = team.members * perMember[vehicle];
      // Never larger than before either, for a team that had one trip to go.
      team.target = Math.min(team.target, Math.max(target, team.done + 1));
    }
    result = judge(false);
  }

  // What everybody may know: for each team what is `done` of its `target`, the `share` of it that decides the match,
  // and what those who left had earned, as `gone`. The `result` is that of judge.
  function getView() {
    const describe = (team) => ({
      done: team.done,
      target: team.target,
      share: getShare(team),
      gone: team.gone
    });
    return { auto: describe(teams.auto), bike: describe(teams.bike), result };
  }

  return { update, leave, getView, isOver: () => result !== null };
}
