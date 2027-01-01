// Puts the clips of the reel together: node tools/film/join.js --clips <folder> --out <film.mp4> [--only <shot,shot>] [--captions <marathi|english>] [--rate 30]
import { createReadStream, existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { openBrowser } from './browser.js';
import { CAPTIONS } from './captions/index.js';
import { getCues } from './cues.js';
import { FRAME_RATE, planReel } from './reel.js';

const PORT = 5390;
// How much of the film comes over from the page at once, in bytes. A multiple of 3, or base64 could not be joined.
const PART = 3_000_000;
const TOOLS = dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({
  options: {
    clips: { type: 'string' },
    out: { type: 'string' },
    only: { type: 'string' },
    captions: { type: 'string' },
    // Megabits a second.
    rate: { type: 'string', default: '30' }
  }
});
const [clips, out] = [resolve(values.clips), resolve(values.out)];
const names = values.only?.split(',') ?? planReel().map(({ name }) => name);
const missing = names.filter((name) => !existsSync(join(clips, `${name}.mp4`)));
if (missing.length > 0) throw new Error(`These clips are missing: ${missing.join(', ')}`);

if (values.captions && !CAPTIONS[values.captions])
  throw new Error(`There are no captions in ${values.captions}`);

// Hands the page its code and the clips.
const server = createServer((request, response) => {
  const path = request.url.split('?')[0];
  if (path === '/') {
    response.setHeader('content-type', 'text/html');
    response.end(`<script type="module">
      import { joinReel } from '/tools/film/page/joining.js';
      const load = async (name) =>
        new Uint8Array(await (await fetch('/clips/' + name + '.mp4')).arrayBuffer());
      window.start = async (wishes) => (window.reel = await joinReel(load, wishes)).length;
      window.readPart = (from, to) => {
        let text = '';
        const part = window.reel.subarray(from, to);
        for (let i = 0; i < part.length; i += 32768)
          text += String.fromCharCode(...part.subarray(i, i + 32768));
        return btoa(text);
      };
    </script>`);
    return;
  }
  const isClip = path.startsWith('/clips/');
  const file = isClip ? join(clips, path.slice(7)) : join(TOOLS, '../..', path);
  if (!existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader('content-type', isClip ? 'video/mp4' : 'text/javascript');
  createReadStream(file).pipe(response);
});
await new Promise((done) => server.listen(PORT, '127.0.0.1', done));
const browser = await openBrowser({
  port: PORT + 1,
  profile: join(tmpdir(), 'mh12-join'),
  size: { width: 400, height: 400 }
});
try {
  await browser.open(`http://127.0.0.1:${PORT}/`);
  while (!(await browser.run('!!window.start')))
    await new Promise((done) => setTimeout(done, 100));
  const length = await browser.run(
    `start(${JSON.stringify({ names, bitrate: Number(values.rate) * 1e6, language: values.captions })})`
  );
  const parts = [];
  for (let from = 0; from < length; from += PART)
    parts.push(
      Buffer.from(await browser.run(`readPart(${from}, ${from + PART})`), 'base64')
    );
  writeFileSync(out, Buffer.concat(parts));
  if (!values.only)
    writeFileSync(join(dirname(out), 'cues.json'), JSON.stringify(getCues(), null, 2));
  const { from, count } = planReel().at(-1);
  console.log(
    out,
    `${(length / 1e6).toFixed(1)} MB, whole reel ${(from + count) / FRAME_RATE} s`
  );
} finally {
  browser.close();
  server.close();
}
process.exit();
