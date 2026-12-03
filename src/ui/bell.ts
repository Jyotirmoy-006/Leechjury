// Bell synthesised with Web Audio: inharmonic church-bell partials with
// exponential decays, plus a short filtered-noise strike. No audio files.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

/** Must be called from a user gesture before the first strike. */
export function unlockAudio(): void {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    const comp = ctx.createDynamicsCompressor();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

// Ratio to the strike note, relative loudness, decay in seconds.
const PARTIALS: ReadonlyArray<[number, number, number]> = [
  [0.5, 0.35, 3.2], // hum
  [1.0, 0.6, 2.4], // prime
  [1.183, 0.4, 1.8], // minor third (tierce)
  [1.506, 0.25, 1.4], // fifth (quint)
  [2.0, 0.55, 1.6], // nominal
  [2.514, 0.18, 0.9],
  [2.662, 0.15, 0.8],
  [3.011, 0.12, 0.6],
  [4.166, 0.08, 0.4],
];

export function strikeBell(pitchHz = 660): void {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + 0.01;
  for (const [ratio, amp, decay] of PARTIALS) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    // Slight detune so repeated strikes do not sound machine-identical.
    osc.frequency.value = pitchHz * ratio * (1 + (Math.random() - 0.5) * 0.002);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(amp * 0.3, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + decay + 0.05);
  }
  // Clapper click.
  const len = Math.floor(ctx.sampleRate * 0.03);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  const bp = ctx.createBiquadFilter();
  const ng = ctx.createGain();
  src.buffer = buf;
  bp.type = 'bandpass';
  bp.frequency.value = pitchHz * 4;
  bp.Q.value = 2;
  ng.gain.value = 0.25;
  src.connect(bp).connect(ng).connect(master);
  src.start(t0);
}

/** Distant thunder: brown noise through a falling low-pass, with a second, smaller roll. */
export function rumble(): void {
  if (!ctx || !master) return;
  const dur = 3;
  const t0 = ctx.currentTime + 0.02;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  const lp = ctx.createBiquadFilter();
  const g = ctx.createGain();
  src.buffer = buf;
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(420, t0);
  lp.frequency.exponentialRampToValueAtTime(70, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.9, t0 + 0.18);
  g.gain.exponentialRampToValueAtTime(0.3, t0 + 1.0);
  g.gain.exponentialRampToValueAtTime(0.55, t0 + 1.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(lp).connect(g).connect(master);
  src.start(t0);
}

export function audioReady(): boolean {
  return ctx !== null && ctx.state === 'running';
}

export function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** True once the user has tapped or typed; browsers block vibration before that. */
function userHasActed(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return ua ? ua.hasBeenActive : ctx !== null;
}

export function pulse(ms = 120): void {
  if (canVibrate() && userHasActed()) navigator.vibrate(ms);
}
