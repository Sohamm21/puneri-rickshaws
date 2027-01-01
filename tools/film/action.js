// Makes the action reel: node tools/film/action.js --reel <reel-silent.mp4> --clips <folder with poster.mp4 and leap.mp4> --out <film.mp4> [--rate 40]
import { createReadStream, existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { openBrowser } from './browser.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
// How much of the film comes over from the page at once, in bytes. A multiple of 3, or base64 could not be joined.
const PART = 3_000_000;
const { values } = parseArgs({
  options: {
    reel: { type: 'string' },
    clips: { type: 'string' },
    out: { type: 'string' },
    // Megabits a second.
    rate: { type: 'string', default: '40' },
    port: { type: 'string', default: '5398' }
  }
});
const port = Number(values.port);
const films = {
  reel: resolve(values.reel),
  poster: resolve(values.clips, 'poster.mp4'),
  leap: resolve(values.clips, 'leap.mp4')
};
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
    response.end(`<script type="module">
      import { makeAction } from '/tools/film/page/action/index.js';
      const load = async (name) =>
        new Uint8Array(await (await fetch('/films/' + name)).arrayBuffer());
      window.start = async (bitrate) => (window.film = await makeAction(load, bitrate)).length;
      window.readPart = (from, to) => {
        let text = '';
        const part = window.film.subarray(from, to);
        for (let i = 0; i < part.length; i += 32768)
          text += String.fromCharCode(...part.subarray(i, i + 32768));
        return btoa(text);
      };
    </script>`);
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
  profile: join(tmpdir(), `mh12-action-${port}`),
  size: { width: 400, height: 400 }
});
try {
  await browser.open(`http://127.0.0.1:${port}/`);
  while (!(await browser.run('!!window.start')))
    await new Promise((done) => setTimeout(done, 100));
  const length = await browser.run(`start(${Number(values.rate) * 1e6})`);
  const parts = [];
  for (let from = 0; from < length; from += PART)
    parts.push(
      Buffer.from(await browser.run(`readPart(${from}, ${from + PART})`), 'base64')
    );
  const out = resolve(values.out);
  writeFileSync(out, Buffer.concat(parts));
  console.log(out, `${(length / 1e6).toFixed(1)} MB`);
} finally {
  browser.close();
  server.close();
}
process.exit();
