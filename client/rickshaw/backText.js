import * as THREE from 'three';
import { createCanvasTexture, getBlankTexture } from '../canvasTexture.js';
import { drawSign, loadSignFont } from '../signwriting.js';
import { getTextColours } from './autoPaints.js';
import { getBackPoint } from './hood.js';

// The middle of the back of the hood, in metres. The letters go right across its window.
const AREA = { halfWidth: 0.47, bottomY: 0.9, topY: 1.42 };
const PICTURE = { width: 868, height: 480 };
// Parts of the picture, in pixels from its top left corner: all of it, and what is left once the small line below the
// window needs its place.
const WHOLE = { x: 0, y: 0, ...PICTURE };
const ABOVE = { x: 0, y: 0, width: 868, height: 372 };
const BELOW = { x: 0, y: 372, width: 868, height: 108 };
// The letters keep free of the edges. A diagonal text runs nearly from corner to corner.
const LETTERS = { width: 0.9, height: 0.9 };
const DIAGONAL_LETTERS = { width: 0.95, height: 0.945 };
// The small line stays small, even if it is short.
const SMALL_LETTERS = { width: 0.86, height: 0.82 };
// Off the hood, so that the letters lie on the rubber round the window as well.
const LIFT = 0.013;

let sharedShape = null;

// The rectangle that the letters are on. Every auto shares it. Nothing is to be seen from inside.
function createShape() {
  const { halfWidth, bottomY, topY } = AREA;
  const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1]
  ];
  const points = corners.flatMap(([across, up]) =>
    getBackPoint((across * 2 - 1) * halfWidth, bottomY + (topY - bottomY) * up, LIFT)
  );
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flat(), 2));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  shape.computeVertexNormals();
  return shape;
}

// The large text across the window and the small line below it that a player has on the back of the hood. `setLook` takes one of shared/looks.js, and paints only if
// something about the text has changed. There is nothing between the letters, so the window stays as it is.
export function createBackText() {
  sharedShape ??= createShape();
  const material = new THREE.MeshStandardMaterial({
    map: getBlankTexture(),
    roughness: 0.7,
    transparent: true,
    premultipliedAlpha: true,
    // Letters hide the smoke behind them, and the empty places between them hide nothing.
    alphaTest: 0.3
  });
  const mesh = new THREE.Mesh(sharedShape, material);
  mesh.name = 'backText';
  // Before everything else that can be seen through, so that smoke and dust can cover it.
  mesh.renderOrder = -1;
  mesh.receiveShadow = true;
  mesh.visible = false;
  let context = null;
  let shown = null;
  let wanted = null;
  let isGone = false;

  function paint() {
    context.clearRect(0, 0, PICTURE.width, PICTURE.height);
    for (const sign of wanted) drawSign(context, sign);
    material.map.needsUpdate = true;
  }

  function setLook({ auto, text, textStyle, bottomText }) {
    mesh.visible = Boolean(text || bottomText);
    const key = JSON.stringify([auto, text, textStyle, bottomText]);
    if (!mesh.visible || key === shown) return;
    shown = key;
    const colours = getTextColours(auto);
    wanted = [
      {
        text,
        style: textStyle,
        colours,
        part: bottomText ? ABOVE : WHOLE,
        share: textStyle === 'diagonal' ? DIAGONAL_LETTERS : LETTERS
      },
      {
        text: bottomText,
        style: 'straight',
        colours,
        part: BELOW,
        share: SMALL_LETTERS
      }
    ];
    if (!context) {
      material.map = createCanvasTexture(PICTURE.width, PICTURE.height, (created) => {
        context = created;
      });
      material.map.anisotropy = 8;
      // Otherwise the letters get dark edges from far away.
      material.map.premultiplyAlpha = true;
      // Until the letters have been loaded, those of the browser stand there.
      loadSignFont().then((hasCome) => hasCome && !isGone && paint());
    }
    paint();
  }

  return {
    mesh,
    setLook,
    // Frees the graphics memory. The shape stays, because the others use it too.
    dispose() {
      if (context) material.map.dispose();
      isGone = true;
      material.dispose();
    }
  };
}
