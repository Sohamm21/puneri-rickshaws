import { MATCH } from '../shared/config.js';
import { createMatch } from '../shared/match/match.js';

// The match of one room, and what each page has heard of it. `options` are those of createMatch.
export function createRoomMatch(map, options) {
  const match = createMatch(map, options);
  // For each client the text of every part of the view that they got last, and when that was.
  const heard = new Map();

  // The parts of the view that a client does not know yet, or null if there are none. The clock is no
  // reason to write, because pages count the seconds themselves.
  function getNews(client) {
    const { timeLeft, ...view } = match.getView(client.sessionId);
    const { parts, time } = heard.get(client) ?? { parts: {}, time: Infinity };
    const texts = Object.entries(view).map(([name, part]) => [
      name,
      JSON.stringify(part)
    ]);
    const changed = texts.filter(([name, text]) => parts[name] !== text);
    if (changed.length === 0 && time - timeLeft < MATCH.clockPause) return null;
    heard.set(client, { parts: Object.fromEntries(texts), time: timeLeft });
    const news = changed.map(([name]) => [name, view[name]]);
    return { timeLeft: Math.round(timeLeft * 10) / 10, ...Object.fromEntries(news) };
  }

  // Tells every client what is new for them, and what has just happened to them.
  function share(clients) {
    const events = match.takeEvents();
    for (const client of [...heard.keys()]) if (!clients.includes(client)) forget(client);
    for (const client of clients) {
      const news = getNews(client);
      if (news) client.send('match', news);
      for (const { to, ...event } of events) {
        if (to === null || to === client.sessionId) client.send('matchEvent', event);
      }
    }
  }

  // The page of this client knows nothing any more, so it gets everything the next time.
  function forget(client) {
    heard.delete(client);
  }

  return { ...match, share, forget };
}
