// Turns parts of the street on and off while the page is open. The first time that a part is on, it takes a while to
// prepare. After that it is only shown or hidden.
//
// `numbers` are those of quality.js for the street as it was built. `parts` has { isReady, prepare, show, isQuick } for
// each of them that is true or false: `isReady(isOn)` says whether it can be shown like that, `prepare(numbers)` gets
// it ready for these numbers and returns a promise, `show(isOn)` works at once, and `isQuick` says whether it can be
// prepared while somebody drives. `isDriving` says whether somebody does.
export function createQualitySwitch(numbers, parts, isDriving) {
  let wanted = numbers;
  // Settles when nothing is being prepared any more. There is never more than one preparation.
  let work = null;

  const canPrepare = ({ isQuick }) => isQuick() || !isDriving();
  const listMissing = () =>
    Object.entries(parts).filter(([name, part]) => !part.isReady(wanted[name]));

  async function prepareAll() {
    for (;;) {
      const next = listMissing().find(([, part]) => canPrepare(part));
      if (!next) return;
      const [name, part] = next;
      await part.prepare(wanted);
      // By now the player may have changed their mind.
      if (part.isReady(wanted[name])) part.show(wanted[name]);
    }
  }

  // Prepares whatever is wanted and missing. Settles once that is done, or has to wait until nobody drives.
  function goOn() {
    work ??= prepareAll()
      .catch((error) => console.error('The graphics did not change:', error))
      .finally(() => (work = null));
    return work;
  }

  return {
    goOn,
    // Changes to other numbers of quality.js.
    set(next) {
      wanted = next;
      for (const [name, part] of Object.entries(parts))
        if (part.isReady(next[name])) part.show(next[name]);
      return goOn();
    },
    // Whether something that was chosen has to wait until nobody drives.
    isWaiting: () => listMissing().some(([, part]) => !canPrepare(part))
  };
}
