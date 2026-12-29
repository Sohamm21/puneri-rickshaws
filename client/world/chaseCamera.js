import { CAMERA } from '../../shared/config.js';
import { angleDifference, clamp, lerp, smoothingFactor } from '../../shared/math.js';

// Where the camera looks along: the nose, and in a slide partly the way it really travels, so the view
// turns less than the rickshaw. Rivals have no `slip` and `skid`.
function getViewYaw({ yaw, speed, slip = 0, skid = 0 }) {
  const slideAngle = Math.atan2(slip, Math.max(speed, CAMERA.returnMinSpeed));
  return yaw - slideAngle * skid * CAMERA.slideShare;
}

// Follows behind the rickshaw. Dragging orbits around it, and the view returns behind once
// the player lets go and is driving, so they can always see the road. Whoever looks around starts from the
// view they had, and the rickshaw stays where it was in the picture. `frame` is one
// of the frames of CAMERA.
export function createChaseCamera(camera, initialYaw = 0, frame = CAMERA.usualFrame) {
  const { distanceShare, pitchShare, lookDown } = frame;
  let view = CAMERA;
  let followYaw = initialYaw;
  let orbitYaw = 0;
  let pitch = CAMERA.pitch * pitchShare;
  let distance = CAMERA.distance * distanceShare;
  // How much closer than usual a building is forcing the camera.
  let wallPull = 0;
  let timeSinceDrag = Infinity;
  // How far the bike has got ahead of the camera to the right, and where it was in the last frame.
  let sideLag = 0;
  let lastPlace = null;

  function applyInput(input, dt) {
    orbitYaw = angleDifference(0, orbitYaw - input.dragX * CAMERA.dragSensitivity);
    pitch = clamp(
      pitch + input.dragY * CAMERA.dragSensitivity,
      CAMERA.minPitch,
      CAMERA.maxPitch
    );
    distance = clamp(
      distance * Math.exp(input.scroll * CAMERA.zoomSensitivity),
      view.minDistance * distanceShare,
      CAMERA.maxDistance
    );
    timeSinceDrag = input.isDragging ? 0 : timeSinceDrag + dt;
  }

  function returnBehind(speed, dt) {
    const isDriving = Math.abs(speed) > CAMERA.returnMinSpeed;
    if (!isDriving || timeSinceDrag < CAMERA.returnDelay) return;
    const amount = smoothingFactor(CAMERA.returnRate, dt);
    orbitYaw = lerp(orbitYaw, 0, amount);
    pitch = lerp(pitch, view.pitch * pitchShare, amount);
  }

  function avoidBuildings(clearDistance, dt) {
    const clear = (clearDistance - CAMERA.wallGap) / Math.cos(pitch);
    const wanted = Math.min(distance, Math.max(CAMERA.closestToWall, clear));
    const wantedPull = distance - wanted;
    const rate = wantedPull > wallPull ? CAMERA.moveInRate : CAMERA.moveOutRate;
    wallPull = lerp(wallPull, wantedPull, smoothingFactor(rate, dt));
    return distance - wallPull;
  }

  // Lets what is followed move off the middle of the picture as it goes sideways, by up to `most` metres.
  // Returns how far the camera has to stay behind to the right.
  function lagSideways({ x, z }, right, dt) {
    const { rate, most } = view.sideways;
    if (most === 0) return 0;
    if (lastPlace && dt > 0) {
      const speed = ((x - lastPlace.x) * right.x + (z - lastPlace.z) * right.z) / dt;
      sideLag = lerp(sideLag, speed / rate, smoothingFactor(rate, dt));
    }
    lastPlace = { x, z };
    return -most * Math.tanh(sideLag / most);
  }

  // `getClearDistance(x, z, dx, dz)` tells how far it is to the first building that way.
  function update(target, input, dt, getClearDistance = () => Infinity) {
    applyInput(input, dt);
    returnBehind(target.speed, dt);
    const viewYaw = getViewYaw(target);
    followYaw +=
      angleDifference(followYaw, viewYaw) * smoothingFactor(view.followRate, dt);

    const yaw = followYaw + orbitYaw;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const visibleDistance = avoidBuildings(
      getClearDistance(target.x, target.z, -forwardX, -forwardZ),
      dt
    );
    const flatDistance = visibleDistance * Math.cos(pitch);
    const lookAhead = CAMERA.lookAhead * Math.cos(pitch);
    const lookY = target.y + view.lookHeight;
    const right = { x: -forwardZ, z: forwardX };
    const lag = lagSideways(target, right, dt);
    // Close to a wall there is no room beside it either.
    const beside = lag + (view.beside * visibleDistance) / distance;

    camera.position.set(
      target.x - forwardX * flatDistance + right.x * beside,
      lookY + visibleDistance * Math.sin(pitch),
      target.z - forwardZ * flatDistance + right.z * beside
    );
    camera.lookAt(
      target.x + forwardX * lookAhead + right.x * lag,
      lookY - lookDown,
      target.z + forwardZ * lookAhead + right.z * lag
    );
  }

  // Stands right behind the rickshaw at once, without swinging round to it.
  function reset(yaw) {
    followYaw = yaw;
    orbitYaw = 0;
    wallPull = 0;
    timeSinceDrag = Infinity;
    sideLag = 0;
    lastPlace = null;
  }

  // Follows something of another size. `newView` is CAMERA or a variation of it.
  function setView(newView) {
    if (newView === view) return;
    view = newView;
    distance = view.distance * distanceShare;
    pitch = view.pitch * pitchShare;
  }

  return { update, reset, setView };
}
