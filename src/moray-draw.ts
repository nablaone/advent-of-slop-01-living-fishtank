// Drawing the morays: a spotted serpent body, a side-view head full of needle teeth,
// and, at the camera, a face-on head that stares and then lunges with its second jaw.
import { MORAY_SEGMENTS, morayScale, type Moray } from './moray.ts';

type Ctx = CanvasRenderingContext2D;

const N = MORAY_SEGMENTS;
const spotCache = new Map<number, { i: number; o: number; r: number }[]>();

function spots(m: Moray): { i: number; o: number; r: number }[] {
  let s = spotCache.get(m.id);
  if (s) return s;
  let seed = m.id * 9301 + 49297;
  const rnd = (): number => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  s = [];
  for (let i = 1; i < N - 2; i++) {
    for (let k = 0; k < 2; k++) s.push({ i, o: (rnd() - 0.5) * 1.6, r: 0.13 + rnd() * 0.17 });
  }
  spotCache.set(m.id, s);
  return s;
}

/** Curve through the midpoints of pts, starting from the current point at pts[0]. */
function smooth(ctx: Ctx, pts: { x: number; y: number }[]): void {
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  const last = pts[pts.length - 1]!;
  ctx.lineTo(last.x, last.y);
}

function widthAt(i: number, sc: number): number {
  const base = 13.5 * sc;
  if (i === 0) return base * 0.85;
  if (i < 4) return base * (0.92 + 0.02 * i);
  return base * (1 - 0.88 * ((i - 4) / (N - 4)));
}

export function drawMoray(ctx: Ctx, m: Moray, light: number, t: number): void {
  const sc = morayScale(m.z);
  const haze = Math.min(1, 0.3 + m.z * 1.4); // far ones fade into the water
  // The one at the camera comes out of the dark: keep it dark.
  const k = (0.6 + light * 0.4) * (0.6 + 0.4 * haze) * (m.state === 'visit' ? 0.55 : 1);
  const body = `hsl(${m.hue}, 30%, ${15 * k}%)`;
  const dark = `hsl(${m.hue}, 35%, ${6 * k}%)`;
  const spot = `hsl(60, 45%, ${38 * k}%)`;
  const pts = m.seg;

  ctx.save();
  ctx.globalAlpha = Math.min(1, 0.4 + m.z * 1.3);

  // Edge points and the "up" side for the fin.
  const left: { x: number; y: number }[] = [];
  const right: { x: number; y: number }[] = [];
  const fin: { x: number; y: number }[] = [];
  const normals: { x: number; y: number }[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    let tx = a.x - b.x;
    let ty = a.y - b.y;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const nx = -ty;
    const ny = tx;
    const w = widthAt(i, sc);
    const p = pts[i]!;
    normals.push({ x: nx, y: ny });
    left.push({ x: p.x + nx * w, y: p.y + ny * w });
    right.push({ x: p.x - nx * w, y: p.y - ny * w });
    const ux = ny < 0 ? nx : -nx;
    const uy = ny < 0 ? ny : -ny;
    fin.push({ x: p.x + ux * w * 0.9, y: p.y + uy * w * 0.9 });
  }

  // Dorsal fin running the whole length, into the tail.
  ctx.strokeStyle = `hsl(${m.hue}, 30%, ${30 * k}%)`;
  ctx.lineWidth = 5 * sc;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fin[3]!.x, fin[3]!.y);
  smooth(ctx, fin.slice(3));
  ctx.stroke();

  // Body.
  ctx.beginPath();
  ctx.moveTo(left[0]!.x, left[0]!.y);
  const tail = pts[pts.length - 1]!;
  smooth(ctx, [...left, tail, ...right.slice().reverse()]);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = spot;
  for (const s of spots(m)) {
    const p = pts[s.i]!;
    const n = normals[s.i]!;
    const w = widthAt(s.i, sc);
    ctx.beginPath();
    ctx.arc(p.x + n.x * s.o * w, p.y + n.y * s.o * w, s.r * w, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(1, sc);
  ctx.stroke();

  if (m.phase === 'stare' || m.phase === 'lunge') drawFace(ctx, m, sc, k, t);
  else drawSideHead(ctx, m, sc, k, body, dark, spot);
  ctx.restore();
}

function drawSideHead(ctx: Ctx, m: Moray, sc: number, k: number, body: string, dark: string, spot: string): void {
  const p0 = m.seg[0]!;
  const p1 = m.seg[1]!;
  const a = Math.atan2(p0.y - p1.y, p0.x - p1.x);
  const H = 26 * sc;
  const w = widthAt(1, sc) * 1.05;
  const hinge = { x: H * 0.02, y: w * 0.22 };
  const tip = { x: H * 0.98, y: w * 0.02 };
  const jaw = m.gape * 0.75;

  ctx.save();
  ctx.translate(p0.x, p0.y);
  ctx.rotate(a);
  if (Math.cos(a) < 0) ctx.scale(1, -1);

  // Inside of the mouth.
  const lowTip = rotate({ x: H * 0.9, y: -w * 0.05 }, jaw);
  ctx.fillStyle = '#3d0911';
  ctx.beginPath();
  ctx.moveTo(hinge.x, hinge.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(hinge.x + lowTip.x, hinge.y + lowTip.y);
  ctx.closePath();
  ctx.fill();

  // Lower jaw and its teeth.
  ctx.save();
  ctx.translate(hinge.x, hinge.y);
  ctx.rotate(jaw);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(H * 0.9, -w * 0.05);
  ctx.quadraticCurveTo(H * 0.6, w * 0.6, -H * 0.5, w * 0.78);
  ctx.lineTo(-H * 0.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(1, sc * 0.8);
  ctx.stroke();
  teeth(ctx, { x: H * 0.15, y: 0 }, { x: H * 0.86, y: -w * 0.05 }, 6, -w * 0.55, sc);
  ctx.restore();

  // Upper head.
  const g = ctx.createLinearGradient(0, -w, 0, w * 0.3);
  g.addColorStop(0, dark);
  g.addColorStop(0.5, body);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-H * 0.5, -w);
  ctx.bezierCurveTo(H * 0.3, -w * 1.2, H * 0.8, -w * 0.75, tip.x, tip.y - w * 0.12);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(hinge.x, hinge.y);
  ctx.lineTo(-H * 0.5, w * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-H * 0.2, -w * 1.08);
  ctx.bezierCurveTo(H * 0.3, -w * 1.2, H * 0.8, -w * 0.75, tip.x, tip.y - w * 0.12);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(hinge.x, hinge.y);
  ctx.stroke();
  teeth(ctx, { x: H * 0.12, y: hinge.y * 0.9 }, { x: H * 0.93, y: tip.y }, 7, w * 0.62, sc);

  // Spots on the head, a tube nostril, a mean eye and brow.
  ctx.fillStyle = spot;
  for (const [sx, sy] of [
    [-0.3, -0.5],
    [0.05, -0.75],
    [0.3, -0.35],
  ] as const) {
    ctx.beginPath();
    ctx.arc(H * sx, w * sy, w * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(1, sc * 1.2);
  ctx.beginPath();
  ctx.moveTo(H * 0.9, -w * 0.2);
  ctx.lineTo(H * 1.02, -w * 0.38);
  ctx.stroke();
  const ex = H * 0.56;
  const ey = -w * 0.52;
  // Eyes that glow in the dark.
  ctx.save();
  ctx.shadowColor = 'rgba(255, 220, 60, 0.9)';
  ctx.shadowBlur = Math.max(6, w * 0.9);
  ctx.fillStyle = 'hsl(50, 100%, 58%)';
  ctx.beginPath();
  ctx.arc(ex, ey, w * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(ex + w * 0.03, ey, w * 0.06, w * 0.19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#000';
  ctx.lineWidth = Math.max(1.2, w * 0.14);
  ctx.beginPath();
  ctx.moveTo(ex - w * 0.35, ey - w * 0.42);
  ctx.lineTo(ex + w * 0.35, ey - w * 0.12);
  ctx.stroke();
  ctx.restore();
}

/** A row of needle teeth from a to b, pointing by `len` along y. */
function teeth(ctx: Ctx, a: { x: number; y: number }, b: { x: number; y: number }, n: number, len: number, sc: number): void {
  ctx.fillStyle = '#f4f0e2';
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const x = a.x + (b.x - a.x) * u;
    const y = a.y + (b.y - a.y) * u;
    const l = len * (0.6 + 0.4 * Math.sin(u * Math.PI));
    const half = Math.max(0.8, 1.4 * sc);
    ctx.beginPath();
    ctx.moveTo(x - half, y);
    ctx.lineTo(x + half, y);
    ctx.lineTo(x + half * 0.3, y + l);
    ctx.closePath();
    ctx.fill();
  }
}

function rotate(p: { x: number; y: number }, a: number): { x: number; y: number } {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

/** Fixed, uneven tooth lengths so each mouth looks the same frame to frame. */
function toothLengths(n: number, seed: number): number[] {
  const out: number[] = [];
  let x = seed;
  for (let i = 0; i < n; i++) {
    x = (x * 9301 + 49297) % 233280;
    out.push(0.55 + (x / 233280) * 0.6);
  }
  return out;
}

/** Face-on head at the camera: it stares, then lunges with the second jaw. */
function drawFace(ctx: Ctx, m: Moray, sc: number, k: number, t: number): void {
  const R = 26 * sc;
  const p0 = m.seg[0]!;
  const lunge = m.phase === 'lunge';
  const p = m.phaseT;
  ctx.save();
  ctx.globalAlpha = 1;
  let x = p0.x;
  let y = p0.y + Math.sin(t * 1.3) * R * 0.015;
  if (lunge && p < 0.5) {
    x += (Math.random() - 0.5) * R * 0.08;
    y += (Math.random() - 0.5) * R * 0.08;
  }
  ctx.translate(x, y);

  // Head: almost black, lit from below by nothing.
  const g = ctx.createRadialGradient(0, R * 0.2, R * 0.2, 0, 0, R * 1.15);
  g.addColorStop(0, `hsl(${m.hue}, 25%, ${14 * k}%)`);
  g.addColorStop(1, `hsl(${m.hue}, 30%, ${4 * k}%)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, R * 1.05, R * 0.95, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `hsla(60, 40%, ${30 * k}%, 0.55)`;
  for (const [sx, sy, sr] of [
    [-0.75, -0.1, 0.06],
    [0.8, 0.05, 0.05],
    [-0.25, -0.75, 0.05],
    [0.35, -0.78, 0.04],
    [-0.85, 0.4, 0.05],
    [0.88, -0.35, 0.05],
    [0.6, -0.65, 0.04],
    [-0.55, -0.6, 0.04],
  ] as const) {
    ctx.beginPath();
    ctx.arc(R * sx, R * sy, R * sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Small glowing eyes and a heavy brow.
  for (const side of [-1, 1]) {
    const ex = side * R * 0.52;
    const ey = -R * 0.45;
    const er = R * (lunge ? 0.12 : 0.1);
    ctx.save();
    ctx.shadowColor = 'rgba(210, 255, 80, 0.95)';
    ctx.shadowBlur = er * 3;
    ctx.fillStyle = 'hsl(70, 100%, 62%)';
    ctx.beginPath();
    ctx.ellipse(ex, ey, er, er * 0.8, side * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(ex, ey, er * 0.18, er * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = R * 0.09;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * R * 0.2, ey - er * 0.6);
    ctx.lineTo(side * R * 0.82, ey - er * 2.2);
    ctx.stroke();
  }

  // The mouth.
  const gape = Math.max(0.25, m.gape);
  const cy = R * 0.25;
  const rx = R * (0.62 + gape * 0.18);
  const ry = R * 0.52 * gape;
  const throat = ctx.createRadialGradient(0, cy, 0, 0, cy, rx);
  throat.addColorStop(0, '#000');
  throat.addColorStop(0.55, '#1a0205');
  throat.addColorStop(1, '#5a0d16');
  ctx.fillStyle = throat;
  ctx.beginPath();
  ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // The second jaw, deep in the throat. On the lunge it shoots out at you.
  const ext = lunge ? Math.min(1, p / 0.22) : 0.12 + 0.04 * Math.sin(t * 3);
  if (ext > 0) {
    const jr = R * (0.12 + ext * 0.5);
    const jy = cy + ry * 0.05 * (1 - ext);
    ctx.save();
    ctx.beginPath();
    if (!lunge) ctx.ellipse(0, cy, rx * 0.95, ry * 0.95, 0, 0, Math.PI * 2);
    else ctx.rect(-R * 3, -R * 3, R * 6, R * 6);
    ctx.clip();
    ctx.fillStyle = '#6e1420';
    ctx.beginPath();
    ctx.ellipse(0, jy, jr, jr * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#050000';
    ctx.beginPath();
    ctx.ellipse(0, jy, jr * 0.72, jr * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const lens = toothLengths(12, m.id * 7 + 3);
    ctx.fillStyle = '#d8cfae';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const ox = Math.cos(a) * jr * 0.85;
      const oy = jy + Math.sin(a) * jr * 0.62;
      const ix = Math.cos(a) * jr * (0.85 - 0.45 * lens[i]!);
      const iy = jy + Math.sin(a) * jr * (0.62 - 0.32 * lens[i]!);
      const px = -Math.sin(a) * jr * 0.06;
      const py = Math.cos(a) * jr * 0.06;
      ctx.beginPath();
      ctx.moveTo(ox - px, oy - py);
      ctx.lineTo(ox + px, oy + py);
      ctx.lineTo(ix, iy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Needle teeth, long and uneven, slightly yellowed.
  const top = toothLengths(11, m.id * 13 + 1);
  const bot = toothLengths(9, m.id * 17 + 5);
  ctx.fillStyle = '#e6dcb8';
  for (let i = 0; i < 11; i++) {
    const u = (i + 0.5) / 11;
    const tx = -rx * 0.92 + u * rx * 1.84;
    const edge = cy - ry * Math.sqrt(Math.max(0, 1 - (tx / rx) ** 2));
    const l = ry * 0.75 * top[i]! * (0.5 + 0.5 * Math.sin(u * Math.PI));
    const half = R * 0.03;
    const lean = (tx / rx) * -half * 1.5;
    ctx.beginPath();
    ctx.moveTo(tx - half, edge - 2);
    ctx.lineTo(tx + half, edge - 2);
    ctx.lineTo(tx + lean, edge + l);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = 0; i < 9; i++) {
    const u = (i + 0.5) / 9;
    const tx = -rx * 0.85 + u * rx * 1.7;
    const edge = cy + ry * Math.sqrt(Math.max(0, 1 - (tx / rx) ** 2));
    const l = ry * 0.6 * bot[i]! * (0.5 + 0.5 * Math.sin(u * Math.PI));
    const half = R * 0.028;
    ctx.beginPath();
    ctx.moveTo(tx - half, edge + 2);
    ctx.lineTo(tx + half, edge + 2);
    ctx.lineTo(tx, edge - l);
    ctx.closePath();
    ctx.fill();
  }

  // Slime between the jaws.
  ctx.strokeStyle = 'rgba(200, 210, 170, 0.35)';
  ctx.lineWidth = Math.max(1, R * 0.012);
  for (const sx of [-0.35, 0.1, 0.42]) {
    const xx = rx * sx;
    const y1 = cy - ry * 0.8;
    const y2 = cy + ry * 0.8;
    ctx.beginPath();
    ctx.moveTo(xx, y1);
    ctx.quadraticCurveTo(xx + R * 0.05, (y1 + y2) / 2 + ry * 0.4, xx - R * 0.02, y2);
    ctx.stroke();
  }
  ctx.restore();
}
