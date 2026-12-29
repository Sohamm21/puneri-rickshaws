import { STREET } from '../config.js';
import { createRoadGraph, listRoads } from './roadGraph.js';

// Finds the shortest way along the roads of a map, which may be driven in both directions.
export function createRouteFinder(map) {
  const roads = listRoads(map);
  const { nodes, stops } = createRoadGraph(roads);

  // Works out the way to a place `along` the road with this number from everywhere at once, so that
  // `findRoute` has little left to do. For each meeting of roads, `metres` is how far it still is,
  // `roadTo` the road to take from there, and `next` the meeting it leads to, or null for the place.
  function createGuide(road, along) {
    const metres = nodes.map(() => Infinity);
    const roadTo = nodes.map(() => road);
    const next = nodes.map(() => null);
    for (const stop of stops[road]) {
      metres[stop.node] = nodes[stop.node].change + Math.abs(stop.along - along);
    }
    const open = new Set(nodes.keys());
    while (open.size > 0) {
      let nearest = null;
      for (const node of open) {
        if (nearest === null || metres[node] < metres[nearest]) nearest = node;
      }
      open.delete(nearest);
      for (const place of nodes[nearest].places) {
        for (const stop of stops[place.road]) {
          const length =
            nodes[stop.node].change +
            Math.abs(stop.along - place.along) +
            metres[nearest];
          if (length >= metres[stop.node]) continue;
          metres[stop.node] = length;
          roadTo[stop.node] = place.road;
          next[stop.node] = nearest;
        }
      }
    }
    return { road, along, metres, roadTo, next };
  }

  // Metres from a place `along` the road with this number to that of the guide.
  function getMetres(road, along, guide) {
    const straight = road === guide.road ? Math.abs(guide.along - along) : Infinity;
    return stops[road].reduce(
      (least, stop) =>
        Math.min(least, Math.abs(stop.along - along) + guide.metres[stop.node]),
      straight
    );
  }

  // The road that a place is on, as a list of { road, along, gap }, or the nearest one if it is on none.
  // Where roads cross it is the widest, or several that are as wide.
  function locate(x, z) {
    const places = roads.map(({ path, end }, road) => {
      const { distance, offset } = path.nearest(x, z);
      return { road, along: Math.min(distance, end), gap: Math.abs(offset) };
    });
    const on = places.filter(({ road, along, gap }) => {
      const { kerbHalfWidth, end } = roads[road];
      // Who is just past the end of a road is on the one that it runs into.
      const isBeside = along > 0 && along < end;
      return isBeside && gap < kerbHalfWidth + STREET.laneFootpathWidth;
    });
    if (on.length > 0) {
      const widest = Math.max(...on.map(({ road }) => roads[road].kerbHalfWidth));
      return on.filter(({ road }) => roads[road].kerbHalfWidth === widest);
    }
    return [places.reduce((best, place) => (place.gap < best.gap ? place : best))];
  }

  // How far along a road one of its meetings is.
  const findAlong = (node, road) =>
    nodes[node].places.find((place) => place.road === road).along;

  // The stretches of road from a place to the place of the guide, by way of `node` or straight there.
  function listLegs({ road, along }, node, guide) {
    const legs = [];
    let [from, on] = [along, road];
    for (let to = node; ; to = guide.next[to]) {
      const { path } = roads[on];
      if (to === null) return [...legs, { path, from, to: guide.along }];
      legs.push({ path, from, to: findAlong(to, on) });
      on = guide.roadTo[to];
      from = findAlong(to, on);
    }
  }

  // The shortest way from a place { x, z } to that of the guide, as { metres, legs }, or null if no
  // road leads there. Each leg goes along `path` from one distance to another.
  function findRoute({ x, z }, guide) {
    let best = null;
    // The way to the middle of the road counts too, so that a road that only passes by is not chosen.
    const consider = (place, node, metres) => {
      const length = place.gap + metres;
      if (length < (best?.length ?? Infinity)) best = { place, node, metres, length };
    };
    for (const place of locate(x, z)) {
      if (place.road === guide.road) {
        consider(place, null, Math.abs(guide.along - place.along));
      }
      for (const { node, along } of stops[place.road]) {
        consider(place, node, Math.abs(along - place.along) + guide.metres[node]);
      }
    }
    if (!best) return null;
    const { place, node, metres } = best;
    return { metres, legs: listLegs(place, node, guide) };
  }

  return { createGuide, getMetres, findRoute, locate };
}
