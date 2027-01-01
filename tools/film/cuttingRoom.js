import { createReadStream, existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './browser.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
// How much of a film comes over from the page at once, in bytes. A multiple of 3, or base64 could not be joined.
const PART = 3_000_000;

// The page that runs the `cut` { file, name }, a function that gets `load(name)` for the films and the bits a second, and
// returns a list of finished films.
const getPage = ({ file, name }) => `<script type="module">
  import { ${name} as makeCut } from '/tools/film/page/${file}';
  const load = async (film) =>
    new Uint8Array(await (await fetch('/films/' + film)).arrayBuffer());
  window.start = async (bitrate) => {
    window.films = await makeCut(load, bitrate);
    return window.films.map(({ length }) => length);
  };
  window.readPart = (i, from, to) => {
    let text = '';
    const part = window.films[i].subarray(from, to);
    for (let at = 0; at < part.length; at += 32768)
      text += String.fromCharCode(...part.subarray(at, at + 32768));
    return btoa(text);
  };
</script>`;

// Cuts finished clips into new films in a browser of its own. `films` are their paths by name, `cut` is that of getPage,
// `rate` the megabits a second, and `outs` the path of each film that the cut returns. Two at once need two values of `port`.
export async function cutFilms({ films, cut, rate, outs, port }) {
  for (const film of Object.values(films))
    if (!existsSync(film)) throw new Error(`${film} is missing`);
  const findFile = (path) =>
    films[path.match(/^\/films\/(\w+)$/)?.[1]] ??
    join(ROOT, path.startsWith('/sounds/') ? 'public' : '', path);

  // Hands the page its code, the films and the recordings of the game.
  const server = createServer((request, response) => {
    const path = request.url.split('?')[0];
    if (path === '/') {
      response.setHeader('content-type', 'text/html');
      response.end(getPage(cut));
      return;
    }
    const file = findFile(path);
    if (!existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    const type = file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream';
    response.setHeader('content-type', type);
    createReadStream(file).pipe(response);
  });
  await new Promise((done) => server.listen(port, '127.0.0.1', done));
  const browser = await openBrowser({
    port: port + 1,
    profile: join(tmpdir(), `mh12-cut-${port}`),
    size: { width: 400, height: 400 }
  });
  try {
    await browser.open(`http://127.0.0.1:${port}/`);
    while (!(await browser.run('!!window.start')))
      await new Promise((done) => setTimeout(done, 100));
    const lengths = await browser.run(`start(${rate * 1e6})`);
    for (const [i, length] of lengths.entries()) {
      const parts = [];
      for (let from = 0; from < length; from += PART)
        parts.push(
          Buffer.from(
            await browser.run(`readPart(${i}, ${from}, ${from + PART})`),
            'base64'
          )
        );
      writeFileSync(outs[i], Buffer.concat(parts));
      console.log(outs[i], `${(length / 1e6).toFixed(1)} MB`);
    }
  } finally {
    browser.close();
    server.close();
  }
}
