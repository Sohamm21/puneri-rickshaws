import * as THREE from 'three';

// Changes the paint of shapes that have their colours baked in, such as those of `mergeColoured`. They list where
// each part lies in `userData.ranges`, as { name, start, count, colour }.

const from = new THREE.Color();
const to = new THREE.Color();

const readTriple = (attribute, i) => [
  attribute.getX(i),
  attribute.getY(i),
  attribute.getZ(i)
];

// Notes how a part was made, before it gets another paint for the first time.
function rememberBase(range, finish) {
  range.base ??= {
    colour: range.colour,
    finish: finish ? readTriple(finish, range.start) : null,
    wear: 0
  };
  return range.base;
}

// Fills one part of an attribute with the same numbers.
function fill(attribute, { start, count }, values) {
  for (let i = start; i < start + count; i++)
    attribute.array.set(values, i * attribute.itemSize);
  attribute.needsUpdate = true;
}

// Paints one part in another colour and keeps its shading.
function changeColour(attribute, range, colour) {
  if (range.colour === colour) return;
  const before = from.set(range.colour).toArray();
  const after = to.set(colour).toArray();
  // Where the shade is read, because a channel of 00 does not show any.
  const clearest = before.indexOf(Math.max(...before));
  const { array } = attribute;
  for (let i = range.start * 3; i < (range.start + range.count) * 3; i += 3) {
    const shade = before[clearest] > 0 ? array[i + clearest] / before[clearest] : 1;
    for (let channel = 0; channel < 3; channel++)
      array[i + channel] = after[channel] * shade;
  }
  range.colour = colour;
  attribute.needsUpdate = true;
}

// Draws a part or takes it out of the picture, by laying all of its points on each other.
function setHidden(attribute, range, isHidden) {
  if (isHidden === Boolean(range.places)) return;
  const from = range.start * 3;
  const to = from + range.count * 3;
  if (isHidden) {
    range.places = attribute.array.slice(from, to);
    fill(attribute, range, range.places.slice(0, 3));
  } else {
    attribute.array.set(range.places, from);
    attribute.needsUpdate = true;
    range.places = null;
  }
}

// Paints the parts of a shape. `paints` has { colour, finish, wear, isHidden } by the name of the part, and what is left
// out is as it was made. A finish is [roughness, metalness] as in finishes.js, and `wear` that of wornPaint.js.
export function recolour(geometry, paints) {
  const { color, finish, position } = geometry.attributes;
  for (const range of geometry.userData.ranges ?? []) {
    const base = rememberBase(range, finish);
    const paint = { ...base, ...paints[range.name] };
    changeColour(color, range, paint.colour);
    setHidden(position, range, Boolean(paint.isHidden));
    if (base.finish) fill(finish, range, [...paint.finish.slice(0, 2), base.finish[2]]);
    if (paint.wear > 0 && !geometry.attributes.wear) {
      const wear = new THREE.BufferAttribute(new Float32Array(position.count), 1);
      geometry.setAttribute('wear', wear);
    }
    if (geometry.attributes.wear) fill(geometry.attributes.wear, range, [paint.wear]);
  }
}

// Joins `parts` of { geometry, colour, finish, wear } into one shape with their paint baked in.
export function bakeParts(parts) {
  const total = parts.reduce(
    (sum, { geometry }) => sum + (geometry.index ?? geometry.attributes.position).count,
    0
  );
  const arrays = {
    position: new Float32Array(total * 3),
    normal: new Float32Array(total * 3),
    color: new Float32Array(total * 3),
    finish: new Float32Array(total * 3),
    wear: new Float32Array(total)
  };
  const ranges = [];
  let start = 0;
  for (const {
    geometry,
    name,
    colour,
    finish: [rough, metal, glow = 0],
    wear = 0
  } of parts) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const { position, normal } = flat.attributes;
    const { count } = position;
    arrays.position.set(position.array, start * 3);
    arrays.normal.set(normal.array, start * 3);
    arrays.wear.fill(wear, start, start + count);
    const { r, g, b } = from.set(colour);
    for (let i = start; i < start + count; i++) {
      arrays.color.set([r, g, b], i * 3);
      arrays.finish.set([rough, metal, glow], i * 3);
    }
    ranges.push({ name, start, count, colour });
    start += count;
  }
  const baked = new THREE.BufferGeometry();
  for (const [name, array] of Object.entries(arrays))
    baked.setAttribute(name, new THREE.BufferAttribute(array, name === 'wear' ? 1 : 3));
  baked.userData.ranges = ranges;
  return baked;
}

// A copy with a paint of its own, that shares everything else with the shape it comes from.
export function shareShape(geometry) {
  const copy = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const isPaint = ['color', 'finish', 'wear'].includes(name);
    copy.setAttribute(name, isPaint ? attribute.clone() : attribute);
  }
  if (geometry.index) copy.setIndex(geometry.index);
  copy.userData.ranges = geometry.userData.ranges.map((range) => ({ ...range }));
  return copy;
}
