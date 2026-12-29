// What the pictures of all stalls are painted with. Every picture begins at 0, 0 of its own.

// One of a list, at random.
export const pick = (list, random) => list[Math.floor(random() * list.length)];

// Paints a whole picture in one colour.
export function fillAll(context, colour, width, height) {
  context.fillStyle = colour;
  context.fillRect(0, 0, width, height);
}

// Fills a shape through points given as x, y, x, y and so on.
export function fillArea(context, colour, points) {
  context.fillStyle = colour;
  context.beginPath();
  for (let i = 0; i < points.length; i += 2) context.lineTo(points[i], points[i + 1]);
  context.fill();
}

// A filled circle or oval.
export function fillOval(context, colour, x, y, radiusX, radiusY = radiusX) {
  context.fillStyle = colour;
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  context.fill();
}

// The outline of a circle or oval.
export function drawRing(context, colour, thickness, x, y, radiusX, radiusY = radiusX) {
  context.strokeStyle = colour;
  context.lineWidth = thickness;
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  context.stroke();
}

// Lines across, or from top to bottom if `isUpright`.
export function drawLines(
  context,
  width,
  height,
  spacing,
  thickness,
  colour,
  isUpright = false
) {
  context.fillStyle = colour;
  for (let at = 0; at < (isUpright ? width : height); at += spacing) {
    if (isUpright) context.fillRect(at, 0, thickness, height);
    else context.fillRect(0, at, width, thickness);
  }
}

// Dark hollows and pale ridges that run down cloth, starting `from` pixels below its top.
export function drawFolds(
  context,
  width,
  height,
  count,
  random,
  { from = 0, strength = 0.28 } = {}
) {
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.2 + random() * 0.6) / count) * width;
    const fold = context.createLinearGradient(x - 7, 0, x + 9, 0);
    fold.addColorStop(0, 'rgba(0,0,0,0)');
    fold.addColorStop(0.45, `rgba(0,0,0,${strength})`);
    fold.addColorStop(0.6, `rgba(255,255,255,${strength * 0.6})`);
    fold.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = fold;
    const top = from + random() * height * 0.15;
    context.fillRect(x - 7, top, 16, height - top);
  }
}

// A plain ground with short dark and pale marks, as on wood, sacks and cardboard.
export function drawSpeckled(context, width, height, colour, random, count) {
  fillAll(context, colour, width, height);
  for (let i = 0; i < count; i++) {
    context.fillStyle = random() < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,240,210,0.13)';
    context.fillRect(random() * width, random() * height, 3 + random() * 12, 1.5);
  }
}
