import * as THREE from 'three';

// What the paint mirrors: a bright sky with a few clouds, above a road and dark houses all round.
function createSurroundings() {
  const scene = new THREE.Scene();
  const add = (geometry, colour, strength, [x, y, z]) => {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colour).multiplyScalar(strength),
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };
  add(new THREE.SphereGeometry(30, 24, 16), 0xbcd0dc, 0.9, [0, 0, 0]);
  add(new THREE.CircleGeometry(29, 24), 0x55524e, 0.6, [0, -1.5, 0]).rotation.x =
    -Math.PI / 2;
  add(new THREE.CylinderGeometry(22, 22, 7, 24, 1, true), 0x6f675c, 0.5, [0, 1, 0]);
  add(new THREE.PlaneGeometry(14, 5), 0xfff4e0, 6, [-10, 14, 8]).lookAt(0, 0, 0);
  add(new THREE.PlaneGeometry(9, 3), 0xffffff, 3, [12, 11, -9]).lookAt(0, 0, 0);
  return scene;
}

// Lets everything in the scene mirror a sky and houses. Returns what has to be disposed of.
export function addReflections(scene, renderer) {
  const generator = new THREE.PMREMGenerator(renderer);
  const surroundings = createSurroundings();
  const environment = generator.fromScene(surroundings, 0.02);
  surroundings.traverse(({ geometry, material }) => {
    geometry?.dispose();
    material?.dispose();
  });
  generator.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.8;
  return environment;
}

// The light in which the vehicle of the menu stands: a sun from the left, which keeps white paint darker than a pale
// background. `addReflections` adds the soft light from all sides.
export function createStudio() {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  sun.position.set(2.5, 5, -4.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, {
    left: -2,
    right: 2,
    top: 2,
    bottom: -2,
    near: 1,
    far: 14
  });
  scene.add(sun);
  return scene;
}
