import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { useFinishes } from '../../finishes.js';
import { HEADLIGHT } from '../../rickshaw/front.js';
import { createRickshawModel } from '../../rickshaw/model.js';
import { dustNearRoad } from '../../rickshaw/roadDust.js';
import { createGlowPoints } from '../glowPoints.js';
import { enableShadows } from '../sun.js';

// How bright its lamps are at night, as in finishes.js, and the glow in front of them.
const LAMP_GLOW = 3;
const GLOW = { count: 2, colour: 0xffe2ac, size: 1.1 };
const AT_REST = {
  bump: { lift: 0, pitch: 0, roll: 0, wheels: { front: 0, rearLeft: 0, rearRight: 0 } },
  bar: { turn: 0, lift: 0 },
  lean: 0
};

// Whether a material is only a plain colour, so that it can share one mesh with others.
function isPlain({ transparent, map, vertexColors }) {
  return !transparent && !map && !vertexColors;
}

// Writes the colour and the finish of a material into a copy of the shape that has it.
function bakeMaterial({ geometry, material }) {
  const { count } = geometry.attributes.position;
  const { color, roughness, metalness, emissive } = material;
  const glow = emissive.getHex() > 0 ? LAMP_GLOW : 0;
  const baked = geometry.clone();
  for (const [name, values] of [
    ['color', color.toArray()],
    ['finish', [roughness, metalness, glow]]
  ]) {
    const filled = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) filled.set(values, i * 3);
    baked.setAttribute(name, new THREE.BufferAttribute(filled, 3));
  }
  return baked;
}

// The shape of a mesh without what only the player's own driver needs to move.
function freeze({ geometry }) {
  const frozen = geometry.clone();
  frozen.deleteAttribute('skinIndex');
  frozen.deleteAttribute('skinWeight');
  frozen.morphAttributes = {};
  return frozen;
}

// Everything visible, by the part of the rickshaw that it is fixed to.
function collectMeshes(root) {
  const meshesByPart = new Map();
  root.traverseVisible((object) => {
    if (!object.isMesh) return;
    const { parent } = object;
    if (!meshesByPart.has(parent)) meshesByPart.set(parent, []);
    meshesByPart.get(parent).push(object);
  });
  return meshesByPart;
}

// Draws up to `most` rickshaws like the one of the player, all together in a handful of draw calls.
// One real model is never drawn, but posed for each rival in turn to see where its parts are.
export function createRivalModel(most) {
  const model = createRickshawModel({ driverDetail: 'near' });
  const [wheel, ...otherWheels] = model.wheels;
  const plainMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide
  });
  dustNearRoad(useFinishes(plainMaterial));
  const group = new THREE.Group();
  // Each one is a mesh and the parts of the model that it is drawn at.
  const layers = [];

  function addLayer(geometry, material, parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, most * parts.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // They drive around, so a fixed bounding box would hide them.
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    layers.push({ mesh, parts });
  }

  for (const [part, meshes] of collectMeshes(model.root)) {
    if (otherWheels.includes(part)) continue;
    const parts = part === wheel ? model.wheels : [part];
    const plain = meshes.filter(({ material }) => isPlain(material));
    if (plain.length > 0) {
      addLayer(mergeGeometries(plain.map(bakeMaterial)), plainMaterial, parts);
    }
    for (const mesh of meshes) {
      if (!plain.includes(mesh)) addLayer(freeze(mesh), mesh.material, [mesh]);
    }
  }
  enableShadows(group);
  const glow = createGlowPoints({ ...GLOW, count: GLOW.count * most });
  group.add(glow.points);
  const lamps = Array.from({ length: GLOW.count * most }, () => new THREE.Vector3());
  // What the front wheel hangs on, and the lamps are fixed to.
  const chassis = wheel.parent.parent;
  let isDark = false;
  let turned = 0;

  // Shows a rickshaw for each driving state with its `crossfall`, the `bump` of rivalBumps.js, and `travelled` for how many
  // metres its wheels have rolled. `plates` are the meshes of numberPlates.js for each of them.
  function show(states, plates = []) {
    states.forEach((state, i) => {
      const pose = { ...AT_REST, bump: state.bump ?? AT_REST.bump };
      // The model adds up how far its wheels roll, so it is given the way from the last rival's.
      model.update({ ...state, speed: state.travelled - turned }, pose, 1);
      turned = state.travelled;
      model.root.updateMatrixWorld(true);
      for (const { mesh, parts } of layers) {
        parts.forEach((part, j) =>
          mesh.setMatrixAt(i * parts.length + j, part.matrixWorld)
        );
      }
      plates[i]?.matrix.copy(chassis.matrixWorld);
      [-1, 1].forEach((side, j) =>
        lamps[i * GLOW.count + j]
          .set(side * HEADLIGHT.x, HEADLIGHT.y, HEADLIGHT.z)
          .applyMatrix4(chassis.matrixWorld)
      );
    });
    for (const { mesh, parts } of layers) {
      mesh.count = states.length * parts.length;
      mesh.visible = states.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    glow.show(lamps, isDark ? states.length * GLOW.count : 0);
  }

  // Lights the lamps, from 0 by day to 1 at night.
  function setNightfall(amount) {
    isDark = amount > 0;
    glow.setStrength(amount);
  }

  return { group, show, setNightfall };
}
