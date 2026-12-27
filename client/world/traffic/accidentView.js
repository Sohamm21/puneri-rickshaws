import * as THREE from 'three';
import { fadeBy } from '../../pixelFade.js';
import { changeShader } from '../../shaderChanges.js';
import { PEOPLE } from '../../../shared/config.js';
import { createCrowd } from '../street/people.js';
import { addHead } from '../street/personHead.js';
import { createScooter } from '../street/scooterModel.js';
import { enableShadows } from '../sun.js';
import { addHelmet, addScarf, DARK } from './headwear.js';
import { getScooterLook } from './scooterLooks.js';

// Shirts of riders end above the elbow, at this height of somebody who stands.
const SLEEVE_END = 1.15;
const ALWAYS = { isDetailed: true, from: 0, to: PEOPLE.viewDistance };
// Metres below the road, where nobody sees that everything is drawn once.
const OUT_OF_SIGHT = -60;

// A rider as one of the PERSON_KINDS of personModel.js, dressed as on the scooter.
function describeRider({ trousers, wearing, cloth }) {
  const kind = {
    isRider: true,
    hair: 'short',
    trousers,
    shoes: 'shoes',
    sleeveEnd: SLEEVE_END
  };
  if (wearing === 'nothing') return kind;
  return {
    ...kind,
    colours: { [DARK]: DARK, [cloth]: cloth },
    addHeadwear(shape, hairShape) {
      const { add, rounded, isDetailed } = shape;
      if (wearing === 'scarf') {
        addScarf(add, cloth, rounded);
        return;
      }
      addHead(hairShape);
      addHelmet(add, cloth, isDetailed);
    }
  };
}

// Lets a material fade out by the uniform `visibility`, from 1 to 0.
function makeFade(material, visibility) {
  changeShader(material, 'fallen', (shader) => {
    shader.uniforms.visibility = visibility;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float visibility;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n${fadeBy('visibility')}`
      );
  });
}

// Draws the scooters and riders of accidents.js.
export function createAccidentView({ scooters, riders }) {
  const group = new THREE.Group();
  const models = new Map();
  let isFirst = true;

  // The scooter of a vehicle without its riders, and the uniform that fades it.
  function addModel(vehicle) {
    const { colour } = getScooterLook(vehicle);
    const model = createScooter({ colour, steering: 0 });
    const visibility = { value: 1 };
    for (const { material } of model.children) makeFade(material, visibility);
    enableShadows(model);
    group.add(model);
    models.set(vehicle, { model, visibility });
  }

  const crowds = [...new Set(riders.riders.map(({ look }) => look))].map((look) => {
    const shirt = new THREE.Color(look.shirt);
    const members = riders.riders
      .filter((rider) => rider.look === look)
      .map((rider) => ({ person: Object.assign(rider, { shirt }), getPlacement }));
    return createCrowd(describeRider(look), members, ALWAYS);
  });
  const people = new THREE.Group().add(...crowds.map(({ mesh }) => mesh));
  enableShadows(people);
  group.add(people);
  for (const { vehicle, seat } of riders.riders) if (seat === 0) addModel(vehicle);

  // Everything is drawn once when the game starts, so that it does not have to be sent to the
  // graphics card in the middle of the first accident.
  function getPlacement(rider) {
    return isFirst ? { x: 0, y: OUT_OF_SIGHT, z: 0, yaw: 0 } : riders.getPlacement(rider);
  }

  function showScooters(progress) {
    for (const { model } of models.values()) {
      model.visible = isFirst;
      model.position.y = OUT_OF_SIGHT;
      for (const mesh of model.children) mesh.frustumCulled = !isFirst;
    }
    for (const place of scooters.getPlaces(progress)) {
      const { model, visibility } = models.get(place.vehicle);
      visibility.value = place.visibility;
      model.visible = place.visibility > 0;
      model.position.copy(place.position);
      model.quaternion.copy(place.rotation);
      for (const mesh of model.children) mesh.castShadow = place.visibility > 0.5;
    }
  }

  // `viewer` is where the rickshaw is.
  function update(progress, viewer) {
    showScooters(progress);
    for (const crowd of crowds) crowd.update(isFirst ? { x: 0, z: 0 } : viewer);
    for (const { mesh } of crowds) mesh.visible = mesh.count > 0;
    isFirst = false;
  }

  return { group, update };
}
