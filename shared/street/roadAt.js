import { STREET } from '../config.js';

// The road that a place belongs to with its footpaths, as { path, kerbHalfWidth }: the main road, or one
// of the smaller roads around it. A place that is on none of them counts as on the main road.
export function findRoadAt({ road, network }, { x, z }) {
  const main = { path: road, kerbHalfWidth: STREET.roadHalfWidth };
  if (Math.abs(road.nearest(x, z).offset) < STREET.boundaryOffset) return main;
  const gapTo = ({ path }) => Math.abs(path.nearest(x, z).offset);
  const near = network.routes.filter((route) => gapTo(route) < route.halfWidth);
  return near.sort((one, other) => gapTo(one) - gapTo(other))[0] ?? main;
}
