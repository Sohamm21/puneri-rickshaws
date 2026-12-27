import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { glowAtNight } from '../nightfall.js';

// How much brighter the boards are lit at night.
const SIGN_GLOW = 4;

export const FONT =
  '"Nirmala UI", "Noto Sans Devanagari", "Kohinoor Devanagari", sans-serif';

export function drawText(context, text, { x, y, size, maxWidth, colour }) {
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = colour;
  context.font = `bold ${size}px ${FONT}`;
  context.fillText(text, x, y, maxWidth);
}

function getKey({ name, colour }) {
  return `${name}|${colour}`;
}

// Draws every sign into one shared texture, so all of them cost a single draw call. Signs with
// the same name and colour share one picture. Each sign needs name, colour, x, y, z, yaw, width.
export function createSignAtlas(signs, { columns, cellWidth, cellHeight, draw }) {
  const pictures = [...new Map(signs.map((sign) => [getKey(sign), sign])).values()];
  const cells = new Map(pictures.map((sign, i) => [getKey(sign), i]));
  const rows = Math.ceil(pictures.length / columns);

  const map = createCanvasTexture(columns * cellWidth, rows * cellHeight, (context) => {
    pictures.forEach((sign, i) => {
      context.save();
      context.translate((i % columns) * cellWidth, Math.floor(i / columns) * cellHeight);
      context.fillStyle = sign.colour;
      context.fillRect(0, 0, cellWidth, cellHeight);
      draw(context, sign);
      context.restore();
    });
  });
  map.anisotropy = 8;

  const planes = signs.map((sign) => {
    const plane = new THREE.PlaneGeometry(
      sign.width,
      (sign.width * cellHeight) / cellWidth
    );
    const { uv } = plane.attributes;
    const cell = cells.get(getKey(sign));
    const column = cell % columns;
    const row = Math.floor(cell / columns);
    for (let corner = 0; corner < uv.count; corner++) {
      uv.setXY(
        corner,
        (column + uv.getX(corner)) / columns,
        1 - (row + 1 - uv.getY(corner)) / rows
      );
    }
    return plane.rotateY(sign.yaw).translate(sign.x, sign.y, sign.z);
  });
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.6,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.2
  });
  return new THREE.Mesh(mergeGeometries(planes), glowAtNight(material, SIGN_GLOW));
}
