import * as THREE from 'three';
import { changeShader } from '../../shaderChanges.js';
import { nightfall } from '../nightfall.js';
import {
  getShopPictures,
  PICTURE_COLUMNS,
  PICTURE_ROWS,
  STOCKS
} from './shopPictures.js';
import { PICTURE } from './shopShelves.js';

// Shows a room behind a flat piece of wall. For every pixel it works out where the line of sight
// would hit the walls, floor or ceiling of a box behind it, so a whole shop costs two triangles
// and still shifts like a real one when driving past.

// How wide one picture is on the back wall, in metres.
const PICTURE_WIDTH = 5.2;
const DAY_GLOW = 0.1;
const NIGHT_GLOW = 1.2;

const VERTEX_VIEW = /* glsl */ `
#include <begin_vertex>
{
  vec3 roomFacing = normalize(mat3(modelMatrix) * objectNormal);
  vec3 roomSight = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;
  vRoomSight = vec3(
    dot(roomSight, vec3(roomFacing.z, 0.0, -roomFacing.x)), roomSight.y, -dot(roomSight, roomFacing));
}
`;

const FRAGMENT_SETUP = /* glsl */ `
#include <common>
varying vec3 vRoomSight;
uniform float nightfall;
uniform sampler2D roomPictures;

struct Room {
  vec3 colour;
  // How well its own lamps and the street light up this spot, and how bright a lamp it is.
  float lit;
  float daylit;
  float lamp;
};

vec4 readRoomPicture(float number, vec2 spot, float blur) {
  vec2 grid = vec2(${PICTURE_COLUMNS}.0, ${PICTURE_ROWS}.0);
  // Stays clear of the neighbouring pictures, further when it is blurred.
  vec2 margin = exp2(blur) * 0.6 / vec2(${PICTURE.width}.0, ${PICTURE.height}.0);
  vec2 cell = vec2(mod(number, grid.x), grid.y - 1.0 - floor(number / grid.x));
  return textureLod(roomPictures, (cell + clamp(spot, margin, 1.0 - margin)) / grid, blur);
}

// \`spot\` is where the opening is looked through, in metres from its bottom left corner, and
// \`size\` the room's width, height and depth. \`layer\` is how deep the counter stands, from 0 to 1.
Room lookIntoRoom(vec2 spot, vec3 size, float picture, float shift, float layer, float metresPerPixel) {
  vec3 sight = vRoomSight;
  sight.z = max(sight.z, 1e-3);
  vec2 wallAhead = vec2(sight.x > 0.0 ? size.x : 0.0, sight.y > 0.0 ? size.y : 0.0);
  vec2 safe = mix(vec2(1e-5), sight.xy, step(1e-5, abs(sight.xy)));
  vec2 toSide = max((wallAhead - spot) / safe, 0.0);
  float toBack = size.z / sight.z;
  float far = min(toBack, min(toSide.x, toSide.y));
  vec3 hit = vec3(spot, 0.0) + sight * far;
  float blur = clamp(
    log2(metresPerPixel * (1.0 + far) * ${(PICTURE.width / PICTURE_WIDTH).toFixed(1)}), 0.0, 4.0);

  Room room;
  room.lamp = 0.0;
  bool isLevel = toSide.y <= min(toBack, toSide.x);
  float along = toBack <= toSide.x ? shift + hit.x / ${PICTURE_WIDTH} : hit.z / ${PICTURE_WIDTH};
  if (isLevel && sight.y > 0.0) {
    room.colour = vec3(0.52, 0.5, 0.46);
    // A tube light on the ceiling.
    vec2 tube = abs(hit.xz / size.xz - vec2(0.5, 0.42)) - vec2(0.3, 0.035);
    room.lamp = 1.0 - smoothstep(0.0, 0.015, max(tube.x, tube.y));
  } else if (isLevel) {
    room.colour = vec3(0.3, 0.27, 0.23);
  } else {
    room.colour = readRoomPicture(picture, vec2(along, hit.y / size.y), blur).rgb;
  }
  // Corners and the back of the shop get less light.
  vec2 fromEdge = min(hit.xy, size.xy - hit.xy);
  float corner = 0.65 + 0.35 * smoothstep(0.0, 0.5, max(min(fromEdge.x, fromEdge.y), size.z - hit.z));
  float inside = hit.z / size.z;
  room.lit = corner * mix(0.55, 1.0, hit.y / size.y) * mix(0.8, 1.0, inside);
  room.daylit = corner * mix(0.75, 0.34, smoothstep(0.0, 1.0, inside));

  float toLayer = layer * toBack;
  if (toLayer < far) {
    vec2 place = spot + sight.xy * toLayer;
    vec4 thing = readRoomPicture(
      picture + ${STOCKS.length}.0, vec2(shift + place.x / ${PICTURE_WIDTH}, place.y / size.y), blur);
    room.colour = mix(room.colour, thing.rgb, thing.a);
    room.lit = mix(room.lit, 0.85, thing.a);
    room.daylit = mix(room.daylit, 0.6, thing.a);
    room.lamp *= 1.0 - thing.a;
  }
  return room;
}

// Some shops have warm bulbs and others white tubes.
vec3 getRoomLamp(float luck) {
  return mix(vec3(1.0, 0.7, 0.4), vec3(0.86, 0.95, 1.0), smoothstep(0.35, 0.75, luck));
}
`;

// Replaces the surface with the room, once weather and scans are done with it.
const FRAGMENT_COLOUR = /* glsl */ `
#include <metalnessmap_fragment>
diffuseColor.rgb = mix(diffuseColor.rgb, room.colour * room.daylit, roomShare);
roughnessFactor = mix(roughnessFactor, mix(0.95, 0.06, roomGlass), roomShare);
`;

const FRAGMENT_GLOW = /* glsl */ `
#include <emissivemap_fragment>
normal = normalize(mix(normal, nonPerturbedNormal, roomShare));
totalEmissiveRadiance += roomShare * roomPower * getRoomLamp(roomLuck)
  * (room.colour * room.lit + room.lamp * 0.7) * mix(${DAY_GLOW}, ${NIGHT_GLOW}, nightfall);
`;

// Sunlight only gets in as far as the floor behind the door.
const FRAGMENT_SUN = /* glsl */ `
#include <lights_fragment_end>
reflectedLight.directDiffuse *= 1.0 - 0.65 * roomShare * roomShade;
`;

// The parts that say where the rooms are. Each sets room, roomShare (0 for plain wall),
// roomGlass, roomPower (0 for no lamps), roomShade (0 for a closed shutter) and roomLuck.
const KINDS = {
  // Openings with their own attributes, from createRoomFront.
  fitted: {
    vertex: /* glsl */ `
attribute vec4 room;
attribute vec4 roomLook;
attribute vec2 roomSpot;
flat varying vec4 vRoom;
flat varying vec4 vRoomLook;
varying vec2 vRoomSpot;
`,
    pass: 'vRoom = room;\nvRoomLook = roomLook;\nvRoomSpot = roomSpot;\n',
    fragment: /* glsl */ `
flat varying vec4 vRoom;
flat varying vec4 vRoomLook;
varying vec2 vRoomSpot;
`,
    look: /* glsl */ `
float roomPixel = sqrt(length(dFdx(vRoomSpot)) * length(dFdy(vRoomSpot)));
Room room = lookIntoRoom(vRoomSpot, vRoom.xyz, vRoom.w, 0.0, vRoomLook.y, roomPixel);
float roomShare = 1.0;
float roomGlass = vRoomLook.x;
float roomPower = vRoomLook.z;
float roomShade = vRoomLook.z;
room.daylit = mix(0.95, room.daylit, roomShade);
float roomLuck = vRoomLook.w;
`
  },
  // Every other bay of the painted ground floors in facadeTextures.js.
  painted: {
    vertex: 'flat varying float roomHouse;\n',
    // Has to be exactly the same all over a wall, or its rooms would sparkle.
    pass: 'roomHouse = floor(color.r * 97.0);\n',
    fragment: 'flat varying float roomHouse;\nuniform float roomBays;\n',
    look: /* glsl */ `
vec2 roomBay = vMapUv * vec2(roomBays, 1.0);
float roomNumber = floor(roomBay.x);
vec2 roomSpot = (vec2(fract(roomBay.x), vMapUv.y) - vec2(0.08, 0.0)) * vec2(3.6, 3.9);
vec3 roomSize = vec3(3.024, 2.95, 2.8);
float roomLuck = fract(sin(dot(vec2(roomNumber, roomHouse), vec2(12.99, 78.23))) * 4375.5);
vec2 roomStep = vec2(length(dFdx(roomBay * vec2(3.6, 3.9))), length(dFdy(roomBay * vec2(3.6, 3.9))));
Room room = lookIntoRoom(clamp(roomSpot, vec2(0.0), roomSize.xy), roomSize,
  floor(fract(roomLuck * 7.0) * ${STOCKS.length - 1}.0), roomLuck * 0.4, 0.3,
  sqrt(roomStep.x * roomStep.y));
float roomShare = mod(roomNumber, 2.0) * step(0.0, roomSpot.x) * step(roomSpot.x, roomSize.x)
  * step(roomSpot.y, roomSize.y);
float roomGlass = 0.0;
float roomShade = 1.0;
// A few have closed for the day.
float roomPower = step(0.25, fract(roomLuck * 31.0));
`
  }
};

// Makes a material show rooms. `kind` is one of KINDS. Returns the material.
function showRooms(material, kind, uniforms = {}) {
  const { vertex, pass, fragment, look } = KINDS[kind];
  return changeShader(material, `rooms ${kind}`, (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      nightfall,
      roomPictures: { value: getShopPictures() }
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vRoomSight;\n${vertex}`
      )
      .replace('#include <begin_vertex>', VERTEX_VIEW + pass);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_SETUP + fragment)
      .replace('#include <metalnessmap_fragment>', look + FRAGMENT_COLOUR)
      .replace('#include <emissivemap_fragment>', FRAGMENT_GLOW)
      .replace('#include <lights_fragment_end>', FRAGMENT_SUN);
  });
}

// Puts a shop into every other bay of a painted ground floor with `bays` to a picture.
export function showPaintedRooms(material, bays) {
  return showRooms(material, 'painted', { roomBays: { value: bays } });
}

// The material for merged shapes from createRoomFront.
export function createRoomMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  // Dirt from the wall would lie on the air inside.
  Object.assign(material.userData, { staysClean: true, castsNoShadow: true });
  return showRooms(material, 'fitted');
}

// An opening in a wall at height `y`, facing +z, with a room of `depth` behind it. `stock` picks
// its picture, `glass` is 1 for a shop window, and `luck` from 0 to 1 the colour of its lamps.
export function createRoomFront({
  width,
  height,
  y,
  z,
  depth,
  stock,
  glass = 0,
  luck = 0.5
}) {
  const front = new THREE.PlaneGeometry(width, height).toNonIndexed();
  const { position } = front.attributes;
  const picture = STOCKS.indexOf(stock);
  const room = [];
  const look = [];
  const spots = [];
  for (let i = 0; i < position.count; i++) {
    room.push(width, height, depth, picture);
    look.push(glass, 0.35, stock === 'closed' ? 0 : 1, luck);
    spots.push(position.getX(i) + width / 2, position.getY(i) + height / 2);
  }
  front.deleteAttribute('uv');
  front.setAttribute('room', new THREE.Float32BufferAttribute(room, 4));
  front.setAttribute('roomLook', new THREE.Float32BufferAttribute(look, 4));
  front.setAttribute('roomSpot', new THREE.Float32BufferAttribute(spots, 2));
  return front.translate(0, y + height / 2, z);
}
