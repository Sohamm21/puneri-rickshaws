// Our own small drawings of what a shop sells, for its board. Each is a list of shapes on a square
// of 100 by 100:
// - ['oval', colour, x, y, radiusX, radiusY]
// - ['box', colour, x, y, width, height, corner]
// - ['area', colour, ...x and y of every corner]
// - ['line', colour, thickness, ...x and y of every point]
// - ['ring', colour, thickness, x, y, radius]
export const BOARD_ICONS = {
  shirt: [
    [
      'area',
      '#2f6db5',
      32,
      14,
      8,
      30,
      18,
      48,
      28,
      42,
      28,
      88,
      72,
      88,
      72,
      42,
      82,
      48,
      92,
      30,
      68,
      14,
      50,
      26
    ],
    ['area', '#f4efe2', 36, 14, 50, 32, 64, 14, 50, 20],
    ['line', '#1c4678', 2, 50, 32, 50, 88],
    ['box', '#1c4678', 57, 44, 10, 11, 1]
  ],
  jeans: [
    ['area', '#2b4d86', 27, 10, 73, 10, 82, 92, 59, 92, 50, 42, 41, 92, 18, 92],
    ['box', '#1b335c', 27, 10, 46, 8, 1],
    ['line', '#e0a03a', 2, 50, 18, 50, 40],
    ['line', '#e0a03a', 2, 30, 24, 40, 30, 42, 18],
    ['line', '#e0a03a', 2, 70, 24, 60, 30, 58, 18],
    ['oval', '#e0a03a', 50, 14, 2.5, 2.5]
  ],
  dress: [
    ['area', '#c22a68', 36, 10, 64, 10, 76, 32, 66, 38, 80, 90, 20, 90, 34, 38, 24, 32],
    ['area', '#f4d9b8', 41, 10, 50, 24, 59, 10],
    ['line', '#f0bd3c', 4, 21, 85, 79, 85],
    ['line', '#f0bd3c', 3, 34, 40, 66, 40]
  ],
  saree: [
    ['oval', '#8a5a3c', 50, 16, 9, 10],
    ['oval', '#241a18', 50, 10, 10, 7],
    ['area', '#b3204e', 36, 30, 64, 30, 66, 52, 78, 92, 22, 92, 34, 52],
    ['area', '#e9a62c', 58, 28, 68, 32, 40, 62, 26, 92, 14, 88, 32, 54],
    ['line', '#fff0c0', 2, 63, 31, 36, 60, 20, 89],
    ['line', '#e9a62c', 4, 24, 89, 77, 89]
  ],
  phone: [
    ['box', '#20242b', 28, 8, 44, 84, 8],
    ['box', '#58b6dd', 32, 17, 36, 62, 1],
    ['oval', '#8d949c', 50, 86, 3.5, 3.5],
    ['area', '#d9f1fa', 32, 17, 56, 17, 32, 60],
    ['line', '#e98a1c', 8, 72, 94, 92, 66],
    ['ring', '#e98a1c', 7, 90, 58, 7]
  ],
  screen: [
    ['box', '#22262c', 8, 16, 84, 56, 4],
    ['box', '#3a93c9', 13, 21, 74, 46, 1],
    ['area', '#8fd0ea', 13, 21, 58, 21, 30, 67, 13, 67],
    ['box', '#22262c', 45, 72, 10, 10, 0],
    ['box', '#22262c', 30, 81, 40, 6, 2]
  ],
  shoe: [
    ['area', '#7a3b1c', 12, 30, 34, 30, 48, 48, 84, 58, 92, 72, 12, 72],
    ['box', '#2a1a14', 10, 70, 84, 9, 3],
    ['box', '#2a1a14', 10, 76, 22, 8, 1],
    ['line', '#f1dfbd', 3, 36, 44, 46, 36],
    ['line', '#f1dfbd', 3, 43, 50, 53, 43],
    ['line', '#a55c30', 3, 14, 42, 30, 42]
  ],
  books: [
    ['box', '#b52a22', 10, 66, 76, 18, 2],
    ['box', '#f3ecd8', 20, 70, 66, 10, 0],
    ['box', '#1d6a48', 18, 46, 72, 18, 2],
    ['box', '#f3ecd8', 18, 50, 62, 10, 0],
    ['box', '#e2a11f', 12, 26, 68, 18, 2],
    ['box', '#f3ecd8', 22, 30, 58, 10, 0],
    ['line', '#2b3a70', 6, 26, 20, 74, 12],
    ['area', '#f1d2a4', 74, 9, 84, 11, 75, 15]
  ],
  tea: [
    ['area', '#e6eef0', 28, 30, 72, 30, 66, 88, 34, 88],
    ['area', '#b5672b', 30, 40, 70, 40, 65, 84, 35, 84],
    ['oval', '#d79a5c', 50, 40, 20, 4],
    ['line', '#ffffff', 3, 40, 46, 43, 80],
    ['line', '#8f9698', 3, 40, 22, 36, 15, 42, 8],
    ['line', '#8f9698', 3, 58, 22, 54, 15, 60, 8]
  ],
  printer: [
    ['box', '#fbfaf5', 28, 8, 44, 34, 0],
    ['box', '#40474f', 10, 38, 80, 34, 5],
    ['box', '#1f2429', 22, 58, 56, 6, 1],
    ['box', '#fbfaf5', 26, 62, 48, 30, 0],
    ['line', '#3b6fb5', 3, 33, 71, 67, 71],
    ['line', '#3b6fb5', 3, 33, 79, 60, 79],
    ['oval', '#5fd06a', 80, 47, 3, 3]
  ],
  medicine: [
    ['box', '#1b8a4c', 36, 10, 28, 80, 3],
    ['box', '#1b8a4c', 10, 36, 80, 28, 3],
    ['box', '#f6f6ee', 30, 43, 40, 14, 7],
    ['box', '#e9a12c', 50, 43, 20, 14, 7]
  ],
  iceCream: [
    ['area', '#d99a4e', 32, 48, 68, 48, 50, 94],
    ['line', '#a86c2c', 2, 40, 50, 56, 78],
    ['line', '#a86c2c', 2, 60, 50, 44, 78],
    ['oval', '#f3a6bd', 40, 38, 16, 15],
    ['oval', '#f7ead0', 61, 38, 16, 15],
    ['oval', '#7a4526', 50, 22, 16, 14],
    ['oval', '#c81f2e', 50, 8, 5, 5]
  ],
  watch: [
    ['box', '#7a4a28', 58, 6, 18, 88, 4],
    ['oval', '#c99a34', 67, 50, 21, 21],
    ['oval', '#fbf8ec', 67, 50, 16, 16],
    ['line', '#24201c', 3, 67, 39, 67, 50, 75, 54],
    ['ring', '#24201c', 4, 14, 68, 12],
    ['ring', '#24201c', 4, 42, 68, 12],
    ['line', '#24201c', 4, 25, 65, 31, 65],
    ['line', '#24201c', 4, 3, 64, 8, 48]
  ],
  glasses: [
    ['oval', '#a9d3e2', 27, 54, 18, 16],
    ['oval', '#a9d3e2', 73, 54, 18, 16],
    ['ring', '#23201f', 6, 27, 54, 19],
    ['ring', '#23201f', 6, 73, 54, 19],
    ['line', '#23201f', 6, 45, 50, 55, 50],
    ['line', '#23201f', 5, 9, 48, 4, 32],
    ['line', '#23201f', 5, 91, 48, 96, 32],
    ['line', '#ffffff', 3, 18, 56, 28, 44]
  ],
  bus: [
    ['box', '#d8481f', 8, 24, 84, 50, 7],
    ['box', '#bfe3ef', 14, 31, 62, 18, 2],
    ['box', '#bfe3ef', 80, 31, 12, 22, 2],
    ['line', '#d8481f', 4, 34, 30, 34, 50],
    ['line', '#d8481f', 4, 55, 30, 55, 50],
    ['line', '#f7e7bb', 4, 8, 60, 92, 60],
    ['oval', '#22201f', 28, 75, 10, 10],
    ['oval', '#22201f', 72, 75, 10, 10],
    ['oval', '#b9b9b4', 28, 75, 4, 4],
    ['oval', '#b9b9b4', 72, 75, 4, 4]
  ],
  scissors: [
    ['line', '#8d979d', 7, 26, 8, 62, 66],
    ['line', '#aab4ba', 7, 70, 8, 34, 66],
    ['ring', '#b5231f', 7, 27, 78, 12],
    ['ring', '#b5231f', 7, 69, 78, 12],
    ['oval', '#333333', 48, 44, 3, 3]
  ],
  bag: [
    ['ring', '#4a2413', 6, 50, 28, 15],
    ['box', '#9a4a22', 14, 32, 72, 56, 8],
    ['box', '#6d3115', 14, 52, 72, 6, 0],
    ['box', '#e4b34a', 44, 48, 12, 15, 2],
    ['line', '#e8c48a', 2, 20, 38, 80, 38]
  ],
  sweets: [
    ['oval', '#f0a01e', 34, 58, 15, 15],
    ['oval', '#f0a01e', 66, 58, 15, 15],
    ['oval', '#f7b63c', 50, 34, 15, 15],
    ['oval', '#5f8f35', 50, 29, 4, 3],
    ['oval', '#5f8f35', 32, 53, 4, 3],
    ['oval', '#5f8f35', 68, 53, 4, 3],
    ['area', '#a9b0b4', 6, 70, 94, 70, 80, 84, 20, 84]
  ],
  cricket: [
    ['line', '#3a4a9a', 8, 72, 8, 60, 30],
    ['line', '#e2b878', 19, 55, 38, 32, 82],
    ['line', '#c08e4c', 3, 60, 44, 38, 84],
    ['oval', '#b8231d', 74, 70, 14, 14],
    ['line', '#f5e6d8', 2.5, 66, 60, 82, 80]
  ],
  plate: [
    ['oval', '#dfe3e2', 50, 52, 30, 30],
    ['oval', '#fbfaf4', 50, 52, 22, 22],
    ['oval', '#d8842a', 44, 48, 9, 8],
    ['oval', '#4e8a34', 58, 58, 8, 7],
    ['oval', '#f2d06a', 57, 44, 6, 6],
    ['line', '#7d868b', 5, 10, 14, 10, 88],
    ['line', '#7d868b', 2.5, 5, 14, 5, 32, 15, 32, 15, 14],
    ['line', '#7d868b', 5, 90, 40, 90, 88],
    ['oval', '#7d868b', 90, 28, 6, 13]
  ],
  bed: [
    ['box', '#6b3b1e', 8, 22, 8, 62, 1],
    ['box', '#6b3b1e', 84, 44, 8, 40, 1],
    ['box', '#f6f1e2', 16, 46, 24, 14, 5],
    ['box', '#2f6db5', 34, 50, 50, 20, 3],
    ['box', '#6b3b1e', 12, 68, 76, 7, 0],
    ['oval', '#e9bf3a', 66, 20, 10, 10]
  ],
  cap: [
    ['area', '#22335f', 50, 18, 96, 40, 50, 62, 4, 40],
    ['area', '#17233f', 24, 52, 24, 72, 50, 84, 76, 72, 76, 52, 50, 64],
    ['line', '#e2a11f', 3, 50, 40, 88, 48, 88, 74],
    ['oval', '#e2a11f', 88, 78, 4, 7]
  ],
  tooth: [
    [
      'area',
      '#ffffff',
      24,
      16,
      50,
      24,
      76,
      16,
      86,
      36,
      76,
      60,
      70,
      90,
      60,
      88,
      52,
      62,
      48,
      62,
      40,
      88,
      30,
      90,
      24,
      60,
      14,
      36
    ],
    [
      'line',
      '#3f8fc0',
      4,
      24,
      16,
      50,
      24,
      76,
      16,
      86,
      36,
      76,
      60,
      70,
      90,
      60,
      88,
      52,
      62,
      48,
      62,
      40,
      88,
      30,
      90,
      24,
      60,
      14,
      36,
      24,
      16
    ],
    ['line', '#a9d3e2', 4, 26, 28, 24, 42]
  ],
  mirror: [
    ['oval', '#c22a68', 42, 36, 28, 28],
    ['oval', '#d6eef5', 42, 36, 21, 21],
    ['line', '#c22a68', 9, 42, 64, 42, 92],
    ['line', '#ffffff', 3, 32, 40, 44, 24],
    ['box', '#2a2326', 72, 58, 14, 32, 2],
    ['area', '#d3203f', 74, 58, 74, 42, 84, 34, 84, 58]
  ],
  thread: [
    ['box', '#8a5a30', 20, 12, 40, 9, 2],
    ['box', '#c0302a', 25, 21, 30, 54, 2],
    ['box', '#8a5a30', 20, 75, 40, 9, 2],
    ['line', '#8d1d1a', 2, 25, 34, 55, 30],
    ['line', '#8d1d1a', 2, 25, 48, 55, 44],
    ['line', '#8d1d1a', 2, 25, 62, 55, 58],
    ['line', '#c0302a', 2, 55, 66, 70, 80, 82, 60, 78, 22],
    ['line', '#9aa3a8', 4, 78, 12, 78, 84]
  ]
};

const DRAW = {
  oval(context, colour, [x, y, radiusX, radiusY]) {
    context.fillStyle = colour;
    context.beginPath();
    context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    context.fill();
  },
  box(context, colour, [x, y, width, height, corner]) {
    context.fillStyle = colour;
    context.beginPath();
    context.roundRect(x, y, width, height, corner);
    context.fill();
  },
  area(context, colour, points) {
    context.fillStyle = colour;
    tracePoints(context, points);
    context.fill();
  },
  line(context, colour, [thickness, ...points]) {
    context.strokeStyle = colour;
    context.lineWidth = thickness;
    tracePoints(context, points);
    context.stroke();
  },
  ring(context, colour, [thickness, x, y, radius]) {
    context.strokeStyle = colour;
    context.lineWidth = thickness;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.stroke();
  }
};

// Starts a path through points given as x, y, x, y and so on.
function tracePoints(context, points) {
  context.beginPath();
  for (let i = 0; i < points.length; i += 2) context.lineTo(points[i], points[i + 1]);
}

// Draws one of BOARD_ICONS around a middle, `size` pixels wide and high.
export function drawBoardIcon(context, name, x, y, size) {
  context.save();
  context.translate(x - size / 2, y - size / 2);
  context.scale(size / 100, size / 100);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const [shape, colour, ...numbers] of BOARD_ICONS[name]) {
    DRAW[shape](context, colour, numbers);
  }
  context.restore();
}
