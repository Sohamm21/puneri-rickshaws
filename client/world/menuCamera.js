import { MENU_CAMERA } from '../../shared/config.js';

const isStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Looks at the parked rickshaw from the front while a menu is open, swaying slowly. The rickshaw
// stands beside the menu on wide screens and above it on tall ones.
export function createMenuCamera(camera) {
  let time = 0;

  function update({ x, y, z, yaw }, dt) {
    if (!isStill()) time += dt;
    const sway = Math.sin(time * MENU_CAMERA.swaySpeed) * MENU_CAMERA.sway;
    const isWide = camera.aspect > 1;
    const distance = isWide ? MENU_CAMERA.distance : MENU_CAMERA.tallDistance;
    const direction = yaw + MENU_CAMERA.angle + sway;
    camera.position.set(
      x - Math.sin(direction) * distance,
      y + MENU_CAMERA.height,
      z - Math.cos(direction) * distance
    );
    const lookHeight = isWide ? MENU_CAMERA.lookHeight : MENU_CAMERA.tallLookHeight;
    camera.lookAt(x, y + lookHeight, z);
    // Turning aside moves the rickshaw out from behind the menu.
    if (isWide) camera.rotateY(MENU_CAMERA.turnAside);
  }

  return { update };
}
