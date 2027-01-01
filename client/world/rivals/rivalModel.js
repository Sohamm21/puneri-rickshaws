import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAIL_LAMP_GLOW } from '../../finishes.js';
import { recolour, shareShape } from '../../recolour.js';
import { createSkinMaterial } from '../../paintings/sheet.js';
import { getAutoArt } from '../../rickshaw/autoArt.js';
import { getAutoDetails } from '../../rickshaw/autoDetails.js';
import { getAutoPaint } from '../../rickshaw/autoPaints.js';
import { bendPoints, getBend } from '../../rickshaw/autoShapes.js';
import { HEADLIGHT } from '../../rickshaw/front.js';
import { TAIL_LAMPS } from '../../rickshaw/rear.js';
import { createBakedMaterial } from '../../rickshaw/materials.js';
import { createRickshawModel } from '../../rickshaw/model.js';
import { lightEachBrakeGlass } from '../brakeGlass.js';
import { createGlowPoints } from '../glowPoints.js';
import { enableShadows } from '../sun.js';
import { createTailHalo, getHaloStrength } from '../tailGlow.js';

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

// Writes the colour and the finish of a material into a copy of the shape that has it. `tailLight` is the material of the
// tail lamps.
function bakeMaterial({ geometry, material }, tailLight) {
  const { count } = geometry.attributes.position;
  const { color, roughness, metalness, emissive } = material;
  const nightGlow = material === tailLight ? TAIL_LAMP_GLOW : LAMP_GLOW;
  const glow = emissive.getHex() > 0 ? nightGlow : 0;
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

// The shape of the fittings, with indicators that glow at night like the other lamps.
function copyFittings({ geometry }) {
  const copy = geometry.clone();
  // recolour.js adds it again for the looks that are worn.
  copy.deleteAttribute('wear');
  const { finish } = copy.attributes;
  for (const { name, start, count } of geometry.userData.ranges) {
    if (name !== 'indicator') continue;
    for (let i = start; i < start + count; i++) finish.setZ(i, LAMP_GLOW);
  }
  return copy;
}

// Joins plain meshes and the fittings into one shape that recolour.js can paint, by the names of their `materials`.
function bakeMeshes(meshes, materials) {
  const baked = mergeGeometries(
    meshes.map((mesh) =>
      mesh.material === materials.fittings
        ? copyFittings(mesh)
        : bakeMaterial(mesh, materials.tailLight)
    )
  );
  const names = new Map(Object.entries(materials).map(([name, value]) => [value, name]));
  let start = 0;
  baked.userData.ranges = meshes.flatMap(({ geometry, material }) => {
    const { count } = geometry.attributes.position;
    const whole = { name: names.get(material), count, colour: material.color.getHex() };
    const ranges = (geometry.userData.ranges ?? [{ ...whole, start: 0 }]).map(
      (range) => ({ ...range, start: start + range.start })
    );
    start += count;
    return ranges;
  });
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
    // Each look has its own details.
    if (!object.isMesh || ['details', 'art'].includes(object.name)) return;
    const { parent } = object;
    if (!meshesByPart.has(parent)) meshesByPart.set(parent, []);
    meshesByPart.get(parent).push(object);
  });
  return meshesByPart;
}

// The shape with the paint of a look, and with its outline. Whatever is the same for all looks is shared.
function dressShape({ geometry, part }, look) {
  const own = shareShape(geometry);
  recolour(own, getAutoPaint(look));
  const bend = getBend(part, look);
  if (!bend) return own;
  const from = {
    position: geometry.attributes.position.array,
    normal: geometry.attributes.normal.array
  };
  const to = { position: from.position.slice(), normal: from.normal.slice() };
  for (const { name, start, count } of own.userData.ranges)
    bendPoints(bend, name, from, to, start, count);
  for (const [name, array] of Object.entries(to))
    own.setAttribute(name, new THREE.BufferAttribute(array, 3));
  return own;
}

// Draws up to `most` rickshaws like the one of the player, all together in a handful of draw calls and a few more for
// each look that somebody has.
// One real model is never drawn, but posed for each rival in turn to see where its parts are.
export function createRivalModel(most) {
  const model = createRickshawModel({ driverDetail: 'near' });
  const [wheel, ...otherWheels] = model.wheels;
  const plainMaterial = createBakedMaterial();
  const bodyMaterial = lightEachBrakeGlass(createBakedMaterial(), TAIL_LAMPS[1]);
  const group = new THREE.Group();
  // Each one is a mesh and the parts of the model that it is drawn at. These are the same for every look.
  const layers = [];
  // Those with the paint, for the classic look, and the layers of every look that has been seen.
  const painted = [];
  const layersByLook = new Map();

  function createLayer(geometry, material, parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, most * parts.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // They drive around, so a fixed bounding box would hide them.
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    enableShadows(mesh);
    return { mesh, parts };
  }

  // A layer with the paint of the auto, where `braking` says for each copy whether its tail lamps are lit.
  function createBodyLayer(geometry, parts) {
    const lit = new Float32Array(most * parts.length);
    const braking = new THREE.InstancedBufferAttribute(lit, 1);
    braking.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('braking', braking);
    return { ...createLayer(geometry, bodyMaterial, parts), braking };
  }

  for (const [part, meshes] of collectMeshes(model.root)) {
    if (otherWheels.includes(part)) continue;
    const parts = part === wheel ? model.wheels : [part];
    const plain = meshes.filter(
      ({ material }) => material === model.materials.fittings || isPlain(material)
    );
    if (plain.length > 0) {
      painted.push({
        geometry: bakeMeshes(plain, model.materials),
        parts,
        part: model.parts.get(part)
      });
    }
    for (const mesh of meshes) {
      if (!plain.includes(mesh))
        layers.push(createLayer(freeze(mesh), mesh.material, [mesh]));
    }
  }
  const glow = createGlowPoints({ ...GLOW, count: GLOW.count * most });
  group.add(glow.points);
  const lamps = Array.from({ length: GLOW.count * most }, () => new THREE.Vector3());
  // The same behind, but only for those who brake.
  const tailGlow = createTailHalo(TAIL_LAMPS.length * most);
  group.add(tailGlow.points);
  const tailLamps = Array.from(
    { length: TAIL_LAMPS.length * most },
    () => new THREE.Vector3()
  );
  // What the front wheel hangs on, and the lamps are fixed to.
  const chassis = wheel.parent.parent;
  let isDark = false;
  let turned = 0;

  // The painted layers of a look, built when the first one drives up. They share the shape.
  function getLayers(look) {
    if (layersByLook.has(look)) return layersByLook.get(look);
    const ofLook = painted.map((shape) =>
      createBodyLayer(dressShape(shape, look), shape.parts)
    );
    if (look !== 'classic')
      ofLook.push(createLayer(getAutoDetails(look), plainMaterial, [chassis]));
    const art = getAutoArt(look);
    if (art) {
      const material = createSkinMaterial();
      material.map = art.picture;
      ofLook.push(createLayer(art.shape, material, [chassis]));
    }
    layersByLook.set(look, ofLook);
    return ofLook;
  }
  getLayers('classic');
  // Nothing to see, but with it the graphics card gets the shader for painted looks ready while the street loads.
  const blank = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0, 0),
    createSkinMaterial(),
    1
  );
  blank.receiveShadow = true;
  blank.visible = false;
  group.add(new THREE.Group().add(blank));

  // Shows a rickshaw for each driving state with its `crossfall`, the `bump` of rivalBumps.js, `travelled` for how many
  // metres its wheels have rolled, and the id of its `look`,
  // and `isBraking`. `signs` are the plates and the text on each of them.
  function show(states, signs = []) {
    const shown = new Map();
    let tailCount = 0;
    const place = ({ mesh, parts, braking }, isBraking) => {
      const first = shown.get(mesh) ?? 0;
      parts.forEach((part, i) => mesh.setMatrixAt(first + i, part.matrixWorld));
      braking?.array.fill(isBraking ? 1 : 0, first, first + parts.length);
      shown.set(mesh, first + parts.length);
    };
    states.forEach((state, i) => {
      const pose = { ...AT_REST, bump: state.bump ?? AT_REST.bump };
      // The model adds up how far its wheels roll, so it is given the way from the last rival's.
      model.update({ ...state, speed: state.travelled - turned }, pose, 1);
      turned = state.travelled;
      model.root.updateMatrixWorld(true);
      for (const layer of [...layers, ...getLayers(state.look ?? 'classic')])
        place(layer, state.isBraking);
      signs[i]?.matrix.copy(chassis.matrixWorld);
      [-1, 1].forEach((side, j) =>
        lamps[i * GLOW.count + j]
          .set(side * HEADLIGHT.x, HEADLIGHT.y, HEADLIGHT.z)
          .applyMatrix4(chassis.matrixWorld)
      );
      if (!state.isBraking) return;
      for (const lamp of TAIL_LAMPS)
        tailLamps[tailCount++].copy(lamp).applyMatrix4(chassis.matrixWorld);
    });
    for (const { mesh, braking } of [...layers, ...[...layersByLook.values()].flat()]) {
      mesh.count = shown.get(mesh) ?? 0;
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (braking) braking.needsUpdate = true;
    }
    glow.show(lamps, isDark ? states.length * GLOW.count : 0);
    tailGlow.show(tailLamps, tailCount);
  }

  // Lights the lamps, from 0 by day to 1 at night.
  function setNightfall(amount) {
    isDark = amount > 0;
    glow.setStrength(amount);
    tailGlow.setStrength(getHaloStrength(amount, true));
  }

  // Builds what a look needs, so that nothing stops when the first one drives up. Returns whether that was new.
  function prepare(look) {
    if (layersByLook.has(look)) return false;
    getLayers(look);
    return true;
  }

  // Where the lamps are in the world of the rickshaw that was shown as number `i`.
  const getHeadlamps = (i) => lamps.slice(i * GLOW.count, (i + 1) * GLOW.count);

  setNightfall(0);
  return { group, show, setNightfall, prepare, getHeadlamps };
}
