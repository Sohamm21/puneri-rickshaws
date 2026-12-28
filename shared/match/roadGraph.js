import { STREET } from '../config.js';

// Metres between two places where a road is looked at to find the others that it meets.
const STEP = 2;
// Metres that the middle of a road may stay away from the tar of another one that it still meets.
const MEETING_ROOM = 1;
// Roads that share more metres than this run along each other, and are joined at both ends of that.
const LONG_MEETING = 25;
// Metres that going over to another road counts at least, so that going straight on wins a draw.
const LEAST_CHANGE = 0.1;

// All roads of a map in one form, the main road first. `start` and `end` are how far along it can be
// driven.
export function listRoads({ road, lanes, network }) {
  return [
    {
      path: road,
      kerbHalfWidth: STREET.roadHalfWidth,
      ...(road.hasDeadEnds && { start: road.start, end: road.end })
    },
    ...lanes,
    ...network.routes
  ].map(({ path, kerbHalfWidth, start = 0, end }) => ({
    path,
    kerbHalfWidth,
    start,
    end: end ?? path.length
  }));
}

// Where two roads meet, as { along, otherAlong, gap }: metres along each of them, and between
// their middles.
function findMeetings(road, other) {
  const meetings = [];
  let run = [];
  // Joins the roads where their middles are closest, or at both ends if they share a long stretch.
  function closeRun() {
    if (run.length === 0) return;
    const [first, last] = [run[0], run.at(-1)];
    if (last.along - first.along > LONG_MEETING) meetings.push(first, last);
    else meetings.push(run.reduce((best, spot) => (spot.gap < best.gap ? spot : best)));
    run = [];
  }
  const count = Math.ceil((road.end - road.start) / STEP);
  for (let i = 0; i <= count; i++) {
    const along = road.start + (i / count) * (road.end - road.start);
    const { x, z } = road.path.at(along);
    const { distance, offset } = other.path.nearest(x, z);
    const gap = Math.abs(offset);
    const isMeeting = gap < other.kerbHalfWidth + MEETING_ROOM && distance <= other.end;
    if (isMeeting) run.push({ along, otherAlong: distance, gap });
    else closeRun();
  }
  closeRun();
  return meetings;
}

// The places where the roads meet. Each of the `nodes` has the two `places` { road, along },
// where `road` is a number of the list, and the metres of `change` between them. `stops` lists for each road the { node, along } that are on it.
export function createRoadGraph(roads) {
  const nodes = [];
  const stops = roads.map(() => []);
  for (let i = 0; i < roads.length; i++) {
    for (let j = i + 1; j < roads.length; j++) {
      // Walking along the shorter one takes less time.
      const [road, other] = roads[i].end <= roads[j].end ? [i, j] : [j, i];
      for (const { along, otherAlong, gap } of findMeetings(roads[road], roads[other])) {
        const node = nodes.length;
        nodes.push({
          places: [
            { road, along },
            { road: other, along: otherAlong }
          ],
          change: Math.max(LEAST_CHANGE, gap)
        });
        stops[road].push({ node, along });
        stops[other].push({ node, along: otherAlong });
      }
    }
  }
  return { nodes, stops };
}
