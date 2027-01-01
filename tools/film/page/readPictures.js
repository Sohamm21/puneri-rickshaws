// How many pictures the decoder may need beyond the last one that is wanted.
const AHEAD = 4;

// Hands the pictures `wanted` of a film, as rising numbers, to `use(frame, i)` one after the other.
export async function readPictures({ samples, description }, wanted, use) {
  let sent = wanted[0];
  while (!samples[sent].isKey) sent--;
  const last = Math.min(samples.length - 1, wanted.at(-1) + AHEAD);
  const ready = [];
  let failure = null;
  const decoder = new VideoDecoder({
    output: (frame) => ready.push(frame),
    error: (error) => (failure = error)
  });
  const codec = [...description.subarray(1, 4)].map((byte) =>
    byte.toString(16).padStart(2, '0')
  );
  decoder.configure({ codec: `avc1.${codec.join('')}`, description });
  let i = 0;
  while (i < wanted.length) {
    if (failure) throw failure;
    if (sent <= last && decoder.decodeQueueSize < 4 && ready.length < 6) {
      const { data, isKey } = samples[sent];
      const type = isKey ? 'key' : 'delta';
      decoder.decode(new EncodedVideoChunk({ type, timestamp: sent * 1000, data }));
      // Closing it before all of it was needed is no mistake.
      if (sent++ === last) decoder.flush().catch(() => {});
    } else if (ready.length === 0) await new Promise((done) => setTimeout(done, 1));
    while (ready.length > 0 && i < wanted.length) {
      const frame = ready.shift();
      const number = Math.round(frame.timestamp / 1000);
      for (; i < wanted.length && wanted[i] <= number; i++) await use(frame, i);
      frame.close();
    }
  }
  for (const frame of ready) frame.close();
  decoder.close();
}
