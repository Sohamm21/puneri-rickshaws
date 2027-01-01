import * as THREE from 'three';
import { createPose } from '../../../client/bike/riderPoses.js';
import { createDriver } from './driver.js';
import { createKaku } from './kaku.js';

// Shows one person alone in the light of a low sun, to look at a hand or a fold before a shot is filmed.
// `portrait.html?who=kaku&view=whole&angle=20` says who, how close, and from where in degrees.
const VIEWS = {
  face: [-0.01, 0.34],
  bust: [-0.16, 0.75],
  whole: [-0.66, 1.9],
  hands: [-0.3, 0.8]
};
const SIZE = { width: 900, height: 1200 };
const PEOPLE = {
  kaku: {
    create: createKaku,
    pose: createPose({
      hip: [0, 0.83, 0],
      pitch: 0,
      hands: [
        [-0.2, 0.98, -0.24],
        [0.36, 1.36, -0.24]
      ],
      elbows: [
        [-0.4, 0.8, 0.2],
        [0.5, 0.8, 0.1]
      ],
      feet: [
        [-0.09, 0.085, 0.01],
        [0.09, 0.085, 0.01]
      ]
    })
  },
  driver: {
    create: createDriver,
    pose: createPose({
      hip: [0, 0.83, 0],
      pitch: -0.05,
      hands: [
        [-0.52, 1.36, -0.22],
        [0.25, 1.12, -0.43]
      ],
      elbows: [
        [-0.5, 0.9, 0],
        [0.42, 0.9, -0.2]
      ],
      feet: [
        [-0.17, 0.515, -0.26],
        [0.17, 0.515, -0.26]
      ],
      knees: [
        [-0.25, 1.3, -0.66],
        [0.25, 1.3, -0.66]
      ]
    })
  }
};

const wish = new URLSearchParams(location.search);
const { create, pose } = PEOPLE[wish.get('who')];
const person = create();
person.setPose(pose);
const [down, height] = VIEWS[wish.get('view') ?? 'whole'];
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true
});
renderer.setSize(SIZE.width, SIZE.height);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8a8078);
const target = new THREE.Vector3(0, person.eyes + down, 0);
const sun = new THREE.DirectionalLight(0xffc48c, 4.2);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
const reach = height / 1.6;
Object.assign(sun.shadow.camera, {
  left: -reach,
  right: reach,
  top: reach,
  bottom: -reach,
  near: 0.1,
  far: 8
});
Object.assign(sun.shadow, { bias: -0.0004, normalBias: 0.002 });
sun.position.set(2.4, target.y + 1.5, -2.2);
sun.target.position.copy(target);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x8d8272, roughness: 1 })
);
floor.receiveShadow = true;
const sky = new THREE.HemisphereLight(0xb9c4dc, 0x6b5a48, 1.7);
scene.add(sun, sun.target, sky, floor, person.group);
const angle = (Number(wish.get('angle') ?? 0) * Math.PI) / 180;
const camera = new THREE.PerspectiveCamera(18, SIZE.width / SIZE.height, 0.01, 50);
const away = height / 2 / Math.tan((9 * Math.PI) / 180);
camera.position.set(Math.sin(angle) * away, target.y, -Math.cos(angle) * away);
camera.lookAt(target);
renderer.render(scene, camera);
window.portrait = renderer.domElement.toDataURL('image/jpeg', 0.93).split(',')[1];
