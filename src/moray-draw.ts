// Drawing the morays: a spotted serpent body, a side-view head full of needle teeth,
// and, at the camera, a face-on head that snarls and then grins like a movie star.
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
  const k = (0.6 + light * 0.4) * (0.6 + 0.4 * haze);
  const body = `hsl(${m.hue}, 38%, ${24 * k}%)`;
  const dark = `hsl(${m.hue}, 40%, ${11 * k}%)`;
  const spot = `hsl(52, 75%, ${60 * k}%)`;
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

  if (m.phase === 'snarl' || m.phase === 'grin') drawFace(ctx, m, sc, k, t);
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
  teeth(ctx, { x: H * 0.15, y: 0 }, { x: H * 0.86, y: -w * 0.05 }, 6, -w * 0.38, sc);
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
  teeth(ctx, { x: H * 0.12, y: hinge.y * 0.9 }, { x: H * 0.93, y: tip.y }, 7, w * 0.42, sc);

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

/** Face-on head at the camera: first a snarl, then the grin. */
function drawFace(ctx: Ctx, m: Moray, sc: number, k: number, t: number): void {
  const R = 26 * sc;
  const p0 = m.seg[0]!;
  const grin = m.phase === 'grin';
  const p = m.phaseT;
  ctx.save();
  ctx.globalAlpha = 1;
  let x = p0.x;
  let y = p0.y + Math.sin(t * 3) * R * 0.03;
  if (!grin) {
    x += (Math.random() - 0.5) * R * 0.06;
    y += (Math.random() - 0.5) * R * 0.06;
  }
  ctx.translate(x, y);
  if (grin) ctx.rotate(Math.sin(p * 2.2) * 0.06);

  // Head.
  const g = ctx.createRadialGradient(-R * 0.3, -R * 0.4, R * 0.1, 0, 0, R * 1.1);
  g.addColorStop(0, `hsl(${m.hue}, 38%, ${36 * k}%)`);
  g.addColorStop(1, `hsl(${m.hue}, 40%, ${16 * k}%)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, R, R * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `hsl(52, 75%, ${58 * k}%)`;
  for (const [sx, sy, sr] of [
    [-0.7, -0.05, 0.08],
    [0.75, 0.1, 0.07],
    [-0.15, -0.72, 0.07],
    [0.3, -0.75, 0.06],
    [-0.8, 0.35, 0.06],
    [0.82, -0.3, 0.06],
  ] as const) {
    ctx.beginPath();
    ctx.arc(R * sx, R * sy, R * sr, 0, Math.PI * 2);
    ctx.fill();
  }
  if (grin) {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(-R * 0.4, -R * 0.5, R * 0.3, R * 0.14, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyes and brows.
  const wink = grin && p > 0.9 && p < 1.5;
  for (const side of [-1, 1]) {
    const ex = side * R * 0.48;
    const ey = -R * 0.33;
    const er = R * 0.17;
    if (side === 1 && wink) {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = R * 0.05;
      ctx.beginPath();
      ctx.arc(ex, ey + er * 0.3, er * 0.8, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else {
      ctx.fillStyle = grin ? '#fff7d6' : 'hsl(50, 100%, 58%)';
      ctx.shadowColor = grin ? 'transparent' : 'rgba(255, 220, 60, 0.9)';
      ctx.shadowBlur = grin ? 0 : er * 1.5;
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      if (grin) ctx.arc(ex + side * er * 0.1, ey + er * 0.1, er * 0.55, 0, Math.PI * 2);
      else ctx.ellipse(ex, ey, er * 0.25, er * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      if (grin) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(ex - er * 0.2, ey - er * 0.2, er * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#0a0a0a';
    ctx.lineWidth = R * 0.08;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (grin) {
      // Raised, charming.
      const lift = R * (0.08 + 0.05 * Math.sin(p * 5));
      ctx.moveTo(ex - side * er * 1.1, ey - er * 1.3 - lift * (side === 1 ? 1.4 : 0.6));
      ctx.quadraticCurveTo(ex, ey - er * 2.1 - lift, ex + side * er * 1.2, ey - er * 1.4);
    } else {
      // Angry V.
      ctx.moveTo(side * R * 0.18, ey - er * 0.9);
      ctx.lineTo(side * R * 0.78, ey - er * 1.9);
    }
    ctx.stroke();
  }

  if (grin) drawGrin(ctx, R, p);
  else drawSnarl(ctx, R, m.gape);
  ctx.restore();

  if (grin && p > 0.5 && m.line) speech(ctx, x, y, R, m.line, Math.min(1, (p - 0.5) * 4));
}

function drawSnarl(ctx: Ctx, R: number, gape: number): void {
  const cy = R * 0.3;
  const rx = R * 0.55;
  const ry = R * 0.34 * Math.max(0.3, gape);
  ctx.fillStyle = '#3d0911';
  ctx.beginPath();
  ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4f0e2';
  for (let i = 0; i < 9; i++) {
    const u = (i + 0.5) / 9;
    const x = -rx * 0.9 + u * rx * 1.8;
    const top = cy - ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2));
    const bot = cy + ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2));
    const l = ry * (0.5 + 0.4 * Math.sin(u * Math.PI));
    const half = R * 0.035;
    ctx.beginPath();
    ctx.moveTo(x - half, top - 1);
    ctx.lineTo(x + half, top - 1);
    ctx.lineTo(x, top + l);
    ctx.closePath();
    ctx.fill();
    if (i % 2 === 0) {
      ctx.beginPath();
      ctx.moveTo(x - half, bot + 1);
      ctx.lineTo(x + half, bot + 1);
      ctx.lineTo(x, bot - l * 0.8);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawGrin(ctx: Ctx, R: number, p: number): void {
  // The smile springs open.
  const s = p < 0.3 ? 0.3 + (p / 0.3) * 0.85 : 1 + Math.sin((p - 0.3) * 18) * Math.exp(-(p - 0.3) * 6) * 0.15;
  const hw = R * 0.66 * Math.min(1.15, s);
  const top = R * 0.12;
  const upCtl = R * 0.3;
  const lowCtl = R * 0.98;
  const upper = (x: number): number => quadY(-hw, top, 0, upCtl, hw, top, x);
  const lower = (x: number): number => quadY(-hw, top, 0, lowCtl, hw, top, x);

  ctx.beginPath();
  ctx.moveTo(-hw, top);
  ctx.quadraticCurveTo(0, upCtl, hw, top);
  ctx.quadraticCurveTo(0, lowCtl, -hw, top);
  ctx.closePath();
  ctx.fillStyle = '#2a0508';
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Tongue.
  ctx.fillStyle = '#c4475a';
  ctx.beginPath();
  ctx.ellipse(0, R * 0.58, hw * 0.45, R * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Perfect veneers.
  const n = 8;
  const tw = (hw * 1.8) / n;
  for (let i = 0; i < n; i++) {
    const cx = -hw * 0.9 + tw * (i + 0.5);
    const y0 = upper(cx) - 2;
    const h = R * (0.2 - Math.abs(i - (n - 1) / 2) * 0.012);
    ctx.fillStyle = '#fffdf4';
    ctx.beginPath();
    ctx.roundRect(cx - tw / 2 + 0.75, y0, tw - 1.5, h, [0, 0, R * 0.04, R * 0.04]);
    ctx.fill();
  }
  for (let i = 1; i < n - 1; i++) {
    const cx = -hw * 0.9 + tw * (i + 0.5);
    const h = R * 0.11;
    const y1 = lower(cx) - h + 2;
    ctx.fillStyle = '#f3efe2';
    ctx.beginPath();
    ctx.roundRect(cx - tw / 2 + 0.75, y1, tw - 1.5, h, [R * 0.03, R * 0.03, 0, 0]);
    ctx.fill();
  }
  ctx.restore();

  // Lips and dimples.
  ctx.strokeStyle = '#0d0d0d';
  ctx.lineWidth = R * 0.04;
  ctx.beginPath();
  ctx.moveTo(-hw, top);
  ctx.quadraticCurveTo(0, upCtl, hw, top);
  ctx.quadraticCurveTo(0, lowCtl, -hw, top);
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * (hw + R * 0.03), top - R * 0.02, R * 0.09, side === 1 ? -0.9 : Math.PI - 0.3, side === 1 ? 0.3 : Math.PI + 0.9);
    ctx.stroke();
  }

  // *ding*
  if (p > 0.35 && p < 1.5) {
    const q = (p - 0.35) / 1.15;
    const sx = hw * 0.35;
    const sy = upper(sx) + R * 0.06;
    star(ctx, sx, sy, R * 0.32 * Math.sin(q * Math.PI), q * 2);
    ctx.globalAlpha = Math.sin(q * Math.PI);
    ctx.fillStyle = '#fff';
    ctx.font = `italic 700 ${Math.round(R * 0.16)}px system-ui, sans-serif`;
    ctx.fillText('ding!', sx + R * 0.22, sy - R * 0.2);
    ctx.globalAlpha = 1;
  }
}

function quadY(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, x: number): number {
  // Symmetric quadratic: solve for t from x, then y.
  const t = (x - x0) / (x1 - x0);
  void cx;
  return (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
}

function star(ctx: Ctx, x: number, y: number, r: number, spin: number): void {
  if (r <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.shadowColor = '#fff';
  ctx.shadowBlur = r;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.18;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function speech(ctx: Ctx, x: number, y: number, R: number, text: string, alpha: number): void {
  const size = Math.round(Math.max(14, Math.min(22, R * 0.17)));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + size * 1.4;
  const h = size * 2.1;
  const right = x + R * 1.1 + w < ctx.canvas.clientWidth - 8 || x - R * 1.1 - w < 8;
  const bx = right ? x + R * 1.05 : x - R * 1.05 - w;
  const by = y - R * 0.95;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.roundRect(bx, by, w, h, h / 2);
  ctx.fill();
  ctx.beginPath();
  const tx = right ? bx + h * 0.4 : bx + w - h * 0.4;
  ctx.moveTo(tx - 6, by + h - 2);
  ctx.lineTo(tx + 6, by + h - 2);
  ctx.lineTo(right ? x + R * 0.8 : x - R * 0.8, y - R * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#10202c';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + size * 0.7, by + h / 2);
  ctx.restore();
}
