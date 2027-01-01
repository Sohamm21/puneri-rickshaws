// Gives finished films of the whole reel their sound: node tools/film/sound.js --captions <marathi|english> --film <silent.mp4> --out <film.mp4>
// More films with the same titles can follow, each with its own --film and --out.
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { openBrowser } from './browser.js';
import { readMp4, writeMp4 } from './mp4.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const { values } = parseArgs({
  options: {
    captions: { type: 'string' },
    film: { type: 'string', multiple: true },
    out: { type: 'string', multiple: true },
    port: { type: 'string', default: '5394' }
  }
});
const port = Number(values.port);

// Hands the page its code, and the recordings of the game from the public folder.
const server = createServer((request, response) => {
  const path = request.url.split('?')[0];
  if (path === '/') {
    response.setHeader('content-type', 'text/html');
    response.end(`<script type="module">
      import { encodeMix, measure, mixReel } from '/tools/film/page/sound/mixing.js';
      const toText = (bytes) => {
        let text = '';
        for (let i = 0; i < bytes.length; i += 32768)
          text += String.fromCharCode(...bytes.subarray(i, i + 32768));
        return btoa(text);
      };
      window.start = async (language) => {
        const mix = await mixReel(language);
        const sound = await encodeMix(mix);
        return {
          ...sound,
          levels: measure(mix),
          description: toText(sound.description),
          samples: sound.samples.map(({ data }) => toText(data))
        };
      };
    </script>`);
    return;
  }
  const file = path.startsWith('/sounds/')
    ? join(ROOT, 'public', path)
    : join(ROOT, path);
  if (!existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader(
    'content-type',
    path.endsWith('.js') ? 'text/javascript' : 'audio/mpeg'
  );
  createReadStream(file).pipe(response);
});
await new Promise((done) => server.listen(port, '127.0.0.1', done));
const browser = await openBrowser({
  port: port + 1,
  profile: join(tmpdir(), `mh12-sound-${port}`),
  size: { width: 400, height: 400 }
});
try {
  await browser.open(`http://127.0.0.1:${port}/`);
  while (!(await browser.run('!!window.start')))
    await new Promise((done) => setTimeout(done, 100));
  const { levels, ...packed } = await browser.run(
    `start(${JSON.stringify(values.captions ?? null)})`
  );
  const toBytes = (text) => new Uint8Array(Buffer.from(text, 'base64'));
  const sound = {
    ...packed,
    description: toBytes(packed.description),
    samples: packed.samples.map((data) => ({ data: toBytes(data), isKey: true }))
  };
  console.log('Loudness every half second, in dB:', levels.join(' '));
  for (const [i, film] of values.film.entries()) {
    const out = resolve(values.out[i]);
    writeFileSync(out, writeMp4(readMp4(new Uint8Array(readFileSync(film))), sound));
    console.log(out);
  }
} finally {
  browser.close();
  server.close();
}
process.exit();
