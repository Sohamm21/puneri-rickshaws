// High profile, level 5.1: what phones and Instagram take.
const CODEC = 'avc1.640033';
const PIXELS_FULL = 1080 * 1920;
const BITRATE = 30_000_000;
const KEY_EVERY = 30;

// Turns the pictures on a canvas into H.264, one after the other. `add` takes the canvas as it is now, and `finish`
// returns the film for mp4.js. `bitrate` is for a full picture, in bits a second.
export function createEncoder(canvas, frameRate, bitrate = BITRATE) {
  const { width, height } = canvas;
  const samples = [];
  let description = null;
  let failure = null;
  let count = 0;
  const encoder = new VideoEncoder({
    output(chunk, { decoderConfig } = {}) {
      description ??= new Uint8Array(decoderConfig.description);
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, isKey: chunk.type === 'key' });
    },
    error: (error) => (failure = error)
  });
  encoder.configure({
    codec: CODEC,
    width,
    height,
    framerate: frameRate,
    bitrate: Math.round((bitrate * width * height) / PIXELS_FULL),
    latencyMode: 'quality'
  });

  async function add() {
    if (failure) throw failure;
    const timestamp = Math.round((count * 1e6) / frameRate);
    const frame = new VideoFrame(canvas, { timestamp, duration: 1e6 / frameRate });
    encoder.encode(frame, { keyFrame: count % KEY_EVERY === 0 });
    frame.close();
    count++;
    while (encoder.encodeQueueSize > 4) await new Promise((done) => setTimeout(done, 5));
  }

  async function finish() {
    await encoder.flush();
    encoder.close();
    if (failure) throw failure;
    return { width, height, frameRate, description, samples };
  }

  return { add, finish };
}
