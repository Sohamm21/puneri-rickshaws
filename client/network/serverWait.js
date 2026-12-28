import { ROOM } from '../../shared/config.js';

// Rejects as soon as `signal` is aborted, with its reason.
function waitForAbort(signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) reject(signal.reason);
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

// Waits for `promise`, but no longer than until `signal` is aborted.
export function untilAborted(promise, signal) {
  return Promise.race([promise, waitForAbort(signal)]);
}

// A signal that is aborted together with `signal`, and at the latest after some seconds. Older
// phones do not have AbortSignal.any for this.
export function limitTime(signal, seconds) {
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(new Error('took too long')), seconds * 1000);
  const stop = () => {
    clearTimeout(timer);
    limit.abort(signal.reason);
  };
  if (signal.aborted) stop();
  signal.addEventListener('abort', stop, { once: true });
  return limit.signal;
}

// Asks the server once whether it is awake.
async function isAwake(address, signal) {
  try {
    const response = await fetch(`${address}/__healthcheck`, {
      signal: limitTime(signal, ROOM.wakeTryTime)
    });
    return response.ok;
  } catch {
    return false;
  }
}

// Waits until the room server answers. Free hosting puts it to sleep, and waking it up takes about
// a minute. `onSlow` is called once if it does not answer soon. Rejects when `signal` is aborted
// or when it takes too long.
export async function waitForServer(address, { signal, onSlow }) {
  const limit = limitTime(signal, ROOM.wakeTime);
  const notice = setTimeout(onSlow, ROOM.wakeNoticeTime * 1000);
  try {
    while (!(await isAwake(address, limit))) {
      const pause = new Promise((resolve) => setTimeout(resolve, ROOM.wakePause * 1000));
      await untilAborted(pause, limit);
    }
  } finally {
    clearTimeout(notice);
  }
}
