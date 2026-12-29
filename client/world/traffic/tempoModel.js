import * as THREE from 'three';
import { mergeColoured } from '../../geometry.js';
import { createContactShadow } from '../contactShadow.js';
import { useCarPicture } from '../street/carMaterial.js';
import { createBed, findRearLamps } from './tempoBed.js';
import { createCab, findCabLamps } from './tempoCab.js';
import { LOAD_COLOURS, createLoad } from './tempoLoad.js';
import { TEMPO_LOOKS } from './tempoLooks.js';
import { getTempoPicture } from './tempoPicture.js';
import { createTempoWheels } from './tempoWheels.js';
import { setLamps } from './vehicleLamps.js';

const COLOURS = {
  ...LOAD_COLOURS,
  plastic: 0x232426,
  rubber: 0x141516,
  dark: 0x121314,
  iron: 0x4a4744,
  mirror: 0x9aa4aa,
  tyre: 0x1c1b1a,
  rim: 0x9a9c9c,
  lamp: 0xe9eeee,
  tailLamp: 0xa3100e,
  plate: 0xf0b006,
  tape: 0xb01418,
  floor: 0x5a5650,
  chilli: 0x2c6b22,
  lemon: 0xd9c31e
};

// Where the lamps shine, for vehicleLamps.js.
function findTempoLamps() {
  const front = findCabLamps();
  const rear = findRearLamps();
  const onBothSides = ([x, y, z]) => [
    [-x, y, z],
    [x, y, z]
  ];
  return {
    indicators: [front.indicator, rear.indicator].flatMap(onBothSides),
    front: onBothSides(front.head),
    rear: onBothSides(rear.tail)
  };
}

// Small goods truck heading for -z, loaded higher than it was built for. `look` is one of TEMPO_LOOKS, and `detail`
// is 'near', 'middle' or 'far'.
export function createTempo(look, detail = 'near') {
  const parts = [
    ...createCab(detail),
    ...createBed(detail, Math.max(0, TEMPO_LOOKS.indexOf(look))),
    ...createLoad(look, detail),
    ...createTempoWheels(detail)
  ];
  const tempo = new THREE.Group();
  setLamps(tempo, findTempoLamps());
  const { children } = mergeColoured({ ...COLOURS, body: look.colour }, parts, 0.8);
  useCarPicture(children[0].material, getTempoPicture());
  tempo.add(...children, createContactShadow(2.4, 4.9, { y: 0.045, strength: 0.75 }));
  return tempo;
}

// The models of a tempo by distance, for createDetailedInstances.
export function createTempoLevels(look) {
  return [
    { model: createTempo(look, 'near'), upTo: 14 },
    { model: createTempo(look, 'middle'), upTo: 60 },
    { model: createTempo(look, 'far') }
  ];
}
