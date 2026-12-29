import { packKnockdown, readKnockdown } from '../../shared/people/knockdownMessage.js';
import { createRoadCrossers } from '../../shared/people/roadCrossers.js';
import { getNow as getClock } from './clockGuess.js';
import { createCrosserFollower } from './crosserFollower.js';

// The people who cross the road on this page, to be used like those of
// shared/people/roadCrossers.js. They are the page's own while somebody drives alone, and those of
// the room server while `share` is on. The people are the same objects all the time.
//
// `onKnockdown` is called when the player on this page knocks somebody over, with the numbers of
// knockdownMessage.js if the room has to know it, or else null. `getTiming` says how old the last
// snapshot of the street is.
export function createCrosserSource(
  { road, layout, crossings },
  { onKnockdown, getTiming, getNow = getClock }
) {
  const create = (options) => createRoadCrossers(road, layout, crossings, options);
  let isShared = false;
  // The driving state of the player on this page.
  let rickshaw = null;
  const own = create({
    onKnockdown({ crosser }) {
      if (isShared) follower.hold(crosser, getNow());
      onKnockdown(isShared ? packKnockdown(crosser, rickshaw) : null);
    }
  });
  const { crossers } = own;
  const follower = createCrosserFollower(own);

  // Changes between the people of the room and the page's own, who then start afresh.
  function share(isOn) {
    if (isOn === isShared) return;
    isShared = isOn;
    follower.reset();
    if (isOn) return;
    const fresh = create().crossers;
    crossers.forEach((crosser, i) =>
      Object.assign(crosser, { ...fresh[i], ground: null })
    );
  }

  // Takes the bytes of crosserSnapshot.js from the server.
  function receive(bytes) {
    if (isShared) follower.receive(bytes, getNow());
  }

  // Takes the numbers of knockdownMessage.js from the server. Whoever this page has seen falling
  // already does not fall again.
  function receiveKnockdown(numbers) {
    const claim = isShared && readKnockdown(numbers, crossers.length);
    if (!claim) return;
    const crosser = crossers[claim.id];
    if (!crosser.fall) {
      own.throwOver(crosser, claim);
      follower.hold(crosser, getNow());
    }
    follower.confirm(crosser);
  }

  // Moves everybody on by one frame. The first rickshaw is the one of this page.
  function update(rickshaws, dt, vehicles) {
    [rickshaw] = rickshaws;
    if (!isShared) {
      own.update(rickshaws, dt, vehicles);
      return;
    }
    follower.update(dt, getTiming());
    own.meetRickshaw(rickshaw);
  }

  // The server lets everybody hear the horn, and decides who reacts.
  function honk(state, options) {
    if (!isShared) own.honk(state, options);
  }

  return {
    crossers,
    share,
    receive,
    receiveKnockdown,
    update,
    honk,
    getPlacement: own.getPlacement,
    getPeopleOnRoad: own.getPeopleOnRoad,
    getPeopleInTraffic: own.getPeopleInTraffic
  };
}
