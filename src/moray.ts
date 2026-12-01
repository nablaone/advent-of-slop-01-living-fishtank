// Moray eels: the tank's predators. They swim in depth (z), hunt fish at fish depth,
// and now and then one rises out of the dark to the camera, stares, and lunges at the glass.
// No DOM here either.
import { bodyLength, type Fish } from './sim.ts';

export const MORAY_SEGMENTS = 24;
export const FISH_DEPTH = 0.5;

export type MorayPhase = 'approach' | 'stare' | 'lunge' | 'leave';

export interface Moray {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number; // 0 far back of the tank, 1 touching the camera
  heading: number;
  seg: { x: number; y: number }[];
  state: 'cruise' | 'hunt' | 'visit';
  phase: MorayPhase | undefined;
  phaseT: number;
  goalX: number;
  goalY: number;
  goalZ: number;
  goalT: number;
  hunger: number; // seconds until hungry again
  target: Fish | undefined;
  huntT: number;
  gape: number; // 0 shut .. 1 wide open
  kills: number;
  lastMeal: string;
  stareFor: number;
  hue: number;
}

/** What the tank needs to give the morays. Tank implements it. */
export interface MorayWorld {
  w: number;
  h: number;
  t: number;
  surfaceY: number;
  daylight: number;
  sandY(x: number): number;
  living: Fish[];
  rand(): number;
  eatFish(f: Fish, m: Moray): void;
  /** The moray starts staring at the viewer, or hits the glass. */
  onScare(kind: 'stare' | 'lunge', m: Moray): void;
}

const NAMES = ['Big Tony', 'Razor Lou', 'Mama Gape', 'Señor Bite', 'The Landlord', 'Kevin', 'Duchess', 'Gnasher'];

export function morayScale(z: number): number {
  return 0.5 / (1.05 - Math.min(z, 1.02));
}

export function makeMorays(world: MorayWorld, n: number): Moray[] {
  const out: Moray[] = [];
  for (let i = 0; i < n; i++) {
    const r = world.rand;
    const x = r() * world.w;
    const y = world.surfaceY + 60 + r() * (world.h * 0.6);
    const heading = r() * Math.PI * 2;
    const m: Moray = {
      id: i + 1,
      name: NAMES[i % NAMES.length]!,
      x,
      y,
      z: 0.05 + r() * 0.6,
      heading,
      seg: [],
      state: 'cruise',
      phase: undefined,
      phaseT: 0,
      goalX: x,
      goalY: y,
      goalZ: 0.3,
      goalT: 0,
      hunger: 60 + r() * 120,
      target: undefined,
      huntT: 0,
      gape: 0.1,
      kills: 0,
      lastMeal: '',
      stareFor: 2,
      hue: r() < 0.6 ? 70 + r() * 25 : 28 + r() * 12,
    };
    const sp = 7.5 * morayScale(m.z);
    for (let k = 0; k < MORAY_SEGMENTS; k++) {
      m.seg.push({ x: x - Math.cos(heading) * sp * k, y: y - Math.sin(heading) * sp * k });
    }
    out.push(m);
  }
  return out;
}

/** Pick a moray and send it to the camera. False if one is already there. */
export function startCloseUp(world: MorayWorld, morays: Moray[]): boolean {
  if (morays.some((m) => m.state === 'visit')) return false;
  const pick = [...morays].sort((a, b) => b.z - a.z)[0];
  if (!pick) return false;
  // Stares from close up: the face is 26 * scale px in radius.
  const stareScale = (Math.min(world.w, world.h) * 0.2) / 26;
  pick.state = 'visit';
  pick.phase = 'approach';
  pick.phaseT = 0;
  pick.target = undefined;
  pick.goalX = world.w * (0.38 + world.rand() * 0.24);
  pick.goalY = world.h * (0.45 + world.rand() * 0.12);
  pick.goalZ = Math.min(0.95, 1.05 - 0.5 / stareScale);
  pick.stareFor = 1.5 + world.rand() * 1.5;
  return true;
}

/** Something hit the glass at (x, y): the two nearest morays come to hunt there. */
export function provoke(world: MorayWorld, morays: Moray[], x: number, y: number): void {
  const free = morays.filter((m) => m.state !== 'visit').sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  for (const m of free.slice(0, 2)) {
    let prey: Fish | undefined;
    let best = Infinity;
    if (world.living.length > 3) {
      for (const f of world.living) {
        const d = Math.hypot(f.x - x, f.y - y);
        if (d < best) {
          best = d;
          prey = f;
        }
      }
    }
    if (prey) {
      m.state = 'hunt';
      m.target = prey;
      m.huntT = 0;
    } else {
      m.state = 'cruise';
      m.goalX = x;
      m.goalY = y;
      m.goalZ = FISH_DEPTH;
      m.goalT = 6;
    }
  }
}

export function stepMorays(world: MorayWorld, morays: Moray[], dt: number): void {
  const night = 1 - world.daylight;
  for (const m of morays) {
    const sc = morayScale(m.z);
    m.hunger -= dt * (1 + night * 0.8);
    let speed = 30 + night * 15;
    let turn = 1.4;
    let zRate = 0.08;
    let gapeGoal = 0.12 + 0.14 * (0.5 + 0.5 * Math.sin(world.t * 1.7 + m.id * 2));

    if (m.state === 'visit') {
      m.phaseT += dt;
      if (m.phase === 'approach') {
        // Slow, out of the dark.
        speed = 40;
        turn = 2.4;
        zRate = 0.16;
        gapeGoal = 0.35;
        const d = Math.hypot(m.goalX - m.x, m.goalY - m.y);
        speed *= Math.min(1, 0.3 + d / (60 * sc));
        if ((m.z > m.goalZ - 0.02 && d < 30 * sc) || m.phaseT > 10) {
          m.phase = 'stare';
          m.phaseT = 0;
          world.onScare('stare', m);
        }
      } else if (m.phase === 'stare') {
        // Still. Breathing. Watching you.
        speed = 0;
        gapeGoal = 0.3 + 0.15 * Math.sin(m.phaseT * 2.2);
        if (m.phaseT > m.stareFor) {
          m.phase = 'lunge';
          m.phaseT = 0;
          world.onScare('lunge', m);
        }
      } else if (m.phase === 'lunge') {
        speed = 0;
        gapeGoal = 1;
        m.gape = Math.max(m.gape, Math.min(1, m.phaseT * 8));
        // Hit the glass: as big as the screen allows.
        const hitZ = 1.05 - 0.5 / ((Math.min(world.w, world.h) * 0.62) / 26);
        m.z += (Math.min(1.02, hitZ) - m.z) * Math.min(1, dt * 16);
        zRate = 0;
        if (m.phaseT > 1.1) {
          m.phase = 'leave';
          m.phaseT = 0;
          m.goalX = world.rand() < 0.5 ? world.w * 0.05 : world.w * 0.95;
          m.goalY = world.surfaceY + 60 + world.rand() * world.h * 0.5;
          m.goalZ = 0.15 + world.rand() * 0.35;
          m.heading += Math.PI;
        }
      } else {
        speed = 50;
        turn = 2;
        zRate = 0.25;
        if (m.z < 0.7) {
          m.state = 'cruise';
          m.phase = undefined;
          m.goalT = 0;
        }
      }
    } else if (m.state === 'hunt') {
      const f = m.target;
      m.huntT += dt;
      if (!f || f.dead || m.huntT > 14) {
        m.state = 'cruise';
        m.target = undefined;
        m.hunger = 15;
        m.goalT = 0;
      } else {
        m.goalX = f.x;
        m.goalY = f.y;
        m.goalZ = FISH_DEPTH;
        zRate = 0.18;
        const d = Math.hypot(f.x - m.x, f.y - m.y);
        speed = d < 90 ? 150 : 95;
        turn = 3.2;
        gapeGoal = d < 120 ? 0.8 : 0.35;
        if (Math.abs(m.z - FISH_DEPTH) < 0.15 && d < 8 * sc + bodyLength(f) * 0.4) {
          world.eatFish(f, m);
          m.kills++;
          m.lastMeal = f.name;
          m.hunger = 170 + world.rand() * 110;
          m.state = 'cruise';
          m.target = undefined;
          m.goalT = 0;
        }
      }
    } else {
      m.goalT -= dt;
      if (m.goalT <= 0 || Math.hypot(m.goalX - m.x, m.goalY - m.y) < 30) {
        m.goalX = 40 + world.rand() * (world.w - 80);
        m.goalY = world.surfaceY + 40 + world.rand() * (world.h * 0.7);
        m.goalZ = 0.05 + world.rand() * 0.7;
        m.goalT = 6 + world.rand() * 8;
      }
      // Hunt, but leave a few fish so the tank survives.
      const living = world.living;
      if (m.hunger <= 0 && living.length > 10) {
        let best: Fish | undefined;
        let bestD = 450;
        for (const f of living) {
          const d = Math.hypot(f.x - m.x, f.y - m.y);
          if (d < bestD) {
            best = f;
            bestD = d;
          }
        }
        if (best) {
          m.state = 'hunt';
          m.target = best;
          m.huntT = 0;
        }
      }
    }

    // Steer the head; the body follows.
    const want = Math.atan2(m.goalY - m.y, m.goalX - m.x);
    let diff = want - m.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    m.heading += Math.max(-turn * dt, Math.min(turn * dt, diff));
    if (speed > 0) m.heading += Math.sin(world.t * 2.3 + m.id) * 0.9 * dt;
    const v = Math.min(260, speed * sc);
    m.x += Math.cos(m.heading) * v * dt;
    m.y += Math.sin(m.heading) * v * dt;
    m.x = Math.max(10, Math.min(world.w - 10, m.x));
    m.y = Math.max(world.surfaceY + 12, Math.min(world.sandY(m.x) - 6, m.y));
    m.z += Math.max(-zRate * dt, Math.min(zRate * dt, m.goalZ - m.z));
    m.gape += (gapeGoal - m.gape) * Math.min(1, dt * 5);

    const spacing = 7.5 * morayScale(m.z);
    const head = m.seg[0]!;
    head.x = m.x;
    head.y = m.y;
    for (let i = 1; i < m.seg.length; i++) {
      const a = m.seg[i - 1]!;
      const b = m.seg[i]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      b.x = a.x + (dx / d) * spacing;
      b.y = a.y + (dy / d) * spacing;
    }
  }
}

/** Is this moray at the fish's depth and close enough to scare f? 0 = no, 1 = right on it. */
export function threat(m: Moray, f: Fish): number {
  // A hunting moray scares everyone near it; a cruising one only those right in its face.
  const hunting = m.state === 'hunt';
  if (Math.abs(m.z - FISH_DEPTH) > (hunting ? 0.25 : 0.12)) return 0;
  const range = hunting ? 140 : 70;
  const d = Math.hypot(f.x - m.x, f.y - m.y);
  return d < range ? 1 - d / range : 0;
}
