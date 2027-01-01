import * as THREE from 'three';
import { easeBetween, lerp } from '../../../../shared/math.js';
import { createArm } from '../../people/hand.js';
import { getPoint, hangDust } from '../effects/driving.js';
import { getPush, getVerticalAngle } from '../lens.js';
import { createTrack } from '../track.js';
import { OURS, RIVAL } from './cast.js';
import { createGutkaGlass, drawFlyingDrops } from './gutkaGlass.js';
import { spit } from './spit.js';
import { chooseTraffic, createWay } from './tools.js';

const PACE = 12;
const START = 380;
const LANDS = 0.1;
const EYES = { front: -0.34, up: 1.56 };
const LENS = 25;
// The left hand comes from the bar, strokes over the visor to the right and back, and at the end it covers the picture. As
// [seconds, its middle to the right of the middle and below the upper edge in heights of the picture, degrees that it leans
// to the right, metres before the eyes].
const HAND_WAY = [
  [0.78, -0.62, 1.25, -52, 0.34],
  [0.94, -0.37, 0.62, -40, 0.3],
  [1.04, -0.2, 0.42, -24, 0.3],
  [1.14, -0.04, 0.35, -9, 0.3],
  [1.24, 0.13, 0.37, 7, 0.3],
  [1.36, 0.42, 0.48, 24, 0.3],
  [1.43, 0.43, 0.58, 24, 0.28],
  [1.52, 0.18, 0.6, 10, 0.27],
  [1.62, -0.02, 0.6, -5, 0.27],
  [1.72, -0.22, 0.66, -22, 0.27],
  [1.84, -0.52, 0.92, -44, 0.28],
  [1.94, -0.7, 1.4, -52, 0.3],
  [2.06, -0.5, 1.1, -45, 0.2],
  [2.2, -0.12, 0.6, -14, 0.13],
  [2.31, 0, 0.5, -5, 0.11],
  [2.62, 0.08, 0.5, 0, 0.1]
];
// When it is off the bar, and when it wipes: { from, to } in seconds, and the share of the gutka that it leaves.
const OFF_BAR = [0.78, 2.7];
const STROKES = [
  { from: 0.9, to: 1.4, leaves: 0.85 },
  { from: 1.42, to: 1.88, leaves: 0.2 }
];
// His eyes see the visor sharp, and the street again from then on.
const SEES_STREET = [1.66, 1.82];
// When the wind takes some of the last faint film.
const WIND = [1.8, 2.05];
// When the hand is so close that it takes all the light away.
const DARKENS = [2.17, 2.31];

// The bones of his left arm in client/rickshaw/seatedSkin.js.
const LEFT_ARM = [3, 4, 5];

// The arm before the eyes, in metres: x to the right, y up and z back to him.
const SHOULDER = new THREE.Vector3(-0.15, -0.21, 0);
const LENGTHS = { hand: 0.085, fore: 0.26, upper: 0.26 };
const ELBOW_WAY = new THREE.Vector3(-0.4, -1, 0.15);

// Which bones move a point of the arm that is `up` metres above the middle of the hand: the hand, the forearm, the upper arm.
function getArmShares(up) {
  const wrist = -LENGTHS.hand;
  const elbow = wrist - LENGTHS.fore;
  const hand = easeBetween(wrist - 0.045, wrist + 0.02, up);
  const upper = easeBetween(elbow + 0.055, elbow - 0.055, up);
  return [hand, 1 - hand - upper, upper, 0];
}

// His bare left arm, as the hand goes over the glass: the palm to the eyes and the fingers up. It bends at wrist and elbow.
// Returns { mesh, pose }, and `pose` puts the middle of the hand at a place before the eyes, leaning by `tilt` radians.
function createWipingArm() {
  const { hand, fore, upper } = LENGTHS;
  const joints = {
    shoulder: [0, fore + upper, 0],
    elbow: [0, fore, 0],
    wrist: [0, 0, 0]
  };
  const geometry = createArm(joints, -1, {
    grasp: { curl: 0.3, spread: 0.1 },
    skin: 0x9c7258
  });
  geometry.translate(0, hand, 0);
  // Its own axes to those of the camera.
  geometry.applyMatrix4(
    new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(1, 0, 0)
    )
  );
  const { position } = geometry.attributes;
  const shares = Array.from({ length: position.count }, (_, i) =>
    getArmShares(position.getY(i))
  );
  const bones = [0, -hand, -hand - fore].map((y) => {
    const bone = new THREE.Bone();
    bone.position.y = y;
    return bone;
  });
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(shares.flat(), 4));
  geometry.setAttribute(
    'skinIndex',
    new THREE.Uint16BufferAttribute(
      shares.flatMap(() => [0, 1, 2, 0]),
      4
    )
  );
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  Object.assign(mesh, { visible: false, frustumCulled: false });
  mesh.add(...bones);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));

  const facing = new THREE.Vector3();
  const across = new THREE.Vector3();
  const turned = new THREE.Matrix4();
  // Turns a bone along `way`, with the palm side as close to the eyes as it can be.
  function aim(bone, way) {
    facing.set(0, 0, 1).addScaledVector(way, -way.z).normalize();
    across.crossVectors(way, facing);
    bone.quaternion.setFromRotationMatrix(turned.makeBasis(across, way, facing));
  }
  function pose(x, y, z, tilt) {
    const [palm, forearm, upperArm] = bones;
    palm.position.set(x, y, z);
    const fingers = new THREE.Vector3(Math.sin(tilt), Math.cos(tilt), 0);
    aim(palm, fingers);
    const wrist = palm.position.clone().addScaledVector(fingers, -hand);
    // The shoulder follows a hand that is too far away, and the elbow hangs out to his left.
    const reach = wrist.clone().sub(SHOULDER);
    const most = (fore + upper) * 0.985;
    const shoulder = SHOULDER.clone();
    if (reach.length() > most)
      shoulder.addScaledVector(reach.clone().normalize(), reach.length() - most);
    const line = wrist.clone().sub(shoulder);
    const length = line.length();
    line.normalize();
    const along = (upper ** 2 - fore ** 2 + length ** 2) / (2 * length);
    const out = Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
    const aside = ELBOW_WAY.clone()
      .addScaledVector(line, -ELBOW_WAY.dot(line))
      .normalize();
    const elbow = shoulder
      .clone()
      .addScaledVector(line, along)
      .addScaledVector(aside, out);
    forearm.position.copy(wrist);
    aim(forearm, wrist.clone().sub(elbow).normalize());
    upperArm.position.copy(elbow);
    aim(upperArm, elbow.clone().sub(shoulder).normalize());
  }
  return { mesh, pose };
}

// Shot 8: through the eyes of the biker. The gutka lands on his visor, and he wipes it off to see where he drives.
export const visor = {
  timeOfDay: 'golden',
  vehicle: 'bike',
  daylight: spit.daylight,
  // So many that the hand right before the eyes becomes one soft blur.
  looks: 120,
  // Short, so that the hand stays a hand while it wipes.
  shutter: 0.3,
  finish: spit.finish,
  direct(kit) {
    const { at, onRoad, effects, actors, stage, getLevel } = kit;
    const createLane = (vehicle, ahead, offsets, lean = null) =>
      createTrack({
        vehicle,
        lean,
        points: onRoad(
          offsets.map(([t, offset]) => ({ t, along: START + ahead + PACE * t, offset }))
        )
      });
    const bike = createLane(
      'bike',
      0,
      [
        [-1.5, 0.8],
        [0, 0.6],
        [0.4, 0.85],
        [0.85, 0.5],
        [1.3, 0.62],
        [1.7, 0.7],
        [2.15, 2],
        [2.5, 2.15],
        [3.1, 1.7]
      ],
      [
        [0, 0],
        [0.2, 0.12],
        [0.55, -0.14],
        [1, 0.08],
        [1.45, -0.04],
        [1.85, 0.32],
        [2.25, -0.16],
        [2.6, -0.05]
      ]
    );
    // The one who spat falls behind, and another one brakes in front.
    const auto = createTrack({
      points: onRoad([
        { t: -1.5, along: START - 14.4, offset: -1.9 },
        { t: 0, along: START + 2.6, offset: -1.35 },
        { t: 1, along: START + 11.5, offset: -1.9 },
        { t: 2.4, along: START + 23, offset: -1.9 },
        { t: 3.1, along: START + 29, offset: -1.9 }
      ])
    });
    const obstacle = createTrack({
      points: onRoad([
        { t: -1.5, along: START - 4, offset: 0.2 },
        { t: 0, along: START + 14, offset: 0.25 },
        { t: 0.7, along: START + 22.4, offset: 0.28 },
        { t: 1.1, along: START + 25, offset: 0.3 },
        { t: 1.75, along: START + 27.8, offset: 0.35 },
        { t: 3.1, along: START + 32, offset: 0.35 }
      ])
    });
    const glass = createGutkaGlass();
    const readHand = createWay(HAND_WAY);
    // How many metres the picture is high so far before the eyes.
    const getHeight = (near) =>
      2 * near * Math.tan((getVerticalAngle(LENS) * Math.PI) / 360);
    let wipedUntil = 0;
    const arm = createWipingArm();
    const eyes = new THREE.PerspectiveCamera();
    stage.scene.add(arm.mesh);

    // Puts the arm where the hand is at a `time`, before a camera at `view`, and takes it off the bar.
    function moveArm(time, { from, at: aim, roll }) {
      const isOff = time > OFF_BAR[0] && time < OFF_BAR[1];
      const { bones } = stage.getRide().model.rider.ownBody.skeleton;
      for (const i of LEFT_ARM) bones[i].scale.setScalar(isOff ? 0.001 : 1);
      arm.mesh.visible = isOff;
      if (!isOff) return;
      eyes.position.set(from.x, from.y, from.z);
      eyes.lookAt(aim.x, aim.y, aim.z);
      eyes.rotateZ(roll);
      arm.mesh.position.copy(eyes.position);
      arm.mesh.quaternion.copy(eyes.quaternion);
      const [x, y, tilt, near] = readHand(time);
      const high = getHeight(near);
      arm.pose(x * high, (0.5 - y) * high, -near, (tilt * Math.PI) / 180);
    }

    // The opening of the helmet, dark and soft because it is so close to the eyes.
    function drawHelmet(context) {
      context.save();
      context.filter = 'blur(38px)';
      context.fillStyle = 'rgba(8, 8, 10, 0.94)';
      context.beginPath();
      context.rect(-200, -200, 1480, 2320);
      context.roundRect(-20, 70, 1120, 1960, [430, 430, 300, 300]);
      context.fill('evenodd');
      context.restore();
    }

    // The gutka on the visor, which the hand wipes off.
    function paintGutka(context, time) {
      glass.land(time - LANDS + 1 / 60);
      glass.update(1 / 30);
      for (const { from, to, leaves } of STROKES) {
        if (time <= from || wipedUntil >= to) continue;
        if (wipedUntil < from) {
          glass.startWipe();
          wipedUntil = from;
        }
        // The middle of the time that the shutter is open, in steps that leave no gaps.
        const until = Math.min(to, time - 1 / 60);
        for (; wipedUntil < until; wipedUntil += 1 / 300) {
          const [x, y, tilt, near] = readHand(wipedUntil);
          const pose = { x, y, tilt: (tilt * Math.PI) / 180, size: getHeight(near) };
          glass.wipe(pose, leaves);
        }
      }
      glass.draw(context, {
        soft: lerp(1.4, 6, easeBetween(...SEES_STREET, time)),
        share: 1 - 0.65 * easeBetween(...WIND, time)
      });
    }

    function paint(context, time) {
      if (time >= LANDS) paintGutka(context, time);
      else if (time > LANDS - 0.1)
        drawFlyingDrops(context, LANDS - time, { x: 250, y: 820 });
      drawHelmet(context);
      context.fillStyle = `rgba(6, 5, 5, ${0.93 * easeBetween(...DARKENS, time)})`;
      context.fillRect(0, 0, 1080, 1920);
    }

    return {
      cast: {
        hero: bike,
        look: { auto: 'classic', bike: 'night' },
        others: [
          { id: 'auto', vehicle: 'auto', ...OURS, track: auto },
          { id: 'obstacle', vehicle: 'auto', ...RIVAL, track: obstacle }
        ],
        keepsTraffic: chooseTraffic(kit, ({ along }) => along > 425)
      },
      prepare() {
        stage.getRide().model.showFromInside(true);
        hangDust(effects, at(START + 8), { count: 300, reach: 12 });
      },
      view(time) {
        const state = actors.getHero();
        const view = {
          // Where his eyes are, but without the springs and the lean of the bike.
          from: getPoint(state, EYES, getLevel),
          at: getPoint(state, { front: 7, right: -0.5, up: 0.95 }, getLevel),
          lens: LENS,
          aperture: time < SEES_STREET[1] ? 3 : 8,
          focus: lerp(0.4, 9, easeBetween(...SEES_STREET, time) ** 4),
          push: 1.5 * getPush(time, LANDS),
          roll: -0.15 * state.tilt
        };
        moveArm(time, view);
        return view;
      },
      paint
    };
  }
};
