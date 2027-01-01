// Films shots of tools/film/page/shots/. docs/FILM.md says how to use it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { openBrowser } from './browser.js';
import { findTurns } from './page/check.js';
import { FRAME_RATE, HANDLES } from './reel.js';
import { startServer } from './server.js';

const SIZES = {
  full: { width: 1080, height: 1920 },
  small: { width: 540, height: 960 },
  // Lying pictures, for LinkedIn and the web: for stills only, as the shots are staged for a phone.
  wide: { width: 1920, height: 1080 },
  smallWide: { width: 960, height: 540 }
};
// How far the camera may turn and then turn back, in radians.
const MOST_TURN = 0.006;
// How long the page may take to load, in milliseconds.
const LONGEST_WAIT = 60_000;
// How much of a film comes over from the page at once, in bytes. A multiple of 3, or base64 could not be joined.
const PART = 3 * 1024 * 1024;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    stills: { type: 'string' },
    size: { type: 'string', default: 'full' },
    looks: { type: 'string' },
    // Writes down where the camera is at each picture, instead of filming.
    measure: { type: 'boolean', default: false },
    port: { type: 'string', default: '5195' }
  }
});
if (!values.out || positionals.length === 0) {
  console.log(
    'node tools/film/record.js <shot> … --out <folder> [--stills 0.2,1,1.8] [--size small] [--looks 8]'
  );
  process.exit(1);
}

const out = resolve(values.out);
const work = join(out, `work-${values.port}`);
mkdirSync(work, { recursive: true });
const port = Number(values.port);
const looks = values.looks ? Number(values.looks) : undefined;

async function saveStills(browser, name) {
  const times = values.stills.split(',').map(Number);
  const pictures = await browser.run(
    `film.takeStills(${JSON.stringify(times)}, ${looks ?? 16})`
  );
  pictures.forEach((picture, i) => {
    const file = join(out, `${name}-${times[i].toFixed(2)}.jpg`);
    writeFileSync(file, Buffer.from(picture, 'base64'));
    console.log(file);
  });
}

async function saveFilm(browser, name) {
  const length = await browser.run(`film.record(${looks ?? ''})`);
  const parts = [];
  for (let from = 0; from < length; from += PART)
    parts.push(
      Buffer.from(await browser.run(`film.readPart(${from}, ${from + PART})`), 'base64')
    );
  const file = join(out, `${name}${values.size === 'full' ? '' : `-${values.size}`}.mp4`);
  writeFileSync(file, Buffer.concat(parts));
  console.log(file, `${(length / 1e6).toFixed(1)} MB`);
}

// Prints what is wrong with the shot, and at which second.
async function saveMeasures(browser, name) {
  const pictures = JSON.parse(await browser.run('JSON.stringify(film.measure())'));
  writeFileSync(join(out, `${name}.json`), JSON.stringify(pictures));
  const say = (i, what) =>
    console.log(`  ${((i - HANDLES.before) / FRAME_RATE).toFixed(2)} s: ${what}`);
  pictures.forEach(({ faults }, i) => faults.forEach((fault) => say(i, fault)));
  for (const axis of ['yaw', 'pitch', 'roll']) {
    const values = pictures.map((picture) => picture[axis]);
    for (const { at, size } of findTurns(values, MOST_TURN))
      say(at, `${axis} turns back after ${((size * 180) / Math.PI).toFixed(2)} degrees`);
  }
}

// A mistake in the code would leave the page empty for ever.
async function waitForPage(browser) {
  const latest = Date.now() + LONGEST_WAIT;
  while (!(await browser.run('Boolean(window.film)').catch(() => false))) {
    if (Date.now() > latest) throw new Error('The page did not load');
    await new Promise((done) => setTimeout(done, 300));
  }
}

// What to do with each shot.
function getTask() {
  if (values.measure) return saveMeasures;
  return values.stills ? saveStills : saveFilm;
}

const server = await startServer({ port, cacheDir: join(work, 'cache') });
const browser = await openBrowser({
  port: port + 4000,
  profile: join(work, 'chrome'),
  size: SIZES[values.size]
});
try {
  for (const name of positionals) {
    const startedAt = Date.now();
    await browser.open(server.address);
    await waitForPage(browser);
    const seconds = await browser.run(
      `film.prepare('${name}', ${Boolean(values.stills || values.measure)})`
    );
    console.log(
      `${name}: ${seconds} s, ready after ${(Date.now() - startedAt) / 1000} s`
    );
    await getTask()(browser, name);
    console.log(`${name}: done after ${(Date.now() - startedAt) / 1000} s`);
    // A page that is asked twice would still be the old one.
    await browser.run('window.film = null');
  }
} finally {
  browser.close();
  await server.stop();
}
process.exit();
