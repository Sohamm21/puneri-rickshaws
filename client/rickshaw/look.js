import * as THREE from 'three';
import { useFinishes } from '../finishes.js';
import { createSkinMaterial } from '../paintings/sheet.js';
import { recolour } from '../recolour.js';
import { wearPaint } from '../wornPaint.js';
import { getAutoArt } from './autoArt.js';
import { getAutoDetails } from './autoDetails.js';
import { getAutoPaint, getInsidePaint } from './autoPaints.js';
import { bendPoints, getBend } from './autoShapes.js';
import { createBackText } from './backText.js';
import { dustNearRoad } from './roadDust.js';

// The material of everything that has its paint baked in.
export function createBakedMaterial() {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide
  });
  return wearPaint(dustNearRoad(useFinishes(material)));
}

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
  // The shape of each mesh as it was made.
  const classic = parts.flatMap(({ part, group }) =>
    group.children.map(({ geometry, material }) => ({
      part,
      name: names.get(material),
      geometry,
      position: geometry.attributes.position.array.slice(),
      normal: geometry.attributes.normal.array.slice()
    }))
  );

  // Bends everything to the outline of a look, always from the classic one.
  return (look, before) => {
    for (const { part, name, geometry, position, normal } of classic) {
      const bend = getBend(part, look);
      if (!bend && !getBend(part, before)) continue;
      const { attributes } = geometry;
      const arrays = {
        position: attributes.position.array,
        normal: attributes.normal.array
      };
      if (bend) bendPoints(bend, name, { position, normal }, arrays);
      else {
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
  const painted = [materials, cockpit?.materials ?? {}].flatMap(rememberBase);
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
