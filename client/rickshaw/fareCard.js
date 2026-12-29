import * as THREE from 'three';
import { createFareCardPicture } from './fareCardPicture.js';
import { createSwing } from './swing.js';

const CARD = { width: 0.128, height: 0.17 };
const STRING = { length: 0.06, radius: 0.0012, x: 0.045 };
// Turned towards the driver.
const YAW = -0.6;
// Speed changes faster than this come from a crash or from being put back, in metres per second squared.
const HARDEST_BRAKING = 12;

// The laminated card about the meter that hangs from the roof beside a windscreen post. `place` is where its strings
// are tied.
export function createFareCard(place) {
  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(CARD.width, CARD.height).translate(
      0,
      -STRING.length - CARD.height / 2,
      0
    ),
    new THREE.MeshStandardMaterial({
      map: createFareCardPicture(),
      // Glossy plastic.
      roughness: 0.28,
      side: THREE.DoubleSide
    })
  );
  const strings = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.9 });
  const hanging = new THREE.Group().add(card);
  for (const side of [-1, 1]) {
    hanging.add(
      new THREE.Mesh(
        new THREE.CylinderGeometry(
          STRING.radius,
          STRING.radius,
          STRING.length + 0.01,
          5
        ).translate(side * STRING.x, -STRING.length / 2, 0.001),
        strings
      )
    );
  }
  const group = new THREE.Group().add(hanging);
  group.position.set(...place);
  group.rotation.y = YAW;
  const swing = createSwing({ length: 0.2, damping: 2.2, most: 0.22 });
  let lastSpeed = 0;

  // Lets it swing by how the rickshaw drives now. `turnRate` is how fast it turns right, in radians per second.
  function update(speed, turnRate, dt) {
    if (dt <= 0) return;
    const braking = (lastSpeed - speed) / dt;
    lastSpeed = speed;
    const angles = swing.update(
      {
        braking: Math.abs(braking) < HARDEST_BRAKING ? braking : 0,
        cornering: speed * turnRate
      },
      dt
    );
    hanging.rotation.set(angles.forward, 0, -angles.sideways);
  }

  return { group, update };
}
