// Only for building the game, and never part of the published page: a camera to look at any thing on the street
// from close by. docs/QUALITY.md says how to use it, from the console of the browser as `window.inspect`.

const RADIANS = Math.PI / 180;

// `onLook` puts the player's vehicle at { x, z, yaw }, because people and detail follow the player. `stage` are the parts
// of the game that the film camera of tools/film/ moves by itself.
export function createInspector({
  camera,
  renderer,
  map,
  traffic,
  getRivals,
  onLook,
  stage
}) {
  // Returns the { x, y, z, yaw } to look at now, or null while the game has its own camera.
  let findTarget = null;
  let view = null;

  // Looks at what `find` returns from `distance` metres away. `angle` goes round it in degrees: 0 is in front, 90 at
  // its left side and 180 behind. `height` is that of the camera, and `aim` that of the middle of the picture.
  function look(find, { distance = 4, angle = 150, height = 1.3, aim = 0.7 } = {}) {
    findTarget = find;
    view = { distance, angle, height, aim };
    const { x, z, yaw = 0 } = find();
    // Out of the picture, behind the camera.
    const away = yaw + angle * RADIANS;
    const behind = distance + 6;
    onLook({ x: x - Math.sin(away) * behind, z: z - Math.cos(away) * behind, yaw });
  }

  // Puts the camera in its place. Called after the game has placed it and before the picture is drawn.
  function update() {
    window.inspect.onDraw?.();
    const target = findTarget?.();
    // Another player may have left.
    if (!target) return;
    const { x, y = 0, z, yaw = 0 } = target;
    const { distance, angle, height, aim } = view;
    const away = yaw + angle * RADIANS;
    camera.position.set(
      x - Math.sin(away) * distance,
      y + height,
      z - Math.cos(away) * distance
    );
    camera.lookAt(x, y + aim, z);
    camera.updateMatrixWorld();
  }

  // The moving vehicles of a kind of TRAFFIC.kinds that are on the road.
  const listMoving = (kind) =>
    traffic.vehicles.filter((vehicle) => vehicle.kind === kind && !vehicle.isAway);

  window.inspect = {
    map,
    stage: { ...stage, camera, renderer, traffic },
    // Any place { x, z } with an optional y and yaw.
    place: (place, options) => look(() => place, options),
    parkedCar: (index, options) => look(() => map.layout.parkedCars[index], options),
    parkedScooter: (index, options) =>
      look(() => map.layout.parkedScooters[index], options),
    // Follows a vehicle while it drives.
    vehicle(kind, index, options) {
      const vehicle = listMoving(kind)[index];
      look(() => traffic.getPlacement(vehicle), options);
    },
    // Follows another player in the same room.
    rival: (index, options) => look(() => getRivals()[index], options),
    // Triangles and draw calls of the last picture, with its shadows, and what the graphics card keeps.
    measure: () => ({
      ...renderer.info.render,
      ...renderer.info.memory,
      programs: renderer.info.programs.length
    }),
    // Set by the film camera, which then puts the camera in its place for each picture.
    onDraw: null,
    // Gives the camera back to the game.
    stop: () => (findTarget = null)
  };

  return { update };
}
