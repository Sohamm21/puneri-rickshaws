import { createDriving } from '../client/rickshaw/driving.js';
import { createSuspension } from '../client/rickshaw/suspension.js';
import { createLead } from '../client/world/rivals/lead.js';
import { createLyingBikes } from '../client/world/rivals/lyingBikes.js';
import { createRivalContact } from '../client/world/rivals/rivalContact.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { createBikeFall, getHitChange } from '../shared/bikeFall.js';
import { BIKE, PHYSICS, RIVALS } from '../shared/config.js';
import { isFlat } from '../shared/lyingBike.js';
import { getPushOut } from '../shared/street/footprint.js';
import { getVehicleNumbers } from '../shared/vehicles.js';

const dt = PHYSICS.timestep;
const PROTECTED_FOR = BIKE.fall.downTime + BIKE.fall.protectedTime;

// Everywhere that somebody was in the last second, if they have driven up to where they are now.
function getPast(driving) {
  const state = driving.getState();
  const { x, z } = driving.getVelocity();
  const steps = Array.from({ length: 1 / dt }, (_, i) => 1 - (i + 1) * dt);
  return steps.map((ago) => ({ ...state, x: state.x - x * ago, z: state.z - z * ago }));
}

// Somebody with a page and a physics world of their own.
async function createPage(id, { place, speed, vehicle = 'auto' }) {
  const world = await createPhysicsWorld();
  const driving = createDriving(world, place, getVehicleNumbers(vehicle));
  const push = { x: -Math.sin(place.yaw) * speed, z: -Math.cos(place.yaw) * speed };
  driving.takeHit({ push, turn: 0 });
  return {
    id,
    vehicle,
    world,
    driving,
    past: getPast(driving),
    fall: vehicle === 'bike' ? createBikeFall() : null,
    // Seconds since the last fall, if there was one.
    sinceFall: Infinity,
    // The crashes that others tell of, the ids of everybody whom they crashed with, how many crashes they told of, and how
    // often they fell.
    inbox: [],
    felt: [],
    told: 0,
    falls: 0,
    // The shoves that it gave to lying bikes and that its own bike felt there, and how high it was thrown up.
    shoves: 0,
    shoved: 0,
    // How far every fall was from the nearest other one, on its own page and on those of others.
    fallGaps: [],
    seenGaps: [],
    lyingIds: new Set(),
    highest: 0
  };
}

// How many metres are between two vehicles { x, z, yaw, halfWidth, halfLength }, to 5 cm. 0 if they touch.
export function getGap(first, second) {
  for (let gap = 0; gap < 5; gap += 0.05) {
    const grown = {
      ...first,
      halfWidth: first.halfWidth + gap,
      halfLength: first.halfLength + gap
    };
    if (getPushOut(grown, second)) return gap;
  }
  return Infinity;
}

// Shows the other players on a page, whose news is `age` steps old, as client/world/rivals/ does it.
function createView(page, others, age, delay) {
  const views = others.map((other) => {
    const lead = createLead();
    const states = other.past.slice(0, -age).map((state) => lead.apply(state, 5, dt));
    return { other, lead, state: states.at(-1) };
  });
  return {
    // Moves everybody on to the latest news.
    update() {
      const { x, z } = page.driving.getState();
      for (const view of views) {
        const heard = view.other.past.at(-age);
        const distance = Math.hypot(heard.x - x, heard.z - z);
        view.state = view.lead.apply(heard, distance, dt);
      }
    },
    getBodies: () =>
      views.map(({ other: { id, vehicle, sinceFall: since, fall }, lead, state }) => {
        // The news of a fall takes as long as all the other news, and is shown when the others are drawn there.
        const sinceFall = since - delay * dt - lead.getBehind();
        return {
          id,
          vehicle,
          state,
          velocity: lead.getVelocity(),
          fallSide: fall?.getSide(),
          isLying: sinceFall >= 0 && sinceFall < BIKE.fall.downTime,
          isFlat: isFlat(sinceFall),
          isSolid: sinceFall < 0 || sinceFall > PROTECTED_FOR,
          hasJustFallen: sinceFall >= 0 && sinceFall < RIVALS.lead.newsTime
        };
      }),
    knock: (id, velocity) =>
      views.find(({ other }) => other.id === id).lead.knock(velocity)
  };
}

// Lets the player of a page feel a crash, as feelRival in client/game.js does. Returns whether they fell.
function feelCrash(page, { closing, away }, rival, canFall) {
  page.felt.push(rival.id);
  if (!page.fall || !canFall) return false;
  const { mass } = getVehicleNumbers(rival.vehicle);
  const change = getHitChange({ closing, away, otherMass: mass });
  if (page.fall.hit(change, page.driving.getState()) !== 'fall') return false;
  fallOver(page);
  return true;
}

// The bike of a page goes down to the side that its `fall` says.
function fallOver(page) {
  page.falls += 1;
  page.sinceFall = 0;
  page.driving.spinOut(page.fall.getSide());
}

// What lies on the road for a page, and the springs that climb over it, as client/game.js puts them together.
// `send(id, numbers)` takes a shove to the page of somebody else.
function createLying(page, view, send) {
  const { driving, fall } = page;
  const lying = createLyingBikes({
    driving,
    getBodies: view.getBodies,
    knock: view.knock,
    getVehicle: () => page.vehicle,
    getFall: () => ({
      isDown: Boolean(fall?.isDown()),
      timeLeft: BIKE.fall.downTime - page.sinceFall
    }),
    onShove(id, numbers) {
      page.shoves += 1;
      send(id, numbers);
    }
  });
  const onHit = (hit) => {
    driving.hitBump(hit);
    const isThrown = lying.getClimbed().some(({ isThrowing }) => isThrowing);
    if (!isThrown || fall.isProtected()) return;
    fall.goOver(1);
    fallOver(page);
  };
  const suspension = createSuspension({ onHit }, getVehicleNumbers(page.vehicle));
  return {
    receive: lying.receive,
    update() {
      lying.update(dt);
      suspension.update(driving.getState(), lying.getClimbed(), dt);
      page.highest = Math.max(page.highest, suspension.read(1).lift);
    }
  };
}

// Notes how far everybody who goes down on a page in this step is from the nearest other one there.
function watchFalls(page, bodies, hasFallen) {
  const own = page.driving.getState();
  const all = [{ id: page.id, state: own }, ...bodies];
  const getNearest = (id, state) =>
    Math.min(
      ...all.filter((other) => other.id !== id).map((other) => getGap(state, other.state))
    );
  if (hasFallen) page.fallGaps.push(getNearest(page.id, own));
  for (const { id, state, isLying } of bodies) {
    if (isLying && !page.lyingIds.has(id)) page.seenGaps.push(getNearest(id, state));
    if (isLying) page.lyingIds.add(id);
    else page.lyingIds.delete(id);
  }
}

// Lets the pages of several players run side by side. Each player is { place, speed, vehicle } with a function
// `drive(time, pages)` that returns their { throttle, steer }, `isDown` for a bike that lies there from the start, and `mute` for a page that tells nobody of a crash. `delay` is how many steps every message is on its way.
// Returns the `pages`, the `states` at the end, and `closest`: how near two middles come on any page, which is what the
// players see. `past` of a page has where they were in every step.
export async function drivePages(players, { seconds = 2, delay = 0 } = {}) {
  const pages = [];
  // One after the other, or the physics engine would be set up twice.
  for (const [i, player] of players.entries()) pages.push(await createPage(i, player));
  pages.forEach((page, i) => {
    if (!players[i].isDown) return;
    page.fall.goOver(1);
    fallOver(page);
  });
  const age = Math.round(RIVALS.showDelay / dt) + delay;
  const views = pages.map((page) =>
    createView(
      page,
      pages.filter((other) => other !== page),
      age,
      delay
    )
  );
  const contacts = pages.map((page, i) =>
    createRivalContact({
      driving: page.driving,
      getBodies: views[i].getBodies,
      knock: views[i].knock,
      getVehicle: () => page.vehicle,
      isSolid: () => !page.fall?.isProtected(),
      onCrash(id, numbers) {
        page.told += 1;
        if (!players[i].mute) pages[id].inbox.push({ from: i, numbers, age: 0 });
      },
      onFeel: (crash, rival, canFall) => feelCrash(page, crash, rival, canFall)
    })
  );
  const lying = pages.map((page, i) =>
    createLying(page, views[i], (id, numbers) =>
      pages[id].inbox.push({ from: i, numbers, age: 0, isShove: true })
    )
  );
  let closest = Infinity;
  for (let step = 0; step < seconds / dt; step++) {
    pages.forEach((page, i) => {
      const { driving, world, inbox } = page;
      views[i].update();
      const fallsBefore = page.falls;
      const input = players[i].drive?.(step * dt, pages) ?? { throttle: 0, steer: 0 };
      driving.update(page.fall?.getControls(input) ?? input, dt);
      world.step();
      contacts[i].update(dt);
      lying[i].update();
      for (const message of inbox) message.age += 1;
      while (inbox[0]?.age > delay) {
        const message = inbox.shift();
        if (!message.isShove) contacts[i].receive(message);
        else if (lying[i].receive(message)) page.shoved += 1;
      }
      page.fall?.update(driving.getState().speed, dt);
      watchFalls(page, views[i].getBodies(), page.falls > fallsBefore);
      page.sinceFall += dt;
      const { x, z } = driving.getState();
      for (const { state } of views[i].getBodies())
        closest = Math.min(closest, Math.hypot(state.x - x, state.z - z));
    });
    for (const { past, driving } of pages) past.push(driving.getState());
  }
  const states = pages.map(({ driving }) => driving.getState());
  for (const { world } of pages) world.free();
  return { pages, states, closest };
}
