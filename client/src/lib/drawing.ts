import { CANVAS_H, CANVAS_W, type DrawOp } from '@shared/types';

// Rendu des opérations de dessin sur un canevas de 800 × 600 (identique chez tous les joueurs).

export function clearCanvas(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

/** Trace un trait (ou la suite d'un trait à partir du point `from`). */
export function drawStroke(ctx: CanvasRenderingContext2D, color: string, size: number, points: number[], from = 0) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (points.length === 2) {
    ctx.beginPath();
    ctx.arc(points[0], points[1], size / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  const start = Math.max(0, from - 2);
  ctx.moveTo(points[start], points[start + 1]);
  for (let i = start + 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.stroke();
}

/** Pot de peinture : remplit la zone de couleur proche autour du point (tolérance pour les bords lissés). */
export function floodFill(ctx: CanvasRenderingContext2D, x: number, y: number, hex: string) {
  if (x < 0 || y < 0 || x >= CANVAS_W || y >= CANVAS_H) return;
  const img = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
  const d = img.data;
  const fill = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const i0 = (y * CANVAS_W + x) * 4;
  const target = [d[i0], d[i0 + 1], d[i0 + 2]];
  const TOL = 48;
  const same = (i: number) =>
    Math.abs(d[i] - target[0]) + Math.abs(d[i + 1] - target[1]) + Math.abs(d[i + 2] - target[2]) <= TOL;
  if (Math.abs(target[0] - fill[0]) + Math.abs(target[1] - fill[1]) + Math.abs(target[2] - fill[2]) <= 4) return;
  const seen = new Uint8Array(CANVAS_W * CANVAS_H);
  const stack = [x, y];
  while (stack.length) {
    const py = stack.pop()!;
    const px = stack.pop()!;
    let lx = px;
    while (lx >= 0 && !seen[py * CANVAS_W + lx] && same((py * CANVAS_W + lx) * 4)) lx--;
    lx++;
    let rx = px;
    while (rx < CANVAS_W && !seen[py * CANVAS_W + rx] && same((py * CANVAS_W + rx) * 4)) rx++;
    for (let cx = lx; cx < rx; cx++) {
      const k = py * CANVAS_W + cx;
      seen[k] = 1;
      d[k * 4] = fill[0];
      d[k * 4 + 1] = fill[1];
      d[k * 4 + 2] = fill[2];
      d[k * 4 + 3] = 255;
      for (const ny of [py - 1, py + 1]) {
        if (ny >= 0 && ny < CANVAS_H && !seen[ny * CANVAS_W + cx] && same((ny * CANVAS_W + cx) * 4)) stack.push(cx, ny);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function applyOp(ctx: CanvasRenderingContext2D, op: DrawOp, from = 0) {
  if (op.kind === 'clear') clearCanvas(ctx);
  else if (op.kind === 'fill') floodFill(ctx, op.x, op.y, op.color);
  else drawStroke(ctx, op.color, op.size, op.points, from);
}

export function renderAll(ctx: CanvasRenderingContext2D, ops: DrawOp[]) {
  clearCanvas(ctx);
  for (const op of ops) applyOp(ctx, op);
}
