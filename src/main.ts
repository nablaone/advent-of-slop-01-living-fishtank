// Draws the tank and wires up the controls. The ecosystem itself is in sim.ts.
import './style.css';
import { Tank, bodyLength, DAY_LENGTH, type Fish, type Plant } from './sim.ts';
import { drawMoray } from './moray-draw.ts';
import * as sound from './sound.ts';

/** Morays between depths lo and hi, far ones first. */
function drawMorayLayer(lo: number, hi: number, light: number): void {
  const layer = tank.morays.filter((m) => m.z >= lo && m.z < hi).sort((a, b) => a.z - b.z);
  for (const m of layer) drawMoray(ctx, m, light, tank.t);
}

const canvas = must(document.querySelector<HTMLCanvasElement>('#tank'));
const ctx = must(canvas.getContext('2d'));
const statsEl = must(document.querySelector<HTMLElement>('#stats'));
const logEl = must(document.querySelector<HTMLElement>('#log'));
const tipEl = must(document.querySelector<HTMLElement>('#tip'));
const emptyEl = must(document.querySelector<HTMLElement>('#empty'));
const speedBtn = must(document.querySelector<HTMLButtonElement>('#speed'));
const pauseBtn = must(document.querySelector<HTMLButtonElement>('#pause'));

let dpr = 1;
const tank = new Tank(window.innerWidth, window.innerHeight);
const speeds = [1, 3, 10];
let speedIndex = 0;
let paused = false;
let shake = 0;
let flash = 0; // seconds of red flash left
let dread = 0; // 0..1, the room goes dark while a moray stares
let cracks: { lines: { x: number; y: number }[][]; age: number }[] = [];

/** Cracked glass where the moray hit: jagged spokes and two rings. */
function makeCrack(cx: number, cy: number, r: number): void {
  const spokes: { x: number; y: number }[][] = [];
  const n = 9 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) {
    let a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
    const len = r * (1.2 + Math.random() * 1.6);
    const pts = [{ x: cx, y: cy }];
    for (let k = 1; k <= 7; k++) {
      a += (Math.random() - 0.5) * 0.35;
      pts.push({ x: cx + Math.cos(a) * (len * k) / 7, y: cy + Math.sin(a) * (len * k) / 7 });
    }
    spokes.push(pts);
  }
  const lines = [...spokes];
  for (const ring of [2, 4]) {
    for (let i = 0; i < n; i++) {
      if (Math.random() < 0.25) continue;
      const a = spokes[i]![ring]!;
      const b = spokes[(i + 1) % n]![ring + (Math.random() < 0.5 ? 0 : 1)]!;
      const mid = { x: (a.x + b.x) / 2 + (Math.random() - 0.5) * r * 0.15, y: (a.y + b.y) / 2 + (Math.random() - 0.5) * r * 0.15 };
      lines.push([a, mid, b]);
    }
  }
  cracks.push({ lines, age: 0 });
}

function drawEffects(): void {
  for (const c of cracks) {
    const a = c.age < 6 ? 1 : Math.max(0, 1 - (c.age - 6) / 2);
    for (const [color, width, dx] of [
      [`rgba(0, 0, 0, ${0.5 * a})`, 3, 1],
      [`rgba(235, 245, 255, ${0.85 * a})`, 1.4, 0],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      for (const line of c.lines) {
        ctx.beginPath();
        line.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + dx, p.y + dx) : ctx.lineTo(p.x + dx, p.y + dx)));
        ctx.stroke();
      }
    }
  }
  if (flash > 0) {
    ctx.fillStyle = flash > 0.42 ? `rgba(255, 240, 240, ${(flash - 0.42) * 8})` : `rgba(150, 0, 0, ${flash * 1.2})`;
    ctx.fillRect(-40, -40, tank.w + 80, tank.h + 80);
  }
}
let ripples: { x: number; y: number; age: number }[] = [];
let hover: { x: number; y: number } | undefined;
let followed: Fish | undefined;
let shownEvents = 0;

// Static scenery, made once per size.
let rocks: { x: number; y: number; rx: number; ry: number; shade: number }[] = [];
let pebbles: { x: number; y: number; r: number; l: number }[] = [];

function resize(): void {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  tank.resize(w, h);
  scenery();
}

function scenery(): void {
  const rnd = mulberry(7);
  rocks = [];
  const n = Math.max(3, Math.round(tank.w / 260));
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.3 + rnd() * 0.4) / n) * tank.w;
    const rx = 22 + rnd() * 40;
    rocks.push({ x, y: tank.sandY(x) + 6, rx, ry: rx * (0.45 + rnd() * 0.3), shade: 28 + rnd() * 18 });
  }
  pebbles = [];
  for (let i = 0; i < tank.w / 4; i++) {
    const x = rnd() * tank.w;
    pebbles.push({ x, y: tank.sandY(x) + 4 + rnd() * 40, r: 0.8 + rnd() * 2.2, l: 45 + rnd() * 30 });
  }
}

// ---------- drawing ----------

function draw(): void {
  const { w, h } = tank;
  const light = tank.daylight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 40, (Math.random() - 0.5) * shake * 30);

  // Water.
  const water = ctx.createLinearGradient(0, 0, 0, h);
  water.addColorStop(0, `hsl(195, 65%, ${7 + light * 17}%)`);
  water.addColorStop(0.6, `hsl(210, 70%, ${5 + light * 9}%)`);
  water.addColorStop(1, `hsl(225, 60%, ${2 + light * 4}%)`);
  ctx.fillStyle = water;
  ctx.fillRect(-20, -20, w + 40, h + 40);

  // Air above the surface.
  ctx.fillStyle = `hsl(200, 25%, ${4 + light * 26}%)`;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(-20, -20, w + 40, tank.surfaceY + 20);
  ctx.globalAlpha = 1;

  drawRays(light);
  drawSand(light);
  drawMorayLayer(-1, 0.35, light);
  for (const p of tank.plants) drawPlant(p, light);
  for (const r of rocks) drawRock(r.x, r.y, r.rx, r.ry, r.shade, light);
  drawBubbler(light);
  for (const fl of tank.flakes) {
    ctx.fillStyle = fl.landed >= 0 ? `rgba(120, 80, 40, ${1 - fl.landed / 25})` : '#d9893c';
    ctx.fillRect(fl.x - 1.5, fl.y - 1.5, 3, 3);
  }
  for (const f of tank.fish) if (f.dead) drawFish(f, light);
  for (const f of tank.fish) if (!f.dead) drawFish(f, light);
  drawMorayLayer(0.35, 0.75, light);
  for (const b of tank.blood) {
    ctx.fillStyle = `rgba(110, 0, 8, ${0.45 * (1 - b.age / 6)})`;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }
  drawBubbles();
  drawSurface(light);
  drawRipples();

  // Night tint and glass edge.
  if (light < 1) {
    ctx.fillStyle = `rgba(2, 5, 20, ${(1 - light) * 0.3})`;
    ctx.fillRect(-20, -20, w + 40, h + 40);
  }
  // Dark edges, like looking into a deep tank.
  const vignette = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.25, w / 2, h * 0.45, Math.max(w, h) * 0.75);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.7)');
  ctx.fillStyle = vignette;
  ctx.fillRect(-20, -20, w + 40, h + 40);
  // While one stares, everything else sinks into the dark.
  if (dread > 0.01) {
    ctx.fillStyle = `rgba(0, 0, 0, ${dread * 0.7})`;
    ctx.fillRect(-40, -40, w + 80, h + 80);
  }
  // Close to the camera: in front of everything.
  drawMorayLayer(0.75, 2, light);
  const glass = ctx.createLinearGradient(0, 0, w, 0);
  glass.addColorStop(0, 'rgba(255,255,255,0.08)');
  glass.addColorStop(0.03, 'rgba(255,255,255,0)');
  glass.addColorStop(0.97, 'rgba(255,255,255,0)');
  glass.addColorStop(1, 'rgba(255,255,255,0.06)');
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, w, h);

  if (followed) {
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(followed.x, followed.y, bodyLength(followed) * 0.8 + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawRays(light: number): void {
  if (light <= 0.05) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const x = ((i + 0.5) / 7) * tank.w + Math.sin(tank.t * 0.2 + i * 2.1) * 60;
    const spread = 40 + Math.sin(tank.t * 0.3 + i) * 20;
    const g = ctx.createLinearGradient(0, tank.surfaceY, 0, tank.h * 0.9);
    g.addColorStop(0, `rgba(200, 240, 255, ${0.045 * light})`);
    g.addColorStop(1, 'rgba(200, 240, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 15, tank.surfaceY);
    ctx.lineTo(x + 15, tank.surfaceY);
    ctx.lineTo(x + spread + 80, tank.h * 0.9);
    ctx.lineTo(x - spread + 40, tank.h * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSand(light: number): void {
  ctx.fillStyle = `hsl(35, 25%, ${10 + light * 18}%)`;
  ctx.beginPath();
  ctx.moveTo(-20, tank.h + 20);
  for (let x = -20; x <= tank.w + 20; x += 8) ctx.lineTo(x, tank.sandY(x));
  ctx.lineTo(tank.w + 20, tank.h + 20);
  ctx.closePath();
  ctx.fill();
  for (const p of pebbles) {
    ctx.fillStyle = `hsl(30, 15%, ${(p.l * (0.2 + light * 0.3)).toFixed(0)}%)`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Caustics dancing on the sand.
  if (light > 0.1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255, 250, 220, ${0.12 * light})`;
    ctx.lineWidth = 1.5;
    for (let x = 0; x < tank.w; x += 26) {
      const y = tank.sandY(x) + 8 + Math.sin(x * 0.07 + tank.t * 1.3) * 4;
      const len = 8 + Math.sin(x * 0.13 - tank.t * 0.9) * 6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len / 2, y - 3, x + len, y + Math.sin(tank.t + x) * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPlant(p: Plant, light: number): void {
  const pts = tank.plantSegments(p);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const k = i / pts.length;
    ctx.strokeStyle = `hsl(${p.hue}, 55%, ${(8 + k * 14) * (0.5 + light * 0.5)}%)`;
    ctx.lineWidth = p.width * (1 - k * 0.6);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    // Leaves, as many as the fish have left.
    const leafSlots = Math.floor((pts.length - 1) / 2);
    const shown = Math.round((p.leaves / p.maxLeaves) * leafSlots);
    if (i % 2 === 0 && i < pts.length - 1 && i / 2 <= shown) {
      const side = i % 4 === 0 ? 1 : -1;
      const ang = Math.atan2(b.y - a.y, b.x - a.x) + side * 0.9;
      const len = 10 + p.width;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.ellipse(b.x + Math.cos(ang) * len * 0.5, b.y + Math.sin(ang) * len * 0.5, len * 0.5, 2.5, ang, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRock(x: number, y: number, rx: number, ry: number, shade: number, light: number): void {
  const k = 0.3 + light * 0.3;
  const g = ctx.createRadialGradient(x - rx * 0.3, y - ry * 0.6, 2, x, y, rx);
  g.addColorStop(0, `hsl(30, 8%, ${shade * 1.5 * k}%)`);
  g.addColorStop(1, `hsl(30, 10%, ${shade * 0.6 * k}%)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
}

function drawBubbler(light: number): void {
  const x = tank.bubblerX;
  const y = tank.sandY(x);
  ctx.fillStyle = `hsl(200, 10%, ${12 + light * 25}%)`;
  ctx.beginPath();
  ctx.ellipse(x, y - 3, 14, 7, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBubbles(): void {
  ctx.lineWidth = 1;
  for (const b of tank.bubbles) {
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.55)';
    ctx.fillStyle = 'rgba(220, 245, 255, 0.12)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(b.x - b.r * 0.4, b.y - b.r * 0.5, 1, 1);
  }
}

function drawSurface(light: number): void {
  ctx.strokeStyle = `rgba(220, 245, 255, ${0.25 + light * 0.35})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = -10; x <= tank.w + 10; x += 10) {
    const y = tank.surfaceY + Math.sin(x * 0.03 + tank.t * 1.6) * 1.6 + Math.sin(x * 0.011 - tank.t) * 1.2;
    if (x === -10) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawRipples(): void {
  for (const r of ripples) {
    const k = r.age / 0.8;
    ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - k)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 10 + k * 90, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawFish(f: Fish, light: number): void {
  const s = bodyLength(f);
  const k = 0.6 + light * 0.4;
  const fade = f.dead ? Math.max(0, 1 - f.deadFor / 30) : 1;
  const sat = f.dead ? 10 : 80;
  const hue = f.genes.hue;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(f.x, f.y);
  // Fish swim near level: limit how far the body tilts up or down.
  const left = f.vx < 0;
  const pitch = f.dead ? 0 : Math.max(-0.6, Math.min(0.6, Math.atan2(f.vy, Math.abs(f.vx) + 1)));
  if (left) ctx.scale(-1, 1);
  ctx.rotate(pitch);
  if (f.dead) ctx.scale(1, -1);
  if (f.dead) ctx.rotate(Math.sin(f.deadFor) * 0.1);

  const wag = f.dead ? 0 : Math.sin(f.tail) * 0.35;
  const body = `hsl(${hue}, ${sat}%, ${55 * k}%)`;
  const fin = `hsl(${hue}, ${sat}%, ${40 * k}%)`;

  // Tail.
  ctx.save();
  ctx.translate(-s * 0.38, 0);
  ctx.rotate(wag);
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-s * 0.2, -s * 0.05, -s * 0.36, -s * 0.24);
  ctx.quadraticCurveTo(-s * 0.28, 0, -s * 0.36, s * 0.24);
  ctx.quadraticCurveTo(-s * 0.2, s * 0.05, 0, 0);
  ctx.fill();
  ctx.restore();

  // Dorsal and belly fins.
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(s * 0.12, -s * 0.2);
  ctx.quadraticCurveTo(-s * 0.05, -s * 0.42, -s * 0.22, -s * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s * 0.05, s * 0.18);
  ctx.quadraticCurveTo(-s * 0.05, s * 0.3 + wag * s * 0.1, -s * 0.15, s * 0.15);
  ctx.closePath();
  ctx.fill();

  // Body.
  const g = ctx.createLinearGradient(0, -s * 0.25, 0, s * 0.25);
  g.addColorStop(0, `hsl(${hue}, ${sat}%, ${45 * k}%)`);
  g.addColorStop(0.5, body);
  g.addColorStop(1, `hsl(${hue}, ${sat * 0.6}%, ${80 * k}%)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.45, s * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pattern.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = `hsla(${(hue + 180) % 360}, 30%, ${92 * k}%, 0.55)`;
  if (f.genes.pattern === 1) {
    for (const sx of [-0.12, 0.08]) ctx.fillRect(s * sx, -s * 0.3, s * 0.07, s * 0.6);
  } else if (f.genes.pattern === 2) {
    for (const [sx, sy] of [
      [-0.2, -0.05],
      [-0.05, 0.06],
      [0.1, -0.08],
      [-0.28, 0.07],
    ] as const) {
      ctx.beginPath();
      ctx.arc(s * sx, s * sy, s * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Eye.
  if (f.dead) {
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1;
    const ex = s * 0.27;
    const ey = -s * 0.05;
    const r = s * 0.05;
    ctx.beginPath();
    ctx.moveTo(ex - r, ey - r);
    ctx.lineTo(ex + r, ey + r);
    ctx.moveTo(ex + r, ey - r);
    ctx.lineTo(ex - r, ey + r);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(s * 0.27, -s * 0.05, Math.max(1.5, s * 0.07), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(s * 0.29, -s * 0.05, Math.max(0.8, s * 0.04), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- UI ----------

function updateHud(): void {
  const living = tank.living;
  const gen = living.reduce((m, f) => Math.max(m, f.gen), 0);
  const phase = tank.dayPhase;
  const hours = Math.floor(phase * 24);
  const mins = Math.floor((phase * 24 * 60) % 60);
  const clock = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  const icon = tank.daylight > 0.5 ? '☀︎' : '☾';
  statsEl.innerHTML =
    `<span><b>${living.length}</b> fish</span>` +
    `<span><b>${tank.births}</b> born</span>` +
    `<span><b>${tank.deaths}</b> died</span>` +
    `<span><b>${tank.eaten}</b> eaten by morays</span>` +
    `<span>gen <b>${gen}</b></span>` +
    `<span>day <b>${tank.day}</b> ${icon} ${clock}</span>`;

  if (tank.events.length !== shownEvents || tank.events.length === 40) {
    shownEvents = tank.events.length;
    const recent = tank.events.slice(-5).reverse();
    logEl.innerHTML = recent
      .map((e, i) => `<li class="${e.kind}" style="opacity:${1 - i * 0.18}">${escapeHtml(e.text)}</li>`)
      .join('');
  }

  emptyEl.hidden = living.length > 0;

  const f = followed && tank.fish.includes(followed) ? followed : hover ? tank.fishAt(hover.x, hover.y) : undefined;
  if (followed && !tank.fish.includes(followed)) followed = undefined;
  if (f) {
    const days = (f.age / DAY_LENGTH).toFixed(1);
    const status = f.dead ? f.cause : f.energy < 0.3 ? 'hungry' : f.age < 40 ? 'growing up' : f.energy > 0.8 ? 'well fed' : 'content';
    tipEl.hidden = false;
    tipEl.innerHTML =
      `<strong style="color:hsl(${f.genes.hue},80%,70%)">${escapeHtml(f.name)}</strong> ${f.female ? '♀' : '♂'}` +
      `<div>gen ${f.gen} · ${days} days · ${status}</div>` +
      `<div class="bar"><i style="width:${Math.max(0, f.energy * 100).toFixed(0)}%"></i></div>`;
    const tx = Math.min(f.x + 16, tank.w - 180);
    const ty = Math.max(f.y - 70, 8);
    tipEl.style.transform = `translate(${tx}px, ${ty}px)`;
  } else {
    tipEl.hidden = true;
  }
}

function pointer(e: PointerEvent): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

canvas.addEventListener('pointermove', (e) => {
  hover = pointer(e);
});
canvas.addEventListener('pointerleave', () => {
  hover = undefined;
});
canvas.addEventListener('click', (e) => {
  const p = pointer(e as PointerEvent);
  const f = tank.fishAt(p.x, p.y);
  if (f && !f.dead) {
    followed = followed === f ? undefined : f;
    return;
  }
  followed = undefined;
  tank.dropFood(p.x, tank.surfaceY + 2);
});

must(document.querySelector<HTMLButtonElement>('#tap')).addEventListener('click', () => {
  const x = tank.w * (0.3 + Math.random() * 0.4);
  const y = tank.h * (0.35 + Math.random() * 0.3);
  tank.tapGlass(x, y);
  ripples.push({ x, y, age: 0 });
  shake = 0.35;
});
must(document.querySelector<HTMLButtonElement>('#closeup')).addEventListener('click', () => {
  tank.closeUp();
});
const soundBtn = must(document.querySelector<HTMLButtonElement>('#sound'));
soundBtn.addEventListener('click', () => {
  soundBtn.textContent = sound.toggle() ? 'Sound on' : 'Sound off';
});
// Browsers allow sound only after a click or tap.
window.addEventListener('pointerdown', () => sound.unlock());
window.addEventListener('keydown', () => sound.unlock());
must(document.querySelector<HTMLButtonElement>('#add')).addEventListener('click', () => {
  tank.addFish();
});
must(document.querySelector<HTMLButtonElement>('#restock')).addEventListener('click', () => {
  tank.stock();
});
speedBtn.addEventListener('click', () => {
  speedIndex = (speedIndex + 1) % speeds.length;
  speedBtn.textContent = `${speeds[speedIndex]}×`;
});
pauseBtn.addEventListener('click', () => {
  paused = !paused;
  pauseBtn.textContent = paused ? 'Play' : 'Pause';
});
window.addEventListener('resize', resize);

// ---------- loop ----------

let last = performance.now();
let hudTimer = 0;
function frame(now: number): void {
  const real = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused) {
    const total = real * (speeds[speedIndex] ?? 1);
    const steps = Math.ceil(total / (1 / 60));
    for (let i = 0; i < steps; i++) tank.step(total / steps);
  }
  shake = Math.max(0, shake - real);
  flash = Math.max(0, flash - real);
  for (const c of cracks) c.age += real;
  cracks = cracks.filter((c) => c.age < 8);
  for (const sc of tank.scares) {
    if (sc.kind === 'stare') sound.startDrone();
    else {
      sound.slam();
      shake = 0.9;
      flash = 0.55;
      makeCrack(sc.x, sc.y + sc.r * 0.2, Math.min(tank.w, tank.h) * 0.35);
    }
  }
  tank.scares.length = 0;
  const staring = tank.morays.some((m) => m.phase === 'stare' || m.phase === 'approach' || m.phase === 'lunge');
  dread += ((staring ? 1 : 0) - dread) * Math.min(1, real * (staring ? 0.8 : 3));
  ripples = ripples.filter((r) => (r.age += real) < 0.8);
  draw();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawEffects();
  hudTimer -= real;
  if (hudTimer <= 0) {
    updateHud();
    hudTimer = 0.1;
  }
  requestAnimationFrame(frame);
}

resize();
// A link ending in #closeup starts with a moray at the camera.
if (location.hash === '#closeup') tank.closeUp();
requestAnimationFrame(frame);
// For poking at the tank from the console during development.
if (import.meta.env.DEV) Object.assign(window, { tank });

// ---------- helpers ----------

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('Missing element');
  return v;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
}

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
