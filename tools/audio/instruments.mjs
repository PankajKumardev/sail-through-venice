// Physically informed instruments: extended Karplus-Strong strings, multi-player bowed lines,
// reeds and clarinet by band-limited wavetable with body convolution.
import { SR, TAU, RNG, Biquad, SVF, Drift, bodyIR, clamp, db, mtof, smooth, stereo } from './dsp.mjs';

// ================================================================= plucked strings
/** Delay (samples) of a first-order section at normalised frequency w. */
const lpDelay = (a, w) => Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w;
const apDelay = (c, w) => { const s = Math.sin(w), k = Math.cos(w); return -(Math.atan2(-s, c + k) - Math.atan2(-c * s, 1 + c * k)) / w; };

/**
 * One plucked string. strikes: [{t, v, pos, w}] seconds from note start; several strikes on a
 * ringing string give a true tremolo (the pick partially damps, then re-excites, the same string).
 */
export function pluckString({ f0, len, strikes, t60, t60hf, fhf = 4500, disp = 0, stop = Infinity, stopT60 = 0.09, contact = 0.5 }) {
  const n = Math.ceil(len * SR), out = new Float32Array(n), w0 = TAU * f0 / SR, P = SR / f0;
  const g0 = Math.pow(10, -3 * P / (SR * t60)), gh = Math.pow(10, -3 * P / (SR * Math.min(t60hf, t60 * 0.98))), r2 = (gh / g0) ** 2, ch = Math.cos(TAU * fhf / SR);
  // one-pole loss filter: |H(whf)|/|H(0)| = gh/g0
  const qa = 1 - r2, qb = 2 - 2 * r2 * ch, disc = Math.max(0, qb * qb - 4 * qa * qa), a = clamp((qb - Math.sqrt(disc)) / (2 * qa), 0, 0.92);
  const magA = (1 - a) / Math.sqrt(1 - 2 * a * Math.cos(w0) + a * a), g = Math.min(0.99995, g0 / magA * (magA + (1 - magA) * 0.85));
  const D = P - lpDelay(a, w0) - (disp ? 2 * apDelay(disp, w0) : 0);
  let Ni = Math.floor(D - 0.3), fr = D - Ni; if (Ni < 2) Ni = 2; const c = Math.sin((1 - fr) * w0 / 2) / Math.sin((1 + fr) * w0 / 2); // allpass exact at f0
  const buf = new Float64Array(Ni + 1); let wp = 0, lp = 0, ax = 0, ay = 0, d1 = 0, e1 = 0, d2 = 0, e2 = 0;
  const ex = strikes.map((s) => ({ ...s, i0: Math.round(s.t * SR), n: Math.ceil(P) + Math.ceil((s.w || 0.0005) * SR) })), relG = Math.pow(10, -3 * P / (SR * stopT60)), si = Math.round(stop * SR);
  let k = 0; const act = [];
  for (let i = 0; i < n; i++) {
    while (k < ex.length && ex[k].i0 <= i) act.push(ex[k++]);
    let x = 0, cg = 1;
    for (let j = act.length - 1; j >= 0; j--) { const s = act[j], m = i - s.i0; if (m >= s.n) { act.splice(j, 1); continue; }
      // zero-mean rectangular velocity wave of an ideally plucked string, edges rounded by the plectrum/fingertip
      const b = s.pos * P, w = (s.w || 0.0005) * SR, e = (z) => smooth(z / w), u = e(m) - e(m - b), tail = e(m) - e(m - P); x += s.v * (u - s.pos * tail) * 1.0; if (s.t > 0) cg = contact; }
    const y = buf[(wp + 1) % (Ni + 1)]; // delayed by Ni
    let v = c * y + ax - c * ay; ax = y; ay = v;
    if (disp) { let q = disp * v + d1 - disp * e1; d1 = v; e1 = q; v = disp * q + d2 - disp * e2; d2 = q; e2 = v; }
    lp = (1 - a) * v + a * lp; let z = lp * g * cg; if (i >= si) z *= relG;
    z += x; buf[wp] = z; wp = (wp + 1) % (Ni + 1); out[i] = z;
    if (i > si + SR * stopT60 * 1.4) break;
  }
  return out;
}

const interp = (tab, m) => { for (let i = 1; i < tab.length; i++) if (m <= tab[i][0]) { const [a, ...p] = tab[i - 1], [b, ...q] = tab[i], t = clamp((m - a) / (b - a), 0, 1); return p.map((v, k) => v + (q[k] - v) * t); } return tab.at(-1).slice(1); };

// decay tables: midi, t60 fundamental, t60 at fhf
export const PLUCK = {
  mandolin: { tab: [[55, 3.2, 0.62], [69, 2.4, 0.52], [76, 1.9, 0.44], [83, 1.4, 0.34], [93, 0.9, 0.22]], fhf: 5000, disp: -0.22, w: 0.00023, pos: 0.128 },
  guitar: { tab: [[38, 4.6, 0.42], [50, 3.6, 0.38], [62, 2.7, 0.32], [76, 1.8, 0.23]], fhf: 3500, disp: 0, w: 0.0006, pos: 0.235 },
  harp: { tab: [[38, 5.2, 0.6], [62, 4.2, 0.56], [74, 3.3, 0.48], [86, 2.2, 0.36], [100, 1.3, 0.24]], fhf: 4000, disp: 0, w: 0.00045, pos: 0.37 },
  bass: { tab: [[26, 2.4, 0.46], [38, 1.9, 0.4], [50, 1.3, 0.3]], fhf: 1400, disp: 0, w: 0.0019, pos: 0.19 },
};

export const OPEN_COURSES = [55, 62, 69, 76];
/** Paired mandolin course. Returns [L,R] mono-ish pair with natural beating between the two strings. */
export function mandolinNote(rng, { m, dur, v, trem = false, swell, ring = 0.12, soft = 0, rate = 12.4 }) {
  const P = PLUCK.mandolin, [t60, thf] = interp(P.tab, m), len = dur + ring + 0.45, strikes = [];
  if (trem) {
    let t = 0, k = 0; const r0 = rate * rng.r(0.965, 1.035);
    while (t < dur - 0.045) { const x = t / dur, sw = swell ? swell(x) : 1, down = k % 2 === 0; strikes.push({ t: Math.max(0, t + (k ? rng.n() * 0.0032 : 0)), v: v * sw * (down ? 1 : 0.84) * (1 + rng.n() * 0.07) * (k ? 0.95 : 1), down }); t += (1 / r0) * (down ? 1.035 : 0.965) / (1 + 0.1 * Math.sin(Math.PI * x)); k++; }
  } else strikes.push({ t: 0, v, down: true });
  const cents = rng.r(1.1, 2.6), base = rng.n() * 0.7, out = [];
  for (let s = 0; s < 2; s++) {
    const st = strikes.map((h) => ({ t: h.t + ((s === 0) === h.down ? 0 : rng.r(0.0008, 0.0026)), v: h.v * rng.r(0.9, 1.05), pos: clamp(P.pos + rng.n() * 0.012 + soft * 0.05, 0.07, 0.4), w: P.w * (1.5 - 0.62 * clamp(h.v, 0, 1)) * (h.down ? 1 : 0.9) * (1 + soft * 0.9) }));
    out.push(pluckString({ f0: mtof(m) * Math.pow(2, (base + (s ? cents : -cents) / 2) / 1200), len, strikes: st, t60: t60 * rng.r(0.92, 1.06), t60hf: thf, fhf: P.fhf, disp: P.disp, stop: dur + ring * 0.5, stopT60: 0.1 + ring, contact: 0.42 }));
  }
  // plectrum tick, well below the string itself
  const n = out[0].length, bp = new Biquad('bp', 3300, 0.8);
  for (const h of strikes) { const o = Math.round(h.t * SR), a = h.v * (trem ? 0.013 : 0.026) * (1 - soft * 0.7); for (let i = 0; i < 260 && o + i < n; i++) { const x = bp.t(rng.n() * Math.exp(-i / 48)) * a; out[0][o + i] += x; out[1][o + i] += x; } }
  return out;
}
export function singlePluck(rng, kind, { m, dur, v, ring = 0.25, bright = 0, pos }) {
  const P = PLUCK[kind], [t60, thf] = interp(P.tab, m);
  const y = pluckString({ f0: mtof(m) * Math.pow(2, rng.n() * 1.1 / 1200), len: dur + ring + 0.5, strikes: [{ t: 0, v, pos: clamp((pos ?? P.pos) + rng.n() * 0.015, 0.06, 0.5), w: P.w * (1.45 - 0.6 * v) * (1 - 0.35 * bright) }], t60: t60 * rng.r(0.93, 1.05), t60hf: thf * (1 + bright * 0.3), fhf: P.fhf, stop: dur + ring * 0.4, stopT60: 0.12 + ring });
  if (kind === 'guitar' || kind === 'bass') { const bp = new Biquad('bp', kind === 'bass' ? 420 : 1500, 0.7), a = v * (kind === 'bass' ? 0.05 : 0.03); for (let i = 0; i < 900 && i < y.length; i++) y[i] += bp.t(rng.n() * Math.exp(-i / 160)) * a; }
  return y;
}

// ================================================================= wavetables
const TN = 4096, LV = []; for (let n = 1; n <= 168; n = Math.max(n + 1, Math.round(n * 1.19))) LV.push(n);
export function makeTables(amp, phase = () => 0) {
  const tabs = [], cur = new Float64Array(TN); let h = 1;
  for (const N of LV) { for (; h <= N; h++) { const a = amp(h), p = phase(h); if (a) for (let i = 0; i < TN; i++) cur[i] += a * Math.sin(TAU * ((h * i) % TN) / TN + p); } const t = new Float32Array(TN + 1); for (let i = 0; i < TN; i++) t[i] = cur[i]; t[TN] = t[0]; tabs.push(t); }
  let e = 0; for (const v of tabs.at(-1)) e += v * v; const g = 0.35 / Math.sqrt(e / TN); for (const t of tabs) for (let i = 0; i <= TN; i++) t[i] *= g; return tabs;
}
const level = (f, top = 17000) => { const n = Math.max(1, Math.floor(top / f)); let i = 0; while (i + 1 < LV.length && LV[i + 1] <= n) i++; return i; };

const bowedTables = (rng, bow = 0.11) => { const w = Array.from({ length: 200 }, () => db(rng.n() * 1.5)); return makeTables((h) => w[h] / Math.pow(h, 1.04) * (0.35 + 0.65 * Math.abs(Math.sin(Math.PI * h * bow)))); };
const clarTables = () => makeTables((h) => { const odd = [0, 1, 0, 0.62, 0, 0.4, 0, 0.2, 0, 0.15, 0, 0.1, 0, 0.07, 0, 0.05][h] ?? 0.5 / Math.pow(h, 1.35); const even = [0, 0, 0.03, 0, 0.05, 0, 0.08, 0, 0.085, 0, 0.07, 0, 0.05][h] ?? 0.4 / Math.pow(h, 1.35); return h % 2 ? odd : even; }, (h) => h * 0.7);
const reedTables = (rng) => { const w = Array.from({ length: 200 }, () => db(rng.n() * 1.8)); return makeTables((h) => w[h] * Math.pow(h, -0.85) * (h > 1 ? 1 : 0.72) / (1 + (h / 15) ** 2), () => rng.u() * 1.2); };

export const VOICES = {
  violins: { slide: 0.18, n: 8, tables: bowedTables, spread: 5.5, drift: 2.6, vib: [5.0, 6.1], depth: 13, vibDelay: 0.22, vibRise: 0.55, att: 0.105, rel: 0.17, glide: 0.013, cut0: 2300, cut1: 9000, noise: 0.011, noiseF: 3400, late: 0.022, wide: 0.55, dip: 0.5 },
  violas: { slide: 0.1, n: 6, tables: bowedTables, spread: 5.5, drift: 2.4, vib: [4.8, 5.7], depth: 11, vibDelay: 0.25, vibRise: 0.6, att: 0.15, rel: 0.24, glide: 0.016, cut0: 1700, cut1: 6500, noise: 0.012, noiseF: 2600, late: 0.026, wide: 0.5, dip: 0.45 },
  cellos: { slide: 0.1, n: 5, tables: bowedTables, spread: 4.5, drift: 2.2, vib: [4.6, 5.4], depth: 9, vibDelay: 0.28, vibRise: 0.6, att: 0.16, rel: 0.26, glide: 0.018, cut0: 1300, cut1: 5000, noise: 0.012, noiseF: 1900, late: 0.026, wide: 0.45, dip: 0.45 },
  cello: { slide: 0.45, n: 1, tables: bowedTables, spread: 0, drift: 3.0, vib: [5.1, 5.5], depth: 19, vibDelay: 0.16, vibRise: 0.42, att: 0.07, rel: 0.13, glide: 0.015, cut0: 1500, cut1: 6800, noise: 0.013, noiseF: 2100, late: 0, wide: 0, dip: 0.62 },
  clarinet: { slide: 0, n: 1, tables: clarTables, spread: 0, drift: 2.0, vib: [4.7, 5.0], depth: 5, vibDelay: 0.35, vibRise: 0.7, att: 0.045, rel: 0.075, glide: 0.007, cut0: 1300, cut1: 5000, noise: 0.007, noiseF: 1800, late: 0, wide: 0, dip: 0.3, air: true },
  accordion: { slide: 0, n: 3, tables: reedTables, fixed: [-6.5, 0, 7.2], spread: 0.6, drift: 0.8, vib: [5, 5], depth: 0, vibDelay: 1, vibRise: 1, att: 0.04, rel: 0.07, glide: 0.002, cut0: 1700, cut1: 4300, noise: 0.004, noiseF: 1500, late: 0.003, wide: 0.25, dip: 0.1, air: true },
};

/**
 * A monophonic line played by P.n players. notes: [{t,d,m,v}] (seconds, midi, 0..1), dyn(t) is a continuous
 * expression curve so held notes breathe. Vibrato develops within each note; bow changes dip, never gate.
 */
export function playLine(out, notes, voice, seed, { dyn = () => 1, gain = 1, mute = 0, depth = 1 } = {}) {
  if (!notes.length) return out; const P = VOICES[voice]; notes = [...notes].sort((a, b) => a.t - b.t);
  const master = new RNG(seed), common = new Drift(new RNG(seed + 5), 0.9), B = 32, dt = B / SR, N = out[0].length;
  const variants = Array.from({ length: Math.min(3, P.n) }, (_, i) => P.tables(new RNG(seed * 13 + i), 0.095 + 0.02 * i));
  const flut = new Float32Array(Math.ceil(N / B) + 2); for (let i = 0; i < flut.length; i++) flut[i] = common.step(dt);
  for (let p = 0; p < P.n; p++) {
    const rng = new RNG(master.u() * 1e9), tabs = variants[p % variants.length], det = P.fixed ? P.fixed[p] : P.n > 1 ? P.spread * (((p + 0.5) / P.n) * 2 - 1) * 1.1 + rng.n() * 1.2 : 0;
    const pan = P.n > 1 ? P.wide * (((p * 0.618) % 1) * 2 - 1) : 0, gl = Math.cos((pan + 1) * Math.PI / 4) * 1.4142, gr = Math.sin((pan + 1) * Math.PI / 4) * 1.4142, lag = P.late * rng.r(0, 1.6), vr = rng.r(...P.vib), vj = new Drift(rng, 0.7), pj = new Drift(rng, 2.2), aj = new Drift(rng, 3.1);
    const pg = gain / Math.sqrt(P.n) * (1 + rng.n() * 0.08), hp = new Biquad('hp', 60), nf = new SVF();
    const ts = notes.map((q) => q.t + lag + rng.n() * P.late * 0.45);
    let ph = rng.u(), vp = rng.u(), amp = 0, pitch = notes[0].m, k = -1, f = mtof(pitch), l1 = 0, l2 = 0, lastA = 0, lastF = f, onset = -9, slide = 1;
    const i0 = Math.max(0, Math.floor((notes[0].t - 0.05) * SR / B)), end = Math.min(N, Math.ceil((notes.at(-1).t + notes.at(-1).d + 1.6) * SR));
    for (let bi = i0; bi * B < end; bi++) {
      const t = bi * dt; while (k + 1 < notes.length && ts[k + 1] <= t) { k++; onset = t; const leap = Math.abs(notes[k].m - pitch); slide = leap >= 3 && leap <= 9 && notes[k].d > 0.6 && rng.u() < P.slide ? rng.r(2.6, 4) : 1; if (amp < 0.03) pitch = notes[k].m; }
      const q = k >= 0 ? notes[k] : null, age = t - onset; let target = 0;
      if (q) { const nx = notes[k + 1], tied = nx && ts[k + 1] - (q.t + q.d) < 0.07, stopAt = tied ? Infinity : q.t + q.d + lag * 0.5;
        if (t < stopAt) { const x = clamp((t - q.t) / q.d, 0, 1), sh = q.d > 0.7 ? 0.7 + 0.31 * Math.sin(Math.PI * Math.pow(x, 0.8)) : 0.98 - 0.16 * x; target = q.v * sh * dyn(t); const near = tied ? ts[k + 1] - t : 9; if (near < 0.065) target *= 1 - P.dip * (q.slur ? 0.35 : 1); } }
      const up = target > amp, tc = up ? P.att * (q && q.d < 0.45 ? 0.55 : 1) : P.rel; amp += (target - amp) * (1 - Math.exp(-dt / (tc * 0.55)));
      if (q) pitch += (q.m - pitch) * (1 - Math.exp(-dt / (P.glide * slide)));
      const vd = P.depth * depth * smooth((age - P.vibDelay * 0.4) / (P.vibDelay + P.vibRise)) * (0.75 + 0.35 * clamp(amp, 0, 1)) + P.depth * depth * 0.1; vp += dt * vr * (1 + 0.07 * vj.step(dt));
      const vs = Math.sin(TAU * vp), cents = det + pj.step(dt) * P.drift + vd * vs; f = mtof(pitch) * Math.pow(2, cents / 1200);
      const A = amp * (1 + 0.05 * aj.step(dt) + 0.05 * flut[bi] + 0.035 * vs * (vd / (P.depth + 1e-6))) * pg, cut = (P.cut0 + (P.cut1 - P.cut0) * Math.pow(clamp(amp, 0, 1.1), 0.9)) * (1 - 0.45 * mute) + f * 0.8, a = Math.exp(-TAU * cut / SR), tab = tabs[level(f)], on = Math.exp(-age / 0.06);
      if (amp < 1e-5 && lastA < 1e-6 && target === 0) { lastF = f; continue; }
      const nl = P.noise * (1 + (P.air ? 0.6 : 2.2) * on) * (1 - 0.4 * mute);
      for (let i = 0; i < B; i++) { const s = bi * B + i; if (s >= N) break; const u = i / B, ff = lastF + (f - lastF) * u, aa = lastA + (A - lastA) * u; ph += ff / SR; if (ph >= 1) ph -= 1; const x = ph * TN, xi = x | 0, w = tab[xi] + (tab[xi + 1] - tab[xi]) * (x - xi);
        l1 += (w - l1) * (1 - a); l2 += (l1 - l2) * (1 - a * 0.8); const ns = nf.t(rng.u() * 2 - 1, P.noiseF, 0.8) * nl * (P.air ? 1 : 0.45 + 1.1 * ph); const y = hp.t((l2 + ns * 1.6) * aa); out[0][s] += y * gl; out[1][s] += y * gr; }
      lastA = A; lastF = f;
    }
  }
  return out;
}

// ================================================================= bodies (applied to whole stems)
export const BODIES = {
  mandolin: () => [21, 22].map((seed) => bodyIR({ direct: 0.62, len: 0.12, seed, modes: [[224, 9, 2.5], [388, 13, 3.5], [545, 15, 2.5], [742, 17, 1.5], [1040, 18, 1], [1490, 16, 0], [2120, 14, -1], [2900, 12, -3]], dense: { n: 34, f0: 260, f1: 6500, g: -4, tilt: -9 } })),
  guitar: () => [31, 32].map((seed) => bodyIR({ direct: 0.6, len: 0.2, seed, modes: [[102, 13, 4], [196, 15, 4.5], [246, 17, 1.5], [382, 19, 2], [530, 20, 0.5], [730, 18, -1]], dense: { n: 30, f0: 280, f1: 5000, g: -4, tilt: -10 } })),
  harp: () => [41, 42].map((seed) => bodyIR({ direct: 0.75, len: 0.2, seed, modes: [[148, 10, 2], [215, 12, 2.5], [330, 14, 2], [470, 16, 1]], dense: { n: 26, f0: 240, f1: 5000, g: -6, tilt: -7 } })),
  bass: () => [51, 52].map((seed) => bodyIR({ direct: 0.55, len: 0.3, seed, modes: [[62, 9, 4], [98, 12, 4], [150, 13, 2.5], [230, 14, 1.5]], dense: { n: 18, f0: 170, f1: 2200, g: -5, tilt: -10 } })),
  violins: () => [61, 62].map((seed) => bodyIR({ direct: 0.72, len: 0.12, seed, modes: [[276, 13, 4], [462, 17, 4], [548, 18, 4], [820, 14, 1], [1180, 12, 1.5], [2350, 5, 1.5], [2900, 6, 0.5]], dense: { n: 44, f0: 300, f1: 6500, g: -3, tilt: -7 } })),
  violas: () => [71, 72].map((seed) => bodyIR({ direct: 0.72, len: 0.13, seed, modes: [[218, 13, 4], [362, 16, 4], [440, 17, 3.5], [720, 14, 1.5], [1050, 12, 1], [1900, 6, 0]], dense: { n: 40, f0: 240, f1: 5000, g: -3, tilt: -8 } })),
  cello: () => [81, 82].map((seed) => bodyIR({ direct: 0.72, len: 0.2, seed, modes: [[98, 12, 3.5], [176, 15, 4.5], [205, 16, 3], [310, 15, 2.5], [430, 15, 2], [640, 13, 1], [1150, 8, 1], [2100, 6, -1]], dense: { n: 46, f0: 150, f1: 4500, g: -3, tilt: -8 } })),
  clarinet: () => [91, 91].map((seed) => bodyIR({ direct: 0.9, len: 0.05, seed, modes: [[1500, 5, -5], [3100, 5, -6]] })),
  accordion: () => [101, 102].map((seed) => bodyIR({ direct: 0.7, len: 0.08, seed, modes: [[340, 6, 1], [620, 7, 1.5], [1150, 7, 1], [1900, 7, -1]], dense: { n: 16, f0: 300, f1: 4200, g: -5, tilt: -6 } })),
};
export { stereo };
