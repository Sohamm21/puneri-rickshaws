// The opening of the helmet before the eyes of a biker, dark and soft because it is so close to them.
export function drawHelmet(context) {
  context.save();
  context.filter = 'blur(38px)';
  context.fillStyle = 'rgba(8, 8, 10, 0.94)';
  context.beginPath();
  context.rect(-200, -200, 1480, 2320);
  context.roundRect(-20, 70, 1120, 1960, [430, 430, 300, 300]);
  context.fill('evenodd');
  context.restore();
}
