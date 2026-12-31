import * as THREE from 'three';
import { createSkinMaterial } from '../paintings/sheet.js';
import { recolour } from '../recolour.js';
import { getAutoArt } from './autoArt.js';
import { getAutoDetails } from './autoDetails.js';
import { getAutoPaint, getInsidePaint } from './autoPaints.js';
import { bendPoints, getBend } from './autoShapes.js';
import { createBackText } from './backText.js';
import { createBakedMaterial } from './materials.js';

// Notes how the materials are on the classic auto.
function rememberBase(materials) {
  return Object.entries(materials).map(([name, material]) => ({
    name,
    material,
    base: {
      colour: material.color.getHex(),
      finish: [material.roughness, material.metalness],
      wear: 0
    }
  }));
}

// Lets the outline of the model change. `parts` are { part, group } with the names of autoShapes.js.
function createOutline(parts, materials) {
  const names = new Map(Object.entries(materials).map(([name, value]) => [value, name]));
  // The shape of each mesh as it was made, and which piece lies where in it.
  const classic = parts.flatMap(({ part, group }) =>
    group.children.map(({ geometry, material }) => ({
      part,
      pieces: geometry.userData.ranges ?? [{ name: names.get(material) }],
      geometry,
      position: geometry.attributes.position.array.slice(),
      normal: geometry.attributes.normal.array.slice()
    }))
  );

  // Bends everything to the outline of a look, always from the classic one.
  return (look, before) => {
    for (const { part, pieces, geometry, position, normal } of classic) {
      const bend = getBend(part, look);
      if (!bend && !getBend(part, before)) continue;
      const { attributes } = geometry;
      const arrays = {
        position: attributes.position.array,
        normal: attributes.normal.array
      };
      if (bend) {
        for (const { name, start, count } of pieces)
          bendPoints(bend, name, { position, normal }, arrays, start, count);
      } else {
        arrays.position.set(position);
        arrays.normal.set(normal);
      }
      attributes.position.needsUpdate = true;
      attributes.normal.needsUpdate = true;
    }
  };
}

// What makes one auto look different from the others: its paint, its outline, its details, what is painted on it and
// the text on its hood. `materials` are those of materials.js, `parts` as for createOutline, and `cockpit` that of
// cockpit.js if there is one. Add `group` to the chassis.
export function createAutoLook(materials, parts, cockpit) {
  const details = new THREE.Mesh(getAutoDetails('classic'), createBakedMaterial());
  details.name = 'details';
  details.visible = false;
  // It gets its shape and picture with the first look that has some.
  const art = new THREE.Mesh(new THREE.BufferGeometry(), createSkinMaterial());
  art.name = 'art';
  art.visible = false;
  art.receiveShadow = true;
  const text = createBackText();
  const group = new THREE.Group().add(details, art, text.mesh);
  const painted = rememberBase(materials);
  // The shapes that have their paint baked in.
  const baked = parts
    .flatMap(({ group: { children } }) => children.map(({ geometry }) => geometry))
    .concat(cockpit?.fittings ?? [])
    .filter(({ userData }) => userData.ranges);
  const bendTo = createOutline(parts, materials);
  let shown = 'classic';

  // Shows the skin of a look, or none.
  function showArt(id) {
    const skin = getAutoArt(id);
    art.visible = Boolean(skin);
    if (!skin) return;
    art.geometry = skin.shape;
    art.material.map = skin.picture;
  }

  function paint(id) {
    const paints = getAutoPaint(id);
    for (const { name, material, base } of painted) {
      const { colour, finish, wear } = { ...base, ...paints[name] };
      material.color.setHex(colour);
      [material.roughness, material.metalness] = finish;
      if (material.userData.wear) material.userData.wear.value = wear;
    }
    for (const geometry of baked) recolour(geometry, paints);
    for (const mesh of cockpit?.painted ?? [])
      recolour(mesh.geometry, getInsidePaint(id));
    details.geometry = getAutoDetails(id);
    details.visible = id !== 'classic';
  }

  return {
    group,
    // Shows a look of shared/looks.js. Another text alone does not touch the paint.
    setLook(look) {
      if (look.auto !== shown) {
        paint(look.auto);
        showArt(look.auto);
        bendTo(look.auto, shown);
      }
      shown = look.auto;
      text.setLook(look);
    },
    // From the seat of the driver nothing of it is to be seen.
    setVisible: (isVisible) => (group.visible = isVisible)
  };
}
