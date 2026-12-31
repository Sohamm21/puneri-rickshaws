import * as THREE from 'three';
import { lerp } from '../../shared/math.js';
import { createCanvasTexture } from '../canvasTexture.js';
import { drawSoot } from '../sootPicture.js';

const PICTURE = { width: 512, height: 288 };
const COLUMNS = 16;

// The soot on the windscreen as the driver sees it. `glass` has the { y, halfWidth, side, middle } of its `bottom` and
// its `top`, where the last two say how far forward it is at the posts and between them.
export function createSootyGlass({ bottom, top }) {
  const geometry = new THREE.PlaneGeometry(2, 1, COLUMNS, 1);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const across = position.getX(i);
    const share = position.getY(i) + 0.5;
    const [halfWidth, side, middle] = ['halfWidth', 'side', 'middle'].map((name) =>
      lerp(bottom[name], top[name], share)
    );
    position.setXYZ(
      i,
      across * halfWidth,
      lerp(bottom.y, top.y, share),
      -lerp(middle, side, Math.abs(across) ** 3)
    );
  }
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // It is one thin sheet, so both sides fit in one go.
    forceSinglePass: true,
    toneMapped: false,
    fog: false,
    opacity: 0
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;
  material.map = createCanvasTexture(PICTURE.width, PICTURE.height, (context) =>
    drawSoot(context, PICTURE.width, PICTURE.height)
  );

  // Shows `share` of it, from 0 for clean glass to 1.
  function show(share) {
    mesh.visible = share > 0;
    material.opacity = share;
  }

  return { mesh, show };
}
