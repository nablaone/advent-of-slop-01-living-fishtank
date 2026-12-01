// Synthesized sound, no files: a low drone while a moray stares, and a slam, crack and screech when it hits
// the glass. Browsers only allow sound after the viewer has clicked or tapped, so unlock() runs on the first one.

let ac: AudioContext | undefined;
let drone: { stop: () => void } | undefined;

export function unlock(): void {
  try {
    if (!ac) ac = new AudioContext();
    if (ac.state === 'suspended') void ac.resume();
  } catch {
    ac = undefined;
  }
}

function ready(): AudioContext | undefined {
  return ac && ac.state === 'running' ? ac : undefined;
}

function noise(c: AudioContext, seconds: number): AudioBufferSourceNode {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

export function startDrone(): void {
  const c = ready();
  if (!c || drone) return;
  const out = c.createGain();
  out.gain.setValueAtTime(0, c.currentTime);
  out.gain.linearRampToValueAtTime(0.35, c.currentTime + 1.2);
  out.connect(c.destination);
  const oscs = [38, 41.5, 57].map((f) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    o.connect(out);
    o.start();
    return o;
  });
  const rumble = noise(c, 6);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 120;
  const rg = c.createGain();
  rg.gain.value = 0.4;
  rumble.connect(lp).connect(rg).connect(out);
  rumble.start();
  drone = {
    stop: () => {
      const t = c.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(0, t + 0.08);
      for (const o of oscs) o.stop(t + 0.1);
      rumble.stop(t + 0.1);
    },
  };
}

export function stopDrone(): void {
  drone?.stop();
  drone = undefined;
}

export function slam(): void {
  stopDrone();
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  const master = c.createGain();
  master.gain.value = 0.9;
  const comp = c.createDynamicsCompressor();
  master.connect(comp).connect(c.destination);

  // Body hitting glass.
  const thud = noise(c, 0.5);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 400;
  const tg = c.createGain();
  tg.gain.setValueAtTime(1.2, t);
  tg.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  thud.connect(lp).connect(tg).connect(master);
  thud.start(t);

  // Sub boom.
  const boom = c.createOscillator();
  boom.frequency.setValueAtTime(90, t);
  boom.frequency.exponentialRampToValueAtTime(28, t + 0.6);
  const bg = c.createGain();
  bg.gain.setValueAtTime(1, t);
  bg.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
  boom.connect(bg).connect(master);
  boom.start(t);
  boom.stop(t + 0.85);

  // Glass cracking.
  const crack = noise(c, 0.3);
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 3000;
  const cg = c.createGain();
  cg.gain.setValueAtTime(0.6, t + 0.02);
  cg.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  crack.connect(hp).connect(cg).connect(master);
  crack.start(t + 0.02);

  // Screech.
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1800;
  bp.Q.value = 2;
  const sg = c.createGain();
  sg.gain.setValueAtTime(0, t);
  sg.gain.linearRampToValueAtTime(0.35, t + 0.03);
  sg.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
  bp.connect(sg).connect(master);
  for (const f of [1300, 1390, 2050]) {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.45, t + 1);
    o.connect(bp);
    o.start(t);
    o.stop(t + 1.15);
  }
}

/** A knuckle on the glass. */
export function knock(): void {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  const n = noise(c, 0.15);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 900;
  bp.Q.value = 1.5;
  const g = c.createGain();
  g.gain.setValueAtTime(0.5, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  n.connect(bp).connect(g).connect(c.destination);
  n.start(t);
  const o = c.createOscillator();
  o.frequency.setValueAtTime(180, t);
  o.frequency.exponentialRampToValueAtTime(90, t + 0.1);
  const og = c.createGain();
  og.gain.setValueAtTime(0.4, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  o.connect(og).connect(c.destination);
  o.start(t);
  o.stop(t + 0.16);
}
