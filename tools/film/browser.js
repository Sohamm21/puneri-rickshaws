import { spawn } from 'node:child_process';

const CHROME =
  process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const wait = (milliseconds) => new Promise((done) => setTimeout(done, milliseconds));

async function findPage(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find(({ type }) => type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // Not there yet.
    }
    await wait(250);
  }
  throw new Error('Chrome did not start');
}

// Opens a Chrome of its own without a window. `profile` is an empty folder for it and `size` that of the page in pixels.
// Returns `open(address)`, `run(code)`, which gives back what the code
// returns, `send(method, params)` for anything else, and `close`.
export async function openBrowser({ port, profile, size }) {
  const chrome = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--mute-audio',
    '--disable-background-timer-throttling',
    'about:blank'
  ]);
  const socket = new WebSocket(await findPage(port));
  await new Promise((done) => (socket.onopen = done));
  const waiting = new Map();
  let last = 0;
  const send = (method, params = {}) =>
    new Promise((done) => {
      waiting.set(++last, done);
      socket.send(JSON.stringify({ id: last, method, params }));
    });
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params } = JSON.parse(data);
    if (id) waiting.get(id)?.(result ?? { error });
    waiting.delete(id);
    if (method === 'Runtime.exceptionThrown')
      console.error('Page:', params.exceptionDetails.exception?.description);
    if (method === 'Runtime.consoleAPICalled' && ['error', 'log'].includes(params.type))
      console.log('Page:', ...params.args.map((arg) => arg.value ?? arg.description));
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    ...size,
    deviceScaleFactor: 1,
    mobile: false
  });

  async function run(expression) {
    const answer = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (answer.error) throw new Error(answer.error.message);
    if (answer.exceptionDetails)
      throw new Error(answer.exceptionDetails.exception?.description ?? 'Page failed');
    return answer.result.value;
  }

  return {
    run,
    send,
    open: (url) => send('Page.navigate', { url }),
    close() {
      socket.close();
      chrome.kill();
    }
  };
}
