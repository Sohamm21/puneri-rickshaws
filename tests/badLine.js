import net from 'node:net';

// A line to the server on `port` that can go bad like that of a phone, with real sockets. `isStuck` holds back everything
// without closing anything, as a dead line does, and `delay` is in milliseconds each way.
export function createBadLine(port) {
  const pairs = new Set();
  const line = { isStuck: false, delay: 0 };

  // Passes everything on in the right order, but late or not at all.
  function pass(from, to) {
    let queue = [];
    let isGone = false;
    const flush = () => {
      if (line.isStuck) return;
      while (queue.length > 0 && queue[0].at <= Date.now()) {
        const { bytes } = queue.shift();
        if (bytes && !to.destroyed) to.write(bytes);
        if (!bytes) to.destroy();
      }
    };
    const timer = setInterval(() => {
      flush();
      if (isGone && queue.length === 0) clearInterval(timer);
    }, 10);
    from.on('data', (bytes) => queue.push({ bytes, at: Date.now() + line.delay }));
    from.on('error', () => {});
    from.on('close', () => {
      isGone = true;
      queue.push({ bytes: null, at: Date.now() + line.delay });
    });
    to.on('close', () => {
      isGone = true;
      queue = [];
    });
  }

  const server = net.createServer((page) => {
    const room = net.connect(port, '127.0.0.1');
    const pair = [page, room];
    pairs.add(pair);
    page.on('close', () => pairs.delete(pair));
    pass(page, room);
    pass(room, page);
  });

  return Object.assign(line, {
    listen: (own) => new Promise((resolve) => server.listen(own, '127.0.0.1', resolve)),
    // Closes every connection at once.
    cut() {
      for (const pair of pairs) for (const socket of pair) socket.destroy();
    },
    // The old connections stay dead for ever, as after a phone has changed its network. New ones work.
    abandon() {
      for (const pair of pairs)
        for (const socket of pair) socket.removeAllListeners('data').on('data', () => {});
    },
    close() {
      line.cut();
      server.close();
    }
  });
}
