// A small writer and reader of MP4 files with one H.264 film and maybe one sound track in AAC. There is no ffmpeg on the
// computer that makes the films.

const TIMESCALE = 30_000;
const text = (value) => [...value].map((letter) => letter.charCodeAt(0));
const number = (value, bytes) =>
  Array.from(
    { length: bytes },
    (_, i) => Math.floor(value / 256 ** (bytes - 1 - i)) % 256
  );
const zeros = (count) => new Array(count).fill(0);
const MATRIX = [1, 0, 0, 0, 1, 0, 0, 0].flatMap((value) => number(value * 65536, 4));
const WHOLE_MATRIX = [...MATRIX, ...number(0x40000000, 4)];

function join(parts) {
  const whole = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

function box(type, ...contents) {
  const body = join(contents);
  return join([number(body.length + 8, 4), text(type), body]);
}

const fullBox = (type, flags, ...contents) =>
  box(type, [0, ...number(flags, 3)], ...contents);

// Tables of a track: how long each sample is shown, how big it is and where it lies in the file.
function describeSamples(entry, samples, duration, offsets) {
  const keys = samples.flatMap(({ isKey }, i) => (isKey ? [i + 1] : []));
  const isVideo = keys.length < samples.length;
  return box(
    'stbl',
    fullBox('stsd', 0, number(1, 4), entry),
    fullBox('stts', 0, number(1, 4), number(samples.length, 4), number(duration, 4)),
    ...(isVideo
      ? [
          fullBox(
            'stss',
            0,
            number(keys.length, 4),
            keys.flatMap((key) => number(key, 4))
          )
        ]
      : []),
    fullBox('stsc', 0, number(1, 4), number(1, 4), number(1, 4), number(1, 4)),
    fullBox(
      'stsz',
      0,
      number(0, 4),
      number(samples.length, 4),
      samples.flatMap(({ data }) => number(data.length, 4))
    ),
    fullBox(
      'stco',
      0,
      number(offsets.length, 4),
      offsets.flatMap((offset) => number(offset, 4))
    )
  );
}

function describeTrack(id, track, offsets) {
  const { samples, timescale, duration, width = 0, height = 0, entry, isSound } = track;
  const length = samples.length * duration;
  const wholeLength = Math.round((length / timescale) * TIMESCALE);
  return box(
    'trak',
    fullBox(
      'tkhd',
      3,
      zeros(8),
      number(id, 4),
      zeros(4),
      number(wholeLength, 4),
      zeros(12),
      isSound ? [1, 0] : [0, 0],
      zeros(2),
      WHOLE_MATRIX,
      number(width * 65536, 4),
      number(height * 65536, 4)
    ),
    box(
      'mdia',
      fullBox(
        'mdhd',
        0,
        zeros(8),
        number(timescale, 4),
        number(length, 4),
        [0x55, 0xc4, 0, 0]
      ),
      fullBox(
        'hdlr',
        0,
        zeros(4),
        text(isSound ? 'soun' : 'vide'),
        zeros(12),
        text('MH12'),
        [0]
      ),
      box(
        'minf',
        isSound ? fullBox('smhd', 0, zeros(4)) : fullBox('vmhd', 1, zeros(8)),
        box('dinf', fullBox('dref', 0, number(1, 4), fullBox('url ', 1))),
        describeSamples(entry, samples, duration, offsets)
      )
    )
  );
}

function createVideoEntry({ width, height, description }) {
  return box(
    'avc1',
    zeros(6),
    number(1, 2),
    zeros(16),
    number(width, 2),
    number(height, 2),
    number(72 * 65536, 4),
    number(72 * 65536, 4),
    zeros(4),
    number(1, 2),
    zeros(32),
    number(24, 2),
    number(65535, 2),
    box('avcC', description),
    // The colours of high definition television, which every phone expects.
    box('colr', text('nclx'), number(1, 2), number(1, 2), number(1, 2), [0])
  );
}

function createSoundEntry({ channels, rate, description }) {
  // What the decoder needs lies in three nested descriptors, each with its kind and its length.
  const specific = [5, description.length, ...description];
  const decoder = [4, 13 + specific.length, 0x40, 0x15, ...zeros(11), ...specific];
  const whole = [3, 3 + decoder.length + 3, 0, 1, 0, ...decoder, 6, 1, 2];
  return box(
    'mp4a',
    zeros(6),
    number(1, 2),
    zeros(8),
    number(channels, 2),
    number(16, 2),
    zeros(4),
    number(rate * 65536, 4),
    fullBox('esds', 0, whole)
  );
}

// Writes a film. `video` is { width, height, frameRate, description, samples }, where `description` is the avcC of the
// encoder and each sample { data, isKey } one picture. `sound` is { channels, rate, description, samples } with 1024
// values in each sample, or null.
export function writeMp4(video, sound = null) {
  const tracks = [
    {
      ...video,
      timescale: TIMESCALE,
      duration: TIMESCALE / video.frameRate,
      entry: createVideoEntry(video)
    }
  ];
  if (sound) {
    tracks.push({
      ...sound,
      isSound: true,
      timescale: sound.rate,
      duration: 1024,
      entry: createSoundEntry(sound)
    });
  }
  const fileType = box('ftyp', text('isom'), number(512, 4), text('isomiso2avc1mp41'));
  const longest = Math.max(
    ...tracks.map(
      ({ samples, duration, timescale }) => (samples.length * duration) / timescale
    )
  );
  const describe = (offsets) =>
    box(
      'moov',
      fullBox(
        'mvhd',
        0,
        zeros(8),
        number(TIMESCALE, 4),
        number(Math.round(longest * TIMESCALE), 4),
        number(65536, 4),
        [1, 0],
        zeros(10),
        WHOLE_MATRIX,
        zeros(24),
        number(tracks.length + 1, 4)
      ),
      ...tracks.map((track, i) => describeTrack(i + 1, track, offsets[i]))
    );
  // The description comes first, so that a film starts at once, and its length does not depend on the places in it.
  const { length } = describe(tracks.map(({ samples }) => samples.map(() => 0)));
  let at = fileType.length + length + 8;
  const offsets = tracks.map(({ samples }) =>
    samples.map(({ data }) => {
      const start = at;
      at += data.length;
      return start;
    })
  );
  const data = tracks.flatMap(({ samples }) => samples.map((sample) => sample.data));
  return join([fileType, describe(offsets), box('mdat', ...data)]);
}

// Finds the box at the end of a `path` of names inside `bytes`, and returns what is in it.
function findBox(bytes, path) {
  const [name, ...rest] = path;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  for (let at = 0; at < bytes.length; at += view.getUint32(at)) {
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (type !== name) continue;
    const inside = bytes.subarray(at + 8, at + view.getUint32(at));
    return rest.length > 0 ? findBox(inside, rest) : inside;
  }
  throw new Error(`No ${name} in this film`);
}

function readTable(bytes, start) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const values = [];
  for (let at = start; at + 4 <= bytes.length; at += 4) values.push(view.getUint32(at));
  return values;
}

// Reads the pictures of a film that `writeMp4` has written, as its `video`.
export function readMp4(bytes) {
  const media = ['moov', 'trak', 'mdia'];
  const table = findBox(bytes, [...media, 'minf', 'stbl']);
  const sizes = readTable(findBox(table, ['stsz']), 12);
  const offsets = readTable(findBox(table, ['stco']), 8);
  const keys = new Set(readTable(findBox(table, ['stss']), 8));
  const [, , duration] = readTable(findBox(table, ['stts']), 4);
  // The entry has 78 bytes of its own before the boxes inside it.
  const entry = findBox(findBox(table, ['stsd']).subarray(8), ['avc1']);
  const view = new DataView(entry.buffer, entry.byteOffset);
  return {
    width: view.getUint16(24),
    height: view.getUint16(26),
    frameRate: TIMESCALE / duration,
    description: findBox(entry.subarray(78), ['avcC']).slice(),
    samples: sizes.map((size, i) => ({
      data: bytes.subarray(offsets[i], offsets[i] + size),
      isKey: keys.has(i + 1)
    }))
  };
}

// Puts films of the same size one after the other. All of them must come from the same encoder with the same settings.
export function joinFilms(films) {
  const [first] = films;
  for (const { description } of films)
    if (description.join() !== first.description.join())
      throw new Error('These films were not encoded in the same way');
  return { ...first, samples: films.flatMap(({ samples }) => samples) };
}
