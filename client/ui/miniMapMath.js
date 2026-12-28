// Metres that the mini map shows from its middle to its edge.
const REACH = 100;
// How far below the middle the player is, as a share of the radius, to see more of what is ahead.
const PLAYER_DROP = 0.35;

// How the mini map lies over the world, for a driving state and a round map of `radius` pixels. Its
// places are { x, y } in pixels from the middle of the map, y downwards, and ahead is always up.
// `matrix` is the same as the six numbers of a canvas transform, for world metres x and z.
export function createMapView({ x, z, yaw }, radius) {
  const scale = radius / REACH;
  const player = { x: 0, y: radius * PLAYER_DROP };
  const [cos, sin] = [Math.cos(yaw) * scale, Math.sin(yaw) * scale];
  const shiftX = player.x - x * cos + z * sin;
  const shiftY = player.y - x * sin - z * cos;
  return {
    player,
    matrix: [cos, sin, -sin, cos, shiftX, shiftY],
    toMap: (place) => ({
      x: place.x * cos - place.z * sin + shiftX,
      y: place.x * sin + place.z * cos + shiftY
    })
  };
}

// Whether a place of the map is within `reach` pixels of its middle.
export function isOnMap({ x, y }, reach) {
  return Math.hypot(x, y) <= reach;
}

// Keeps a place of the map within `reach` pixels of its middle. What is further away moves to that
// edge, in the direction in which the `player` sees it.
export function stickToEdge(place, player, reach) {
  if (isOnMap(place, reach)) return place;
  const [dx, dy] = [place.x - player.x, place.y - player.y];
  // Where the line from the player to the place crosses the circle.
  const squared = dx * dx + dy * dy;
  const half = player.x * dx + player.y * dy;
  const rest = player.x ** 2 + player.y ** 2 - reach ** 2;
  const share = (-half + Math.sqrt(half * half - squared * rest)) / squared;
  return { x: player.x + dx * share, y: player.y + dy * share };
}

// Where on the edge north is.
export function findNorth({ yaw }, reach) {
  return { x: Math.sin(yaw) * reach, y: -Math.cos(yaw) * reach };
}
