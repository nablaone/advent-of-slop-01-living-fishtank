// The tank's ecosystem. No DOM here: main.ts draws it, and this file runs headless too.
// Fish school by colour, eat flakes and plants, breed, age, die and sink.
// The dead feed the plants, the plants feed the fish. Moray eels (moray.ts) eat the fish.
import { makeMorays, morayScale, provoke, startCloseUp, stepMorays, threat, type Moray, type MorayWorld } from './moray.ts';

export interface Genes {
  hue: number; // 0..360, also decides who schools with whom
  size: number; // adult body length in px
  speed: number; // max speed in px/s
  pattern: number; // 0 plain, 1 stripes, 2 spots
}

export interface Fish {
  id: number;
  name: string;
  gen: number;
  female: boolean;
  genes: Genes;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  lifespan: number;
  energy: number; // 0 starving .. 1 full
  breedCooldown: number;
  nibbleCooldown: number;
  fleeUntil: number;
  fleeX: number;
  fleeY: number;
  tail: number; // tail wag phase
  dead: boolean;
  deadFor: number;
  cause: string;
}

export interface Flake {
  x: number;
  y: number;
  vx: number;
  landed: number; // seconds on the sand, -1 while sinking
}

export interface Plant {
  x: number;
  length: number;
  maxLength: number;
  leaves: number; // what fish can graze; grows back
  maxLeaves: number;
  hue: number;
  phase: number;
  width: number;
}

export interface Bubble {
  x: number;
  y: number;
  r: number;
  phase: number;
}

export interface TankEvent {
  t: number;
  text: string;
  kind: 'birth' | 'death' | 'info';
}

export const DAY_LENGTH = 180; // seconds of sim time for a full day and night
const ADULT_AGE = 40;
const MAX_FISH = 48;

export class Tank implements MorayWorld {
  w = 0;
  h = 0;
  t = DAY_LENGTH * 0.3; // start in the morning
  fish: Fish[] = [];
  flakes: Flake[] = [];
  plants: Plant[] = [];
  bubbles: Bubble[] = [];
  nutrients = 0;
  births = 0;
  deaths = 0;
  events: TankEvent[] = [];
  bubblerX = 0;
  morays: Moray[] = [];
  /** Scare events for main.ts to turn into shake, cracks and sound. Drained by the reader. */
  scares: { kind: 'stare' | 'lunge'; x: number; y: number; r: number }[] = [];
  blood: { x: number; y: number; vx: number; vy: number; r: number; age: number }[] = [];
  eaten = 0;
  nextCloseUp = 25;
  private rescueT = 40;
  private nextId = 1;
  rand: () => number;

  constructor(w: number, h: number, rand: () => number = Math.random) {
    this.rand = rand;
    this.resize(w, h);
    this.stock();
    this.morays = makeMorays(this, 5);
  }

  /** Send a moray to the camera now. False if one is already there. */
  closeUp(): boolean {
    const ok = startCloseUp(this, this.morays);
    if (ok) this.nextCloseUp = 30 + this.rand() * 25;
    return ok;
  }

  private pokes: number[] = [];

  /** A click on the glass: fish scatter, morays come to hunt. Keep doing it and one comes for you. */
  poke(x: number, y: number): void {
    this.tapGlass(x, y);
    provoke(this, this.morays, x, y);
    this.pokes = this.pokes.filter((t) => this.t - t < 10);
    this.pokes.push(this.t);
    if (this.pokes.length >= 3 && this.closeUp()) this.pokes = [];
  }

  eatFish(f: Fish, m: Moray): void {
    this.kill(f, `was eaten by ${m.name}`);
    f.deadFor = 30; // nothing left to sink
    this.eaten++;
    for (let i = 0; i < 16; i++) {
      const a = this.rand() * Math.PI * 2;
      const v = 10 + this.rand() * 40;
      this.blood.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 3 + this.rand() * 6, age: 0 });
    }
  }

  onScare(kind: 'stare' | 'lunge', m: Moray): void {
    this.scares.push({ kind, x: m.x, y: m.y, r: 26 * morayScale(m.z) });
  }

  get surfaceY(): number {
    return 34;
  }

  sandY(x: number): number {
    return this.h - 46 + Math.sin(x * 0.011) * 7 + Math.sin(x * 0.037 + 1.3) * 3;
  }

  /** 0 = midnight, 0.5 = noon. */
  get dayPhase(): number {
    return (this.t % DAY_LENGTH) / DAY_LENGTH;
  }

  /** 0 at night, 1 in full day, smooth between. */
  get daylight(): number {
    return Math.min(1, Math.max(0, 0.5 - Math.cos(this.dayPhase * Math.PI * 2) * 0.9));
  }

  get day(): number {
    return Math.floor(this.t / DAY_LENGTH) + 1;
  }

  get living(): Fish[] {
    return this.fish.filter((f) => !f.dead);
  }

  resize(w: number, h: number): void {
    const sx = this.w > 0 ? w / this.w : 1;
    this.w = w;
    this.h = h;
    for (const p of this.plants) p.x *= sx;
    for (const f of this.fish) {
      f.x = clamp(f.x * sx, 10, w - 10);
      f.y = clamp(f.y, this.surfaceY + 10, this.sandY(f.x) - 10);
    }
    this.bubblerX = w * 0.86;
  }

  stock(): void {
    const r = this.rand;
    this.fish = [];
    this.flakes = [];
    this.plants = [];
    this.bubbles = [];
    this.nutrients = 0;
    const nPlants = Math.max(5, Math.round(this.w / 140));
    for (let i = 0; i < nPlants; i++) {
      const maxLength = this.h * (0.3 + r() * 0.35);
      this.plants.push({
        x: ((i + 0.5 + (r() - 0.5) * 0.7) / nPlants) * this.w,
        length: maxLength * (0.7 + r() * 0.3),
        maxLength,
        leaves: maxLength / 14,
        maxLeaves: maxLength / 14,
        hue: 95 + r() * 50,
        phase: r() * Math.PI * 2,
        width: 5 + r() * 5,
      });
    }
    const species: Genes[] = [
      { hue: 22, size: 36, speed: 70, pattern: 1 },
      { hue: 200, size: 28, speed: 85, pattern: 0 },
      { hue: 52, size: 24, speed: 95, pattern: 2 },
      { hue: 330, size: 42, speed: 60, pattern: 1 },
    ];
    for (let i = 0; i < 12; i++) {
      const g = species[i % species.length]!;
      const f = this.spawn(this.mutate(g, 0.3), r() * this.w, this.surfaceY + 30 + r() * (this.h * 0.5), 1);
      f.age = ADULT_AGE + r() * 60;
      f.energy = 0.6 + r() * 0.3;
      f.breedCooldown = 10 + r() * 30;
    }
    this.log('A new tank. 12 fish settle in.', 'info');
  }

  log(text: string, kind: TankEvent['kind']): void {
    this.events.push({ t: this.t, text, kind });
    if (this.events.length > 40) this.events.shift();
  }

  dropFood(x: number, y: number, n = 6): void {
    for (let i = 0; i < n; i++) {
      this.flakes.push({
        x: x + (this.rand() - 0.5) * 30,
        y: Math.max(this.surfaceY, y) + (this.rand() - 0.5) * 10,
        vx: (this.rand() - 0.5) * 8,
        landed: -1,
      });
    }
  }

  tapGlass(x: number, y: number): void {
    for (const f of this.fish) {
      if (f.dead) continue;
      const d = Math.hypot(f.x - x, f.y - y);
      if (d > Math.max(this.w, this.h) * 0.7) continue;
      f.fleeUntil = this.t + 1.2 + this.rand() * 1.2;
      f.fleeX = x;
      f.fleeY = y;
    }
  }

  addFish(): Fish {
    const r = this.rand;
    const g: Genes = { hue: r() * 360, size: 22 + r() * 22, speed: 60 + r() * 40, pattern: Math.floor(r() * 3) };
    const f = this.spawn(g, r() < 0.5 ? 20 : this.w - 20, this.surfaceY + 40 + r() * 100, 1);
    f.age = ADULT_AGE;
    f.energy = 0.8;
    this.log(`${f.name} was added to the tank.`, 'info');
    return f;
  }

  fishAt(x: number, y: number): Fish | undefined {
    let best: Fish | undefined;
    let bestD = Infinity;
    for (const f of this.fish) {
      const d = Math.hypot(f.x - x, f.y - y);
      if (d < Math.max(14, bodyLength(f) * 0.7) && d < bestD) {
        best = f;
        bestD = d;
      }
    }
    return best;
  }

  step(dt: number): void {
    this.t += dt;
    this.stepFish(dt);
    this.stepFlakes(dt);
    this.stepPlants(dt);
    this.stepBubbles(dt);
    stepMorays(this, this.morays, dt);
    for (const b of this.blood) {
      b.age += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 1 - dt * 1.5;
      b.vy = b.vy * (1 - dt * 1.5) + dt * 3;
      b.r += dt * 9;
    }
    this.blood = this.blood.filter((b) => b.age < 6);
    // A nearly empty tank gets a new pair from the shop now and then.
    if (this.living.length < 4) {
      this.rescueT -= dt;
      if (this.rescueT <= 0) {
        this.rescueT = 40;
        const a = this.addFish();
        const b = this.addFish();
        b.female = !a.female;
        b.genes = { ...a.genes, hue: (a.genes.hue + 15) % 360 };
      }
    } else {
      this.rescueT = 40;
    }
    this.nextCloseUp -= dt;
    if (this.nextCloseUp <= 0) {
      if (!this.closeUp()) this.nextCloseUp = 5;
    }
  }

  private spawn(genes: Genes, x: number, y: number, gen: number): Fish {
    const r = this.rand;
    const a = r() * Math.PI * 2;
    const f: Fish = {
      id: this.nextId++,
      name: this.uniqueName(),
      gen,
      female: r() < 0.5,
      genes,
      x,
      y,
      vx: Math.cos(a) * 20,
      vy: Math.sin(a) * 10,
      age: 0,
      lifespan: 220 + r() * 160,
      energy: 0.6,
      breedCooldown: ADULT_AGE + 20,
      nibbleCooldown: 0,
      fleeUntil: 0,
      fleeX: 0,
      fleeY: 0,
      tail: r() * 10,
      dead: false,
      deadFor: 0,
      cause: '',
    };
    this.fish.push(f);
    return f;
  }

  private uniqueName(): string {
    const taken = new Set(this.fish.map((f) => f.name));
    const base = fishName(this.rand);
    if (!taken.has(base)) return base;
    for (const suffix of ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']) {
      if (!taken.has(`${base} ${suffix}`)) return `${base} ${suffix}`;
    }
    return `${base} ${this.nextId}`;
  }

  private mutate(g: Genes, amount: number): Genes {
    const r = this.rand;
    return {
      hue: (g.hue + (r() - 0.5) * 30 * amount + 360) % 360,
      size: clamp(g.size * (1 + (r() - 0.5) * 0.3 * amount), 16, 56),
      speed: clamp(g.speed * (1 + (r() - 0.5) * 0.3 * amount), 45, 120),
      pattern: r() < 0.05 * amount ? Math.floor(r() * 3) : g.pattern,
    };
  }

  private stepFish(dt: number): void {
    const living = this.living;
    const night = 1 - this.daylight;
    const crowd = living.length / MAX_FISH;

    for (const f of living) {
      f.age += dt;
      f.tail += dt * (4 + Math.hypot(f.vx, f.vy) * 0.12);
      f.breedCooldown = Math.max(0, f.breedCooldown - dt);
      f.nibbleCooldown = Math.max(0, f.nibbleCooldown - dt);
      const speed = Math.hypot(f.vx, f.vy);
      f.energy -= dt * (1 / 280 + (speed / f.genes.speed) * (1 / 700));

      const fleeing = f.fleeUntil > this.t;
      let fear = 0;
      let ax = 0;
      let ay = 0;
      for (const m of this.morays) {
        const k = threat(m, f);
        if (k <= 0) continue;
        fear = Math.max(fear, k);
        const dx = f.x - m.x;
        const dy = f.y - m.y;
        const d = Math.hypot(dx, dy) || 1;
        ax += (dx / d) * 500 * k;
        ay += (dy / d) * 500 * k;
      }
      const maxSpeed = f.genes.speed * (fleeing ? 2.4 : 1 + fear * 0.9) * (1 - night * 0.5) * (f.age < ADULT_AGE ? 0.8 : 1);

      // Schooling: stronger with fish of a similar colour.
      let sepX = 0;
      let sepY = 0;
      let aliX = 0;
      let aliY = 0;
      let cohX = 0;
      let cohY = 0;
      let kin = 0;
      for (const o of living) {
        if (o === f) continue;
        const dx = o.x - f.x;
        const dy = o.y - f.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 110 * 110) continue;
        const d = Math.sqrt(d2) || 0.01;
        const space = (bodyLength(f) + bodyLength(o)) * 0.75;
        if (d < space) {
          sepX -= (dx / d) * (space - d);
          sepY -= (dy / d) * (space - d);
        }
        const similar = Math.max(0, 1 - hueDistance(f.genes.hue, o.genes.hue) / 40);
        if (similar > 0) {
          aliX += o.vx * similar;
          aliY += o.vy * similar;
          cohX += dx * similar;
          cohY += dy * similar;
          kin += similar;
        }
      }
      ax += sepX * 3;
      ay += sepY * 3;
      if (kin > 0) {
        ax += (aliX / kin - f.vx) * 0.9 + (cohX / kin) * 0.35;
        ay += (aliY / kin - f.vy) * 0.9 + (cohY / kin) * 0.35;
      }

      // Wander.
      const wa = Math.sin(this.t * 0.7 + f.id * 1.7) + Math.sin(this.t * 0.31 + f.id * 3.1);
      ax += Math.cos(wa * 1.6) * 25;
      ay += Math.sin(wa * 1.6) * 12;

      // At night, settle in the lower half and hover.
      if (night > 0.5) ay += (this.h * 0.62 - f.y) * 0.05 * night;

      if (fleeing) {
        const dx = f.x - f.fleeX;
        const dy = f.y - f.fleeY;
        const d = Math.hypot(dx, dy) || 1;
        ax += (dx / d) * 600;
        ay += (dy / d) * 600;
      } else {
        const target = this.chooseTarget(f, living, crowd);
        if (target) {
          const dx = target.x - f.x;
          const dy = target.y - f.y;
          const d = Math.hypot(dx, dy) || 1;
          const want = Math.min(maxSpeed, d * 2);
          ax += ((dx / d) * want - f.vx) * target.pull;
          ay += ((dy / d) * want - f.vy) * target.pull;
        }
      }

      // Walls, surface and sand.
      const margin = 40;
      const floor = this.sandY(f.x) - 12;
      if (f.x < margin) ax += (margin - f.x) * 8;
      if (f.x > this.w - margin) ax -= (f.x - (this.w - margin)) * 8;
      if (f.y < this.surfaceY + margin) ay += (this.surfaceY + margin - f.y) * 8;
      if (f.y > floor - margin * 0.5) ay -= (f.y - (floor - margin * 0.5)) * 8;

      f.vx += ax * dt;
      f.vy += ay * dt;
      // Fish swim mostly level.
      f.vy *= 1 - dt * 0.8;
      const s = Math.hypot(f.vx, f.vy);
      if (s > maxSpeed) {
        f.vx = (f.vx / s) * maxSpeed;
        f.vy = (f.vy / s) * maxSpeed;
      } else if (s < 8) {
        f.vx += Math.sign(f.vx || 1) * 8 * dt;
      }
      f.x = clamp(f.x + f.vx * dt, 4, this.w - 4);
      f.y = clamp(f.y + f.vy * dt, this.surfaceY + 6, floor);

      this.eat(f);
      this.tryBreed(f, living, crowd);

      if (f.energy <= 0) this.kill(f, 'starved');
      else if (f.age > f.lifespan) this.kill(f, 'died of old age');
    }

    // The dead sink, rest on the sand and return to it.
    for (const f of this.fish) {
      if (!f.dead) continue;
      f.deadFor += dt;
      const floor = this.sandY(f.x) - 4;
      if (f.y < floor) {
        f.y = Math.min(floor, f.y + dt * 18);
        f.x += Math.sin(f.deadFor * 1.3) * dt * 4;
      }
    }
    const before = this.fish.length;
    this.fish = this.fish.filter((f) => {
      if (f.dead && f.deadFor > 30) {
        this.nutrients += f.genes.size * 1.5;
        return false;
      }
      return true;
    });
    if (before !== this.fish.length && this.living.length === 0 && this.fish.length === 0) {
      this.log('The tank is quiet.', 'info');
    }
  }

  private chooseTarget(
    f: Fish,
    living: Fish[],
    crowd: number,
  ): { x: number; y: number; pull: number } | undefined {
    // Food first, if hungry enough.
    if (f.energy < 0.85) {
      let best: Flake | undefined;
      let bestD = 320;
      for (const fl of this.flakes) {
        const d = Math.hypot(fl.x - f.x, fl.y - f.y);
        if (d < bestD) {
          best = fl;
          bestD = d;
        }
      }
      if (best) return { x: best.x, y: best.y, pull: 2.5 + (1 - f.energy) * 3 };
    }
    // Then a mate.
    if (this.readyToBreed(f, crowd)) {
      let best: Fish | undefined;
      let bestD = living.length < 12 ? Infinity : 260;
      for (const o of living) {
        if (o.female === f.female || !this.readyToBreed(o, crowd)) continue;
        if (living.length > 8 && hueDistance(o.genes.hue, f.genes.hue) > 70) continue;
        const d = Math.hypot(o.x - f.x, o.y - f.y);
        if (d < bestD) {
          best = o;
          bestD = d;
        }
      }
      if (best) return { x: best.x, y: best.y, pull: 1.5 };
    }
    // Then plants.
    if (f.energy < 0.75 && f.nibbleCooldown === 0) {
      let best: Plant | undefined;
      let bestD = Infinity;
      for (const p of this.plants) {
        if (p.leaves < 1) continue;
        const tip = this.plantTip(p);
        const d = Math.hypot(tip.x - f.x, tip.y - f.y) / Math.min(1, p.leaves / 4);
        if (d < bestD) {
          best = p;
          bestD = d;
        }
      }
      if (best) {
        const tip = this.plantTip(best);
        return { x: tip.x, y: tip.y, pull: 1 + (0.75 - f.energy) * 3 };
      }
    }
    return undefined;
  }

  private eat(f: Fish): void {
    const reach = bodyLength(f) * 0.5 + 4;
    for (let i = this.flakes.length - 1; i >= 0; i--) {
      const fl = this.flakes[i]!;
      if (f.energy > 0.97) break;
      if (Math.hypot(fl.x - f.x, fl.y - f.y) < reach) {
        f.energy = Math.min(1, f.energy + 0.2);
        this.flakes.splice(i, 1);
      }
    }
    if (f.energy < 0.75 && f.nibbleCooldown === 0) {
      for (const p of this.plants) {
        if (p.leaves < 1) continue;
        const tip = this.plantTip(p);
        if (Math.hypot(tip.x - f.x, tip.y - f.y) < reach + 4) {
          f.energy = Math.min(1, f.energy + 0.1);
          p.leaves -= 1;
          f.nibbleCooldown = 3;
          break;
        }
      }
    }
  }

  private readyToBreed(f: Fish, crowd: number): boolean {
    return !f.dead && f.age > ADULT_AGE && f.age < f.lifespan * 0.9 && f.energy > 0.65 && f.breedCooldown === 0 && crowd < 1;
  }

  private tryBreed(f: Fish, living: Fish[], crowd: number): void {
    if (!f.female || !this.readyToBreed(f, crowd)) return;
    for (const m of living) {
      if (m.female || !this.readyToBreed(m, crowd)) continue;
      if (living.length > 8 && hueDistance(m.genes.hue, f.genes.hue) > 70) continue;
      if (Math.hypot(m.x - f.x, m.y - f.y) > (bodyLength(f) + bodyLength(m)) * 0.8) continue;
      // Crowded tanks have smaller broods.
      const brood = Math.max(1, Math.round((1 + this.rand() * 2.5) * (1 - crowd) * (1 - crowd)));
      const gen = Math.max(f.gen, m.gen) + 1;
      const names: string[] = [];
      for (let i = 0; i < brood; i++) {
        const mix = this.rand();
        const parentGenes: Genes = {
          hue: mixHue(f.genes.hue, m.genes.hue, mix),
          size: f.genes.size * mix + m.genes.size * (1 - mix),
          speed: f.genes.speed * mix + m.genes.speed * (1 - mix),
          pattern: this.rand() < 0.5 ? f.genes.pattern : m.genes.pattern,
        };
        const baby = this.spawn(this.mutate(parentGenes, 1), (f.x + m.x) / 2, (f.y + m.y) / 2, gen);
        names.push(baby.name);
      }
      f.energy -= 0.3;
      m.energy -= 0.15;
      f.breedCooldown = 70 + this.rand() * 40;
      m.breedCooldown = 35 + this.rand() * 20;
      this.births += brood;
      this.log(`${f.name} and ${m.name} had ${brood === 1 ? 'a baby' : `${brood} babies`}: ${names.join(', ')}.`, 'birth');
      return;
    }
  }

  private kill(f: Fish, cause: string): void {
    f.dead = true;
    f.cause = cause;
    f.vx = 0;
    f.vy = 0;
    this.deaths++;
    const days = (f.age / DAY_LENGTH).toFixed(1);
    this.log(`${f.name} ${cause}, ${days} days old.`, 'death');
  }

  private stepFlakes(dt: number): void {
    for (const fl of this.flakes) {
      if (fl.landed >= 0) {
        fl.landed += dt;
        continue;
      }
      // Float a moment at the surface, then sink with a little drift.
      fl.y += dt * (fl.y < this.surfaceY + 4 ? 6 : 16);
      fl.vx *= 1 - dt * 0.5;
      fl.x = clamp(fl.x + (fl.vx + Math.sin(this.t * 2 + fl.y * 0.05) * 6) * dt, 2, this.w - 2);
      const floor = this.sandY(fl.x) - 2;
      if (fl.y >= floor) {
        fl.y = floor;
        fl.landed = 0;
      }
    }
    // Uneaten food rots into nutrients.
    this.flakes = this.flakes.filter((fl) => {
      if (fl.landed > 25) {
        this.nutrients += 2;
        return false;
      }
      return true;
    });
  }

  private stepPlants(dt: number): void {
    const light = this.daylight;
    const share = this.plants.length > 0 ? this.nutrients / this.plants.length : 0;
    for (const p of this.plants) {
      p.length = Math.min(p.maxLength, p.length + 0.2 * light * dt);
      if (p.leaves < p.maxLeaves) {
        const boost = Math.min(share, 4) * dt;
        p.leaves = Math.min(p.maxLeaves, p.leaves + ((0.9 * light + 0.15) * dt + boost * 0.8) / 6);
        this.nutrients = Math.max(0, this.nutrients - boost);
      }
      // Plants give off oxygen in the light.
      if (this.rand() < dt * 0.06 * light) {
        const tip = this.plantTip(p);
        this.bubbles.push({ x: tip.x, y: tip.y, r: 1.2 + this.rand() * 1.2, phase: this.rand() * 6 });
      }
    }
  }

  private stepBubbles(dt: number): void {
    if (this.rand() < dt * 7) {
      this.bubbles.push({
        x: this.bubblerX + (this.rand() - 0.5) * 8,
        y: this.sandY(this.bubblerX) - 8,
        r: 1.5 + this.rand() * 3.5,
        phase: this.rand() * 6,
      });
    }
    for (const b of this.bubbles) {
      b.y -= dt * (30 + b.r * 14);
      b.x += Math.sin(this.t * 3 + b.phase) * dt * 10;
    }
    this.bubbles = this.bubbles.filter((b) => b.y > this.surfaceY);
  }

  plantSegments(p: Plant): { x: number; y: number }[] {
    const n = Math.max(2, Math.round(p.length / 14));
    const seg = p.length / n;
    const base = this.sandY(p.x) + 6;
    const pts = [{ x: p.x, y: base }];
    let x = p.x;
    let y = base;
    let ang = -Math.PI / 2;
    for (let i = 1; i <= n; i++) {
      ang += Math.sin(this.t * 0.9 + p.phase + i * 0.45) * 0.07 * (i / n + 0.3);
      x += Math.cos(ang) * seg;
      y += Math.sin(ang) * seg;
      pts.push({ x, y });
    }
    return pts;
  }

  plantTip(p: Plant): { x: number; y: number } {
    const pts = this.plantSegments(p);
    return pts[pts.length - 1]!;
  }
}

export function bodyLength(f: Fish): number {
  const grown = Math.min(1, 0.35 + (f.age / 40) * 0.65);
  return f.genes.size * grown;
}

export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function mixHue(a: number, b: number, t: number): number {
  let d = b - a;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return (a + d * (1 - t) + 360) % 360;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

const START = ['Bu', 'Fi', 'Glo', 'Ma', 'No', 'Pe', 'Ri', 'Su', 'Ta', 'Wi', 'Zo', 'Ke', 'Lu', 'Do', 'Bli', 'Ca'];
const END = ['bbles', 'nn', 'rp', 'ko', 'mo', 'lly', 'po', 'shi', 'ndy', 'ggles', 'ra', 'zzy', 'pa', 'tz', 'na', 'b'];

function fishName(r: () => number): string {
  return START[Math.floor(r() * START.length)]! + END[Math.floor(r() * END.length)]!;
}
