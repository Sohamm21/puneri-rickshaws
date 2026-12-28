import * as THREE from 'three';
import { createCanvasTexture } from '../../canvasTexture.js';
import { box, loft } from '../../geometry.js';
import { glowAtNight } from '../../world/nightfall.js';
import { ARCH, getArchPoint } from './archCurve.js';
import { drawArchLettering } from './archLettering.js';
import { pole } from '../../world/street/pole.js';

const SEGMENTS = 40;
const LATTICE_STEPS = 26;
const TEXTURE = { width: 2048, height: 806 };
const PIXELS_PER_METRE = TEXTURE.width / (ARCH.outer.halfWidth * 2);
const PAINT_COLOUR = '#e9e8e3';
// The street lamps reach the arch at night, so the name can still be read.
const NIGHT_GLOW = 0.22;

// A surface that follows the ring through a cross-section of [share, z] points.
function sweepArch(crossSection) {
  return loft(
    Array.from({ length: SEGMENTS + 1 }, (_, i) =>
      crossSection.map(([share, z]) => {
        const { x, y } = getArchPoint(i / SEGMENTS, share);
        return [x, y, z];
      })
    )
  );
}

// The white front with the raised name, standing on y = 0.
export function createArchFront() {
  const geometry = sweepArch([
    [0, ARCH.depth / 2],
    [1, ARCH.depth / 2]
  ]);
  const { position } = geometry.attributes;
  const uvs = Array.from({ length: position.count }, (_, i) => [
    position.getX(i) / (ARCH.outer.halfWidth * 2) + 0.5,
    position.getY(i) / ARCH.outer.rise
  ]);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs.flat(), 2));
  const map = createCanvasTexture(TEXTURE.width, TEXTURE.height, (context) => {
    context.fillStyle = PAINT_COLOUR;
    context.fillRect(0, 0, TEXTURE.width, TEXTURE.height);
    context.translate(TEXTURE.width / 2, TEXTURE.height);
    drawArchLettering(context, PIXELS_PER_METRE);
  });
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.7,
    emissive: 0xffe2bd,
    emissiveMap: map
  });
  return new THREE.Mesh(geometry, glowAtNight(material, NIGHT_GLOW, 0));
}

// Rusty bars that zigzag between the front and the back on the underside.
function createLattice() {
  const edge = ARCH.depth / 2 - 0.04;
  return Array.from({ length: LATTICE_STEPS }, (_, i) => {
    const from = getArchPoint(i / LATTICE_STEPS, 0);
    const to = getArchPoint((i + 1) / LATTICE_STEPS, 0);
    const side = i % 2 === 0 ? edge : -edge;
    return [
      pole([from.x, from.y, -edge], [from.x, from.y, edge], 0.022),
      pole([from.x, from.y, side], [to.x, to.y, -side], 0.022)
    ];
  }).flat();
}

// Everything of the arch but its front, as a part for mergeColoured.
export function createArchBody() {
  const edge = ARCH.depth / 2;
  const { inner, outer } = ARCH;
  const footWidth = outer.halfWidth - inner.halfWidth;
  const footMiddle = (outer.halfWidth + inner.halfWidth) / 2;
  return {
    paint: [
      sweepArch([
        [1, -edge],
        [0, -edge]
      ]),
      sweepArch([
        [1, edge],
        [1, -edge]
      ])
    ],
    // Seen between the bars of the lattice.
    hollow: [
      sweepArch([
        [0.05, -edge],
        [0.05, edge]
      ])
    ],
    rust: [
      ...createLattice(),
      ...[-1, 1].map((side) =>
        box(footWidth, 0.04, ARCH.depth, side * footMiddle, 0.02, 0)
      )
    ]
  };
}
