// A clock of its own for the page, so that every picture is the same small time after the one before, however long it
// takes to draw. Create it before the game, which keeps the real clock until `takeOver`.
export function createClock(page = window) {
  const askBrowser = page.requestAnimationFrame.bind(page);
  const readBrowser = page.performance.now.bind(page.performance);
  let isOurs = false;
  let now = 0;
  let waiting = [];

  page.requestAnimationFrame = (callback) => {
    if (isOurs) waiting.push(callback);
    // What the browser still brings after the change has to wait for us as well.
    else askBrowser((time) => (isOurs ? waiting.push(callback) : callback(time)));
    return 0;
  };
  page.performance.now = () => (isOurs ? now : readBrowser());

  // Stops the time of the page. Returns once the last picture of the browser has gone by.
  async function takeOver() {
    now = readBrowser();
    isOurs = true;
    await new Promise((done) => askBrowser(() => askBrowser(done)));
  }

  // Lets so many seconds go by, and everybody who waits for the next picture work once.
  function step(seconds) {
    now += seconds * 1000;
    const due = waiting;
    waiting = [];
    for (const callback of due) callback(now);
  }

  return { takeOver, step, getSeconds: () => now / 1000 };
}
