import { angleDifference } from '../math.js';

// Vehicles on different trips have no distance along the same road. So each driver sees everything else by
// where it is along their own trip, as laneChoice.js and following.js need it.

// Two directions further apart than this, as the sine of the angle, cross each other.
const ACROSS = 0.35;
// Metres along the same trip in which the distances of two vehicles can be compared at once.
const SAME_STRETCH = 60;

// The ground a vehicle covers on the map, `margin` metres larger on every side.
export function getGround(
  { path, distance, offset, heading, direction, size },
  margin = 0
) {
  const { x, z, yaw } = path.at(distance, offset);
  return {
    x,
    z,
    yaw: yaw + (direction > 0 ? 0 : Math.PI) - heading * direction,
    halfWidth: size.halfWidth + margin,
    halfLength: size.halfLength + margin
  };
}

// The shorter way from one distance to another on a trip that goes round and round.
export function getAlong({ path }, from, to) {
  const along = to - from;
  return path.isLoop ? along - path.length * Math.round(along / path.length) : along;
}

// A `distance` along the path of a driver as it is from where they are: on a trip that goes round, past its end
// if that is the shorter way.
export function getDistanceFrom(viewer, distance) {
  if (!viewer.path?.isLoop) return distance;
  return viewer.distance + getAlong(viewer, viewer.distance, distance);
}

// Half the width of road that something takes up. The corners of a vehicle that is turning stick out.
export function getHalfWidthOnRoad({ halfWidth, halfLength, heading = 0 }) {
  return halfWidth * Math.cos(heading) + halfLength * Math.abs(Math.sin(heading));
}

// Adds to something that a driver sees how much of the road it takes up, which they ask for many times in a step.
function withHalfWidthOnRoad(seen) {
  seen.halfWidthOnRoad = getHalfWidthOnRoad(seen);
  return seen;
}

// Where something is along the way of a driver, or null if that is not on their way.
function locateFor({ path, distance }, { x, z }) {
  if (path.isLoop) return path.locate(x, z, distance);
  const place = path.nearest(x, z);
  return { ...place, yaw: path.at(place.distance).yaw };
}

// Another vehicle as `viewer` sees it, or null if it is not on their way.
export function seeVehicle(viewer, other) {
  if (!viewer.path.isLoop) return other;
  const { size, speed, isWrongWay, needsRoom } = other;
  if (viewer.path === other.path) {
    const along = getAlong(viewer, viewer.distance, other.distance);
    if (Math.abs(along) < SAME_STRETCH) {
      // Not a copy of the whole vehicle, because this is done for every pair in every step.
      return withHalfWidthOnRoad({
        source: other,
        size,
        speed,
        isWrongWay,
        needsRoom,
        distance: viewer.distance + along,
        offset: other.offset,
        direction: other.direction,
        velocity: other.velocity,
        heading: other.heading,
        halfWidth: other.halfWidth,
        halfLength: other.halfLength
      });
    }
  }
  const place = locateFor(viewer, other.place);
  if (!place) return null;
  const turn = angleDifference(place.yaw, other.place.yaw);
  const [cos, sine] = [Math.cos(turn), Math.sin(turn)];
  const sin = Math.abs(sine);
  const isAcross = sin > ACROSS;
  const { halfWidth, halfLength } = size;
  return withHalfWidthOnRoad({
    source: other,
    size,
    speed,
    isWrongWay,
    needsRoom,
    distance: place.distance,
    offset: place.offset,
    direction: cos < 0 ? -1 : 1,
    velocity: speed * cos,
    heading: isAcross ? 0 : Math.asin(sine),
    // Somebody who crosses takes up as much of the road as they are long.
    halfWidth: isAcross ? halfWidth * Math.abs(cos) + halfLength * sin : halfWidth,
    halfLength: isAcross ? halfLength * Math.abs(cos) + halfWidth * sin : halfLength
  });
}

// A rickshaw or something lying on the road, wider when it is across it, or null if it is not on the way of
// `viewer`. `footprint` is the exact ground it covers, on a straightened road.
export function seeObstacle(viewer, { x, z, yaw, speed = 0 }, { halfWidth, halfLength }) {
  const place = locateFor(viewer, { x, z });
  if (!place) return null;
  const { distance, offset } = place;
  const turn = angleDifference(place.yaw, yaw);
  const cos = Math.abs(Math.cos(turn));
  const sin = Math.abs(Math.sin(turn));
  return withHalfWidthOnRoad({
    isObstacle: true,
    speed: Math.abs(speed),
    footprint: { halfWidth, halfLength, x: offset, z: -distance, yaw: turn },
    distance,
    offset,
    velocity: speed * Math.cos(turn),
    halfLength: halfLength * cos + halfWidth * sin,
    halfWidth: halfWidth * cos + halfLength * sin
  });
}

// Somebody on foot at { x, z }, or null if they are not on the way of `viewer`.
export function seePerson(viewer, person) {
  const place = locateFor(viewer, person);
  return (
    place &&
    withHalfWidthOnRoad({
      isPerson: true,
      distance: place.distance,
      offset: place.offset,
      velocity: 0,
      halfLength: 0.4,
      halfWidth: 0.35
    })
  );
}
