import { CAMERA } from '../../shared/config.js';
import { angleDifference, clamp, lerp, smoothingFactor } from '../../shared/math.js';

// Follows behind the rickshaw. Dragging orbits around it, and the view returns behind once
// the player lets go and is driving, so they can always see the road. Normally it looks at the road
// ahead, but whoever looks around has the rickshaw in the middle.
export function createChaseCamera(camera, initialYaw = 0) {
  let view = CAMERA;
  let followYaw = initialYaw;
  let orbitYaw = 0;
  let pitch = CAMERA.pitch;
  let distance = CAMERA.distance;
  // How much closer than usual a building is forcing the camera.
  let wallPull = 0;
  let timeSinceDrag = Infinity;
  // Whether the player has turned the view, and how far it has moved on to the rickshaw, from 0 to 1.
  let isLookingAround = false;
  let centred = 0;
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
      view.minDistance,
      CAMERA.maxDistance
    );
    if (input.dragX !== 0 || input.dragY !== 0) isLookingAround = true;
    timeSinceDrag = input.isDragging ? 0 : timeSinceDrag + dt;
  }

  function returnBehind(speed, dt) {
    const isDriving = Math.abs(speed) > CAMERA.returnMinSpeed;
    if (!isDriving || timeSinceDrag < CAMERA.returnDelay) return;
    isLookingAround = false;
    const amount = smoothingFactor(CAMERA.returnRate, dt);
    orbitYaw = lerp(orbitYaw, 0, amount);
    pitch = lerp(pitch, view.pitch, amount);
  }

  // Brings the rickshaw to the middle for whoever looks around, and lets it off again.
  function centre(dt) {
    const rate = isLookingAround ? CAMERA.centreRate : CAMERA.returnRate;
    centred = lerp(centred, isLookingAround ? 1 : 0, smoothingFactor(rate, dt));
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
    centre(dt);
    followYaw +=
      angleDifference(followYaw, target.yaw) * smoothingFactor(view.followRate, dt);

    const yaw = followYaw + orbitYaw;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const visibleDistance = avoidBuildings(
      getClearDistance(target.x, target.z, -forwardX, -forwardZ),
      dt
    );
    const flatDistance = visibleDistance * Math.cos(pitch);
    const lookAhead = CAMERA.lookAhead * Math.cos(pitch) * (1 - centred);
    const lookY = target.y + lerp(view.lookHeight, CAMERA.centreHeight, centred);
    const right = { x: -forwardZ, z: forwardX };
    const lag = lagSideways(target, right, dt) * (1 - centred);
    // Close to a wall there is no room beside it either.
    const beside = lag + ((1 - centred) * view.beside * visibleDistance) / distance;

    camera.position.set(
      target.x - forwardX * flatDistance + right.x * beside,
      lookY + visibleDistance * Math.sin(pitch),
      target.z - forwardZ * flatDistance + right.z * beside
    );
    camera.lookAt(
      target.x + forwardX * lookAhead + right.x * lag,
      lookY,
      target.z + forwardZ * lookAhead + right.z * lag
    );
  }

  // Stands right behind the rickshaw at once, without swinging round to it.
  function reset(yaw) {
    followYaw = yaw;
    orbitYaw = 0;
    isLookingAround = false;
    centred = 0;
    wallPull = 0;
    timeSinceDrag = Infinity;
    sideLag = 0;
    lastPlace = null;
  }

  // Follows something of another size. `newView` is CAMERA or a variation of it.
  function setView(newView) {
    if (newView === view) return;
    view = newView;
    distance = view.distance;
    pitch = view.pitch;
  }

  return { update, reset, setView };
}
