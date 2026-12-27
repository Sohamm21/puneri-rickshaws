import * as THREE from 'three';

const FULL_TURN = Math.PI * 2;
// How far down the shell goes, and how far round the back if the face is open.
const BRIM = Math.PI * 0.36;
const LOWEST = Math.PI * 0.66;
const FACE = { from: Math.PI * 1.17, width: Math.PI * 0.66 };

// Helmet of a rider, shaped for somebody who stands. It has a dark visor across the front, or none
// if `isOpen`. `add` takes the name of a colour and a geometry.
export function addHelmet({ add, isDetailed }, isOpen) {
  const [across, up] = isDetailed ? [12, 7] : [7, 4];
  const shell = (radius, rows, ...range) =>
    new THREE.SphereGeometry(radius, across, rows, ...range)
      .scale(1, 1.08, 1.14)
      .translate(0, 1.635, 0.006);
  if (isOpen) {
    const back = [FACE.from + FACE.width, FULL_TURN - FACE.width];
    const dome = Math.ceil(up / 2);
    add('helmet', shell(0.125, dome, 0, FULL_TURN, 0, BRIM));
    add('helmet', shell(0.125, up - dome, ...back, BRIM, LOWEST - BRIM));
    return;
  }
  add('helmet', shell(0.125, up, 0, FULL_TURN, 0, LOWEST));
  add('lenses', shell(0.128, up, FACE.from, FACE.width, BRIM, Math.PI * 0.24));
}
