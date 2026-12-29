import { PEOPLE, STREET } from '../../../shared/config.js';
import { clamp, lerp } from '../../../shared/math.js';
import {
  createStride,
  easeVelocity,
  slowDownFor,
  takeSteps,
  turnTowards
} from '../../../shared/people/bodyMotion.js';
import { BODY_ROOM } from '../../../shared/people/crosserPlaces.js';
import {
  describeRickshaw,
  isTouching,
  seenFrom
} from '../../../shared/people/crosserRickshaws.js';
import {
  getVisibility,
  isLying,
  startFall,
  updateFall
} from '../../../shared/people/fallenPerson.js';
import { createLook } from '../../../shared/people/personLook.js';
import { createRandom } from '../../../shared/random.js';
import { TREE_TRUNK_RADIUS } from '../../../shared/street/streetLayout.js';
import { PERSON_KINDS } from '../street/personModel.js';

const { accident: ACCIDENT, crossing: CROSSING, routes: CROWDS } = PEOPLE;
const SEED = 416;
const MIN_PATH_LENGTH = 8;
// How far a metre along the road has to lead along the footpath on the inside of a bend.
const LEAST_STEP = 0.5;
// Metres before the end of a footpath where people turn round, and that they never go beyond.
const TURN_ROOM = 1.2;
const END_ROOM = 0.3;
// Metres from the wall behind the footpath to the two lanes that people walk in. Trees, lamps and
// those who stand about keep to the kerb.
const OUTER_LANE = 0.35;
const INNER_LANE = 0.95;
// Metres from the kerb to somebody standing there, and how wide a footpath has to be for that.
const STANDING_ROOM = 0.25;
const LEAST_STANDING_WIDTH = 1.5;
// Metres that a trunk or a post needs around it.
const THING_ROOM = 0.8;
// The least metres to either edge of the footpath.
const EDGE_ROOM = 0.28;
// Metres between a trunk and the middle of whoever walks past it.
const TRUNK_GAP = 0.22;
// Metres before and after a trunk in which people keep clear of it, and in which nobody stands if they
// have to walk along the kerb for that.
const TRUNK_LENGTH = 2.4;
const TIGHT_LENGTH = 4.5;
// Metres before and after a trunk in which nobody changes to its other side any more, and how far past
// its middle a lane still counts as the inner one.
const TRUNK_SIDE_LENGTH = 1;
const SIDE_ROOM = 0.15;
// The least metres from the kerb of somebody between a trunk and the road.
const KERB_ROOM = 0.2;
const YOUNG_LOOKS = PERSON_KINDS.flatMap(({ hasBackpack }, i) =>
  hasBackpack ? [i] : []
);
const YOUNG_SHARE = 0.8;
// How far a body that lies on the footpath reaches.
const LYING_ROOM = 1.6;
// Metres beyond the view in which people still move, so that they can turn round there.
const HIDDEN_REACH = 6;
const LEAST_TURNING_SPEED = 0.15;

// Leaves out the inside of sharp bends, where a footpath folds up and people would end up in each
// other, and corners where a rounded kerb takes it away under their feet. `isFootpath` says whether a
// { x, z } is on one. Returns the parts that are left.
function cutCorners({ path, kerbHalfWidth, halfWidth }, { side, from, to }, isFootpath) {
  const isWhole = (along) =>
    [kerbHalfWidth + EDGE_ROOM, halfWidth - EDGE_ROOM].every((offset) =>
      isFootpath(path.at(along, side * offset))
    );
  const isFolded = (along) =>
    [kerbHalfWidth, halfWidth].some((offset) => {
      const here = path.at(along, side * offset);
      const next = path.at(along + 1, side * offset);
      const ahead =
        -(next.x - here.x) * Math.sin(here.yaw) - (next.z - here.z) * Math.cos(here.yaw);
      return ahead < LEAST_STEP;
    });
  const parts = [];
  let start = from;
  for (let along = from; along + 1 < to; along++) {
    if (!isFolded(along) && isWhole(along) && isWhole(along + 1)) continue;
    parts.push({ side, from: start, to: along });
    start = along + 1;
  }
  return [...parts, { side, from: start, to }];
}

// The parts of a route's footpaths where no other road or footpath crosses, as { side, from, to }.
export function findFootpaths(route, isFootpath) {
  const { kerbs, walls } = route;
  return kerbs.flatMap((kerb) =>
    walls
      .filter(({ side }) => side === kerb.side)
      .map(({ side, from, to }) => ({
        side,
        from: Math.max(from, kerb.from),
        to: Math.min(to, kerb.to)
      }))
      .flatMap((part) => cutCorners(route, part, isFootpath))
      .filter(({ from, to }) => to - from >= MIN_PATH_LENGTH)
  );
}

// The trees on one side of a route, as { distance, offset, inner, outer, isTight, isClosed }. `inner` and
// `outer` are where people walk past it, beside the road and beside the wall. `isTight` says that the
// inner lane leads through it, and `isClosed` that nobody fits between it and the wall.
function findTrunks({ path, kerbHalfWidth, halfWidth }, side, trees) {
  return trees.flatMap(({ x, z, scale }) => {
    const nearest = path.nearest(x, z);
    const { distance } = nearest;
    const offset = side * nearest.offset;
    const isOnFootpath = offset > kerbHalfWidth && offset < halfWidth;
    if (!isOnFootpath || distance <= 0 || distance >= path.length) return [];
    const room = TREE_TRUNK_RADIUS * scale + TRUNK_GAP;
    const inner = Math.max(kerbHalfWidth + KERB_ROOM, offset - room);
    const isTight = offset + room > halfWidth - INNER_LANE;
    const isClosed = offset + room > halfWidth - EDGE_ROOM + 0.05;
    const outer = Math.min(offset + room, halfWidth - EDGE_ROOM);
    return [{ distance, offset, inner, outer, isTight, isClosed }];
  });
}

// Splits a footpath at the trees that nobody can get past.
function splitAtTrunks({ side, from, to }, trunks) {
  const closed = trunks
    .filter(({ distance, isClosed }) => isClosed && distance > from && distance < to)
    .sort((one, other) => one.distance - other.distance);
  const parts = [];
  let start = from;
  for (const { distance } of closed) {
    parts.push({ side, from: start, to: distance - END_ROOM });
    start = distance + END_ROOM;
  }
  return [...parts, { side, from: start, to }].filter(
    (part) => part.to - part.from >= MIN_PATH_LENGTH
  );
}

// How many people a route has and what they look like: { spacing, isYoung }.
function getCrowd({ kind, things }) {
  const { busyness, isYoung = false } = things?.people ?? {};
  return { spacing: CROWDS.spacing[busyness ?? CROWDS.busyness[kind]], isYoung };
}

// Clothes and build. Most people beside a college are students.
function createRouteLook(random, isYoung) {
  const look = createLook(random);
  if (!isYoung || random() > YOUNG_SHARE) return look;
  const kind = YOUNG_LOOKS[Math.floor(random() * YOUNG_LOOKS.length)];
  return { ...look, look: (kind + 0.5) / PERSON_KINDS.length };
}

// Where somebody wants to walk or stand, in metres from the middle of the road.
function getHomeOffset({ footpath, isStanding, heading }) {
  if (isStanding) return footpath.kerbHalfWidth + STANDING_ROOM;
  return footpath.halfWidth - (heading > 0 ? OUTER_LANE : INNER_LANE);
}

// Puts somebody straight into their lane where they first walk or stand.
function goHome(walker) {
  walker.distance = walker.home;
  walker.offset = getHomeOffset(walker);
  walker.offset = keepOffTrunks(walker, walker.offset);
}

// Somebody on a footpath. `heading` is 1 along the path of the route and -1 back, `offset` is in metres
// from the middle of the road, and `turn` is 0 for those who face along the path.
function createWalker(footpath, distance, isStanding, isYoung, random) {
  const heading = random() < 0.5 ? 1 : -1;
  const walker = {
    ...createRouteLook(random, isYoung),
    footpath,
    home: distance,
    distance,
    heading,
    isStanding,
    speed: lerp(PEOPLE.minWalkSpeed, PEOPLE.maxWalkSpeed, random()),
    velocity: { along: 0, across: 0 },
    turn: isStanding ? random() * Math.PI * 2 : heading > 0 ? 0 : Math.PI,
    ...createStride(random() * 10),
    // What they do about a horn, as { offset, run, left, keep }.
    escape: null,
    fall: null
  };
  goHome(walker);
  walker.place = findPlace(walker);
  return walker;
}

// Where somebody is on the map, and which way they face.
function findPlace({ footpath, distance, offset, turn, fall }) {
  const { x, z, yaw } = footpath.path.at(distance, footpath.side * offset);
  if (fall) return { x, z, yaw: fall.yaw, fall, visibility: getVisibility(fall) };
  return { x, y: STREET.footpathHeight, z, yaw: yaw + turn };
}

// One stretch of footpath with everybody on it, and the box around them.
function createFootpath(route, { side, from, to }, trunks, things, random) {
  const { path, halfWidth, kerbHalfWidth } = route;
  const { spacing, isYoung } = getCrowd(route);
  const footpath = {
    routeId: route.id,
    path,
    halfWidth,
    kerbHalfWidth,
    side,
    from,
    to,
    trunks: trunks.filter(({ distance }) => distance > from && distance < to),
    near: []
  };
  const hasStandingRoom = halfWidth - kerbHalfWidth >= LEAST_STANDING_WIDTH;
  const walkers = [];
  let distance = from + TURN_ROOM + random() * spacing;
  while (distance < to - TURN_ROOM) {
    const spot = path.at(distance, side * (kerbHalfWidth + STANDING_ROOM));
    const isFree =
      things.every(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) > THING_ROOM) &&
      !trunks.some(
        (trunk) => trunk.isTight && Math.abs(trunk.distance - distance) < TIGHT_LENGTH
      );
    const isStanding = hasStandingRoom && isFree && random() < PEOPLE.standingShare;
    walkers.push(createWalker(footpath, distance, isStanding, isYoung, random));
    distance += spacing * (0.3 + random() * 1.4);
  }
  const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (let along = from; along < to + 5; along += 5) {
    const { x, z } = path.at(Math.min(along, to), side * halfWidth);
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    box.minZ = Math.min(box.minZ, z);
    box.maxZ = Math.max(box.maxZ, z);
  }
  return Object.assign(footpath, { walkers, box });
}

// Whether a place is less than `reach` metres from a box.
function isNearBox({ minX, maxX, minZ, maxZ }, { x, z }, reach) {
  return x > minX - reach && x < maxX + reach && z > minZ - reach && z < maxZ + reach;
}

// How fast somebody may walk on in `direction` without going through whoever is in front of them.
function getFreeSpeed(walker, direction, wanted) {
  let speed = wanted;
  for (const other of walker.footpath.near) {
    if (other === walker) continue;
    const gap = (other.distance - walker.distance) * direction;
    if (gap <= 0) continue;
    const beside = Math.abs(other.offset - walker.offset);
    if (other.fall) {
      if (gap < LYING_ROOM && beside < 1) speed = 0;
      continue;
    }
    if (gap >= PEOPLE.personalSpace || beside >= PEOPLE.bodyWidth - 0.1) continue;
    const share = gap < PEOPLE.bodyWidth ? 0 : 0.9;
    speed = Math.min(speed, Math.max(0, other.velocity.along * direction * share));
  }
  return speed;
}

// Whether the lane that somebody would walk back in is free where they turn round.
function canTurnRound(walker) {
  const { behind, ahead } = PEOPLE.turnRoom;
  return walker.footpath.near.every((other) => {
    if (other === walker || other.isStanding || other.heading === walker.heading)
      return true;
    const gap = (other.distance - walker.distance) * -walker.heading;
    return gap < -behind || gap > ahead;
  });
}

// Keeps a wanted place on the footpath out of the trees beside somebody, on the side where they are.
function keepOffTrunks({ footpath, distance, offset }, wanted) {
  const trunk = footpath.trunks.find(
    (one) => Math.abs(one.distance - distance) < TRUNK_LENGTH
  );
  if (!trunk) return wanted;
  // Right beside it nobody can change sides any more.
  const isBeside = Math.abs(trunk.distance - distance) < TRUNK_SIDE_LENGTH;
  return (isBeside ? offset : wanted) < trunk.offset + SIDE_ROOM
    ? Math.min(wanted, trunk.inner)
    : Math.max(wanted, trunk.outer);
}

// Moves the body on, with its feet and the way it faces. `along` and `offset` are what it wants.
function move(walker, along, offset, isHurrying, dt) {
  const { footpath, velocity } = walker;
  const fastest = isHurrying ? CROWDS.dodgeSpeed : CROWDS.laneSpeed;
  const missing = keepOffTrunks(walker, offset) - walker.offset;
  const across = Math.abs(missing) < 0.02 ? 0 : clamp(missing * 4, -fastest, fastest);
  const acceleration = isHurrying ? CROSSING.acceleration : PEOPLE.acceleration;
  easeVelocity(velocity, { along, across }, acceleration * dt);
  walker.distance = clamp(
    walker.distance + velocity.along * dt,
    footpath.from + END_ROOM,
    footpath.to - END_ROOM
  );
  walker.offset = clamp(
    walker.offset + velocity.across * dt,
    footpath.kerbHalfWidth + KERB_ROOM,
    footpath.halfWidth - EDGE_ROOM
  );
  const speed = Math.hypot(velocity.along, velocity.across);
  if (speed > LEAST_TURNING_SPEED) {
    const wantedTurn = Math.atan2(-footpath.side * velocity.across, velocity.along);
    const turnRate = isHurrying ? CROSSING.turnRate : PEOPLE.turnRate * 1.6;
    walker.turn = turnTowards(walker.turn, wantedTurn, turnRate, dt);
  }
  takeSteps(walker, speed, dt);
}

// Whether somebody is walking off to where nobody sees them. They would stop there for good, and a
// street that a player stays in would slowly empty.
function isLeavingView({ footpath, distance, heading, place }, viewer) {
  const { x, z } = place;
  if ((x - viewer.x) ** 2 + (z - viewer.z) ** 2 < PEOPLE.viewDistance ** 2) return false;
  // Nobody turns round into a tree.
  const isAtTrunk = footpath.trunks.some(
    (trunk) => Math.abs(trunk.distance - distance) < TRUNK_LENGTH
  );
  if (isAtTrunk) return false;
  const next = footpath.path.at(distance + heading, footpath.side * footpath.halfWidth);
  const now = footpath.path.at(distance, footpath.side * footpath.halfWidth);
  return (next.x - now.x) * (x - viewer.x) + (next.z - now.z) * (z - viewer.z) > 0;
}

// Strolls to the end of the footpath and back, or stands at the kerb.
function stroll(walker, viewer, dt) {
  const { footpath, distance } = walker;
  if (walker.isStanding) {
    move(walker, 0, getHomeOffset(walker), false, dt);
    return;
  }
  const remaining =
    walker.heading > 0 ? footpath.to - distance : distance - footpath.from;
  const isAtEnd = remaining <= TURN_ROOM || isLeavingView(walker, viewer);
  const isWaiting = isAtEnd && !canTurnRound(walker);
  if (isAtEnd && !isWaiting) walker.heading = -walker.heading;
  const speed = isWaiting ? 0 : getFreeSpeed(walker, walker.heading, walker.speed);
  move(walker, walker.heading * speed, getHomeOffset(walker), false, dt);
}

// Steps aside for a horn, or runs ahead of the rickshaw if there is nowhere to step to.
function dodge(walker, dt) {
  const { escape, footpath, distance } = walker;
  escape.left -= dt;
  const { run } = escape;
  const remaining = run > 0 ? footpath.to - distance : distance - footpath.from;
  const wanted = run === 0 ? 0 : slowDownFor(remaining - 1, CROSSING.hurrySpeed, 8);
  move(walker, run * getFreeSpeed(walker, run, wanted), escape.offset, true, dt);
  if (escape.left <= 0) walker.escape = null;
}

// Decides how somebody gets out of the way of a rickshaw that comes straight at them.
function planEscape({ footpath, distance, offset }, rickshaw) {
  const { path, side, kerbHalfWidth, halfWidth } = footpath;
  const room = rickshaw.halfWidth + BODY_ROOM + CROWDS.horn.room;
  const isClear = (candidate) =>
    Math.abs(seenFrom(rickshaw, path.at(distance, side * candidate)).across) > room;
  const free = [offset, halfWidth - EDGE_ROOM, kerbHalfWidth + EDGE_ROOM]
    .filter(isClear)
    .sort((one, other) => Math.abs(one - offset) - Math.abs(other - offset));
  const timing = {
    left: CROSSING.horn.memory,
    keep: CROSSING.horn.memory - CROSSING.commitTime
  };
  if (free.length > 0) return { offset: free[0], run: 0, ...timing };
  const { yaw } = path.at(distance);
  const { forward, travel } = rickshaw;
  const isAlong = -(forward.x * Math.sin(yaw) + forward.z * Math.cos(yaw)) * travel > 0;
  return { offset: halfWidth - EDGE_ROOM, run: isAlong ? 1 : -1, ...timing };
}

// Throws somebody the way the rickshaw was going, and out to the side if a corner hit them.
function knockOver(walker, rickshaw, { across }, random) {
  const speed = rickshaw.speed * ACCIDENT.throwShare;
  const sideways = clamp(across / rickshaw.halfWidth, -1, 1) * 0.45;
  const push = (axis) =>
    speed * (rickshaw.forward[axis] * rickshaw.travel + rickshaw.right[axis] * sideways);
  Object.assign(walker, createStride(walker.stride));
  walker.velocity = { along: 0, across: 0 };
  walker.escape = null;
  walker.fall = startFall({
    velocity: { x: push('x'), z: push('z') },
    yaw: walker.place.yaw,
    pose: random()
  });
}

// Moves somebody by metres on the map, not through the walls on either side of the road.
function moveOnMap(walker, moveX, moveZ, nearestEdge) {
  const { path, side, halfWidth } = walker.footpath;
  const { x, z } = path.at(walker.distance, side * walker.offset);
  const { distance, offset } = path.nearest(x + moveX, z + moveZ);
  walker.distance = distance;
  walker.offset = clamp(side * offset, nearestEdge, halfWidth - EDGE_ROOM);
}

// Falls, slides and lies there.
function slideOn(walker, dt) {
  const { x, z } = updateFall(walker.fall, dt);
  if (x !== 0 || z !== 0) moveOnMap(walker, x, z, EDGE_ROOM - walker.footpath.halfWidth);
}

// Pushes somebody aside whom a slow rickshaw touches, and ahead of it if a wall is in the way.
function nudge(walker, rickshaw, { ahead, across }, dt) {
  const side = Math.sign(across) || 1;
  const aside = side * (rickshaw.halfWidth + BODY_ROOM - Math.abs(across));
  const along = Math.sign(ahead) * CROSSING.hurrySpeed * dt;
  const fastest = CROSSING.hurrySpeed * dt;
  const sideways = clamp(aside, -fastest, fastest);
  moveOnMap(
    walker,
    rickshaw.right.x * sideways + rickshaw.forward.x * along,
    rickshaw.right.z * sideways + rickshaw.forward.z * along,
    walker.footpath.kerbHalfWidth + EDGE_ROOM
  );
  const { from, to } = walker.footpath;
  walker.distance = clamp(walker.distance, from + END_ROOM, to - END_ROOM);
}

// The people on the footpaths of `map.network`, who are this page's own like those of pedestrians.js.
// Only the ones within reach of the viewer move. `onKnockdown` is called when the player on this page
// knocks one of them over.
export function createRouteWalkers(map, { onKnockdown = () => {} } = {}) {
  const { network, layout } = map;
  const isFootpath = ({ x, z }) => map.surfaceHeightAt(x, z) === STREET.footpathHeight;
  const random = createRandom(SEED);
  const things = [...layout.trees, ...layout.lamps];
  const footpaths = network.routes.flatMap((route) => {
    const trunks = {
      [-1]: findTrunks(route, -1, layout.trees),
      1: findTrunks(route, 1, layout.trees)
    };
    return findFootpaths(route, isFootpath)
      .flatMap((part) => splitAtTrunks(part, trunks[part.side]))
      .map((part) => createFootpath(route, part, trunks[part.side], things, random));
  });
  const walkers = footpaths.flatMap((footpath) => footpath.walkers);
  // Everybody within reach of the viewer, and everybody who has been knocked over.
  const near = [];
  const fallen = new Set();

  // Finds who is within reach. Everybody else costs one comparison, or none if their footpath is far.
  function findNear(viewer) {
    near.length = 0;
    const reach = PEOPLE.viewDistance + HIDDEN_REACH;
    for (const footpath of footpaths) {
      footpath.near.length = 0;
      if (!isNearBox(footpath.box, viewer, reach)) continue;
      for (const walker of footpath.walkers) {
        const { x, z } = walker.place;
        if ((x - viewer.x) ** 2 + (z - viewer.z) ** 2 > reach ** 2) continue;
        footpath.near.push(walker);
        near.push(walker);
      }
    }
  }

  // Lets somebody meet the rickshaw: knocked over at speed, pushed aside when it is slow.
  function meet(walker, rickshaw, dt) {
    const seen = seenFrom(rickshaw, walker.place);
    if (!isTouching(seen, BODY_ROOM, rickshaw)) return;
    if (rickshaw.speed <= ACCIDENT.knockdownSpeed) {
      nudge(walker, rickshaw, seen, dt);
      return;
    }
    knockOver(walker, rickshaw, seen, random);
    fallen.add(walker);
    onKnockdown(walker);
  }

  // Lets somebody lie there. Someone new walks where they came from once nobody can see it.
  function lie(walker, viewer, dt) {
    const { fall, footpath, home } = walker;
    slideOn(walker, dt);
    const { lyingTime, fadeTime, returnDelay } = ACCIDENT;
    if (fall.stillFor > lyingTime + fadeTime + returnDelay) {
      const { x, z } = footpath.path.at(home, footpath.side * footpath.halfWidth);
      if (Math.hypot(x - viewer.x, z - viewer.z) > PEOPLE.viewDistance) {
        fallen.delete(walker);
        Object.assign(walker, { fall: null, ground: null });
        goHome(walker);
        walker.turn = walker.heading > 0 ? 0 : Math.PI;
      }
    }
    walker.place = findPlace(walker);
  }

  // Moves everybody near on by one frame. `rickshaw` is the driving state of the player on this page.
  function update(rickshaw, dt) {
    findNear(rickshaw);
    if (dt <= 0) return;
    for (const walker of fallen) lie(walker, rickshaw, dt);
    if (near.length === 0) return;
    const described = describeRickshaw(near[0].footpath.path, rickshaw);
    for (const walker of near) {
      if (walker.fall) continue;
      if (walker.escape) dodge(walker, dt);
      else stroll(walker, rickshaw, dt);
      walker.place = findPlace(walker);
      meet(walker, described, dt);
      walker.place = findPlace(walker);
    }
  }

  // Lets everybody whom a rickshaw comes straight at hear its horn. The odd one does not care, unless
  // it is a bang.
  function honk(state, { isBang = false } = {}) {
    if (near.length === 0) return;
    const rickshaw = describeRickshaw(near[0].footpath.path, state);
    const { reach, ignoredShare } = CROSSING.horn;
    for (const walker of near) {
      if (walker.fall) continue;
      const { ahead, across } = seenFrom(rickshaw, walker.place);
      const isMeant =
        ahead > 0 && ahead < reach && Math.abs(across) < CROWDS.horn.reachAcross;
      if (!isMeant || (random() < ignoredShare && !isBang)) continue;
      // Nobody changes their mind at once when the horn sounds again.
      if (walker.escape?.left > walker.escape?.keep) continue;
      walker.escape = planEscape(walker, rickshaw);
      if (walker.escape.run !== 0) walker.heading = walker.escape.run;
    }
  }

  // Everyone lying where a wheel could go over them.
  function getPeopleOnRoad() {
    return [...fallen]
      .filter(({ fall }) => isLying(fall) && getVisibility(fall) > 0.5)
      .map(({ place: { x, z }, fall }) => ({ x, z, direction: fall.direction }));
  }

  return {
    walkers,
    near,
    fallen,
    update,
    honk,
    getPlacement: ({ place }) => place,
    getPeopleOnRoad
  };
}
