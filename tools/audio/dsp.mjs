// Core offline DSP for the Sail Through Venice score and sound design. No dependencies.
import fs from 'node:fs';

export const SR = 48000;
export const TAU = Math.PI * 2;
export const db = (x) => Math.pow(10, x / 20);
export const todb = (x) => 20 * Math.log10(Math.max(1e-12, x));
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

export class RNG {
  constructor(seed = 1) { this.s = (seed * 2654435761) >>> 0 || 1; for (let i = 0; i < 4; i++) this.u(); }
  u() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  r(a, b) { return a + (b - a) * this.u(); }
  n() { let a = 0; for (let i = 0; i < 6; i++) a += this.u(); return (a - 3) * 1.4142; } // ~N(0,1), bounded
  pick(a) { return a[Math.floor(this.u() * a.length)]; }
}

export const stereo = (n) => [new Float32Array(n), new Float32Array(n)];

// ---------------------------------------------------------------- FFT / convolution
const twiddle = new Map();
export function fft(re, im, inv = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  let tw = twiddle.get(n);
  if (!tw) { tw = [new Float64Array(n / 2), new Float64Array(n / 2)]; for (let i = 0; i < n / 2; i++) { tw[0][i] = Math.cos(TAU * i / n); tw[1][i] = Math.sin(TAU * i / n); } twiddle.set(n, tw); }
  const [tc, ts] = tw, sg = inv ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, st = n / len;
    for (let i = 0; i < n; i += len) for (let k = 0, q = 0; k < h; k++, q += st) {
      const wr = tc[q], wi = sg * ts[q], a = i + k, b = a + h;
      const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

/** Linear convolution by overlap-add. Returns x.length + h.length samples. */
export function convolve(x, h) {
  let N = 1024; while (N < h.length * 2) N <<= 1; N = Math.max(N, 4096);
  const B = N - h.length + 1, out = new Float32Array(x.length + h.length);
  const hr = new Float64Array(N), hi = new Float64Array(N); hr.set(h); fft(hr, hi);
  const re = new Float64Array(N), im = new Float64Array(N);
  // two real blocks per complex transform
  for (let p = 0; p < x.length; p += 2 * B) {
    re.fill(0); im.fill(0);
    for (let i = 0; i < B; i++) { re[i] = x[p + i] || 0; im[i] = x[p + B + i] || 0; }
    fft(re, im);
    for (let i = 0; i < N; i++) { const a = re[i], b = im[i]; re[i] = a * hr[i] - b * hi[i]; im[i] = a * hi[i] + b * hr[i]; }
    fft(re, im, true);
    for (let i = 0; i < N; i++) { const o = p + i; if (o < out.length) out[o] += re[i]; if (o + B < out.length) out[o + B] += im[i]; }
  }
  return out;
}

// ---------------------------------------------------------------- filters
export class Biquad {
  constructor(type, f, q = 0.7071, g = 0) {
    const w = TAU * Math.min(f, SR * 0.49) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, g / 40);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'pk') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    else { const r = 2 * Math.sqrt(A) * al, hi = type === 'hs' ? 1 : -1;
      b0 = A * ((A + 1) + hi * (A - 1) * c + r); b1 = -2 * hi * A * ((A - 1) + hi * (A + 1) * c); b2 = A * ((A + 1) + hi * (A - 1) * c - r);
      a0 = (A + 1) - hi * (A - 1) * c + r; a1 = 2 * hi * ((A - 1) - hi * (A + 1) * c); a2 = (A + 1) - hi * (A - 1) * c - r; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0; this.x = 0; this.y = 0;
  }
  t(v) { const o = this.b0 * v + this.x; this.x = this.b1 * v - this.a1 * o + this.y; this.y = this.b2 * v - this.a2 * o; return o; }
  run(buf) { for (let i = 0; i < buf.length; i++) buf[i] = this.t(buf[i]); return buf; }
}
export const eq = (bufs, chain) => { for (const b of bufs) for (const c of chain) new Biquad(...c).run(b); return bufs; };

/** State-variable filter with per-call cutoff (for swept noise). */
export class SVF {
  constructor() { this.a = 0; this.b = 0; }
  t(x, f, q) { const g = Math.tan(Math.PI * Math.min(f, SR * 0.45) / SR), k = 1 / q, h = 1 / (1 + g * (g + k)); const v3 = x - this.b, v1 = h * (this.a + g * v3), v2 = this.b + g * v1; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.lp = v2; this.bp = v1 * k; this.hp = x - k * v1 - v2; return this.bp; }
}

/** Smooth random control signal: cubic-interpolated noise at `rate` Hz. */
export class Drift {
  constructor(rng, rate) { this.r = rng; this.rate = rate; this.p = rng.u(); this.v = [rng.n(), rng.n(), rng.n(), rng.n()]; }
  step(dt) { this.p += dt * this.rate; while (this.p >= 1) { this.p--; this.v.shift(); this.v.push(this.r.n()); } const [a, b, c, d] = this.v, t = this.p; return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }
}

// ---------------------------------------------------------------- loudness, peaks, dynamics
export function kweight(buf) { const y = Float32Array.from(buf); new Biquad('hs', 1681.97, 0.7072, 3.9998).run(y); new Biquad('hp', 38.135, 0.5003).run(y); return y; }
/** Integrated loudness (BS.1770-4 gating). */
export function lufs(ch, from = 0, to = ch[0].length) {
  const k = ch.map((c) => kweight(c.subarray(from, to))), hop = SR * 0.1, win = SR * 0.4, bl = [];
  for (let p = 0; p + win <= k[0].length; p += hop) { let e = 0; for (const c of k) { let s = 0; for (let i = p; i < p + win; i++) s += c[i] * c[i]; e += s / win; } bl.push(e); }
  if (!bl.length) return -99;
  const L = (e) => -0.691 + 10 * Math.log10(e + 1e-15), mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const g1 = bl.filter((e) => L(e) > -70); if (!g1.length) return -99; const th = L(mean(g1)) - 10; return L(mean(g1.filter((e) => L(e) > th)));
}
const OS = (() => { const T = 12, out = []; for (let p = 0; p < 4; p++) { const c = new Float64Array(2 * T); let s = 0; for (let i = 0; i < 2 * T; i++) { const x = i - T + 1 - p / 4, w = Math.abs(x) >= T ? 0 : Math.cos(Math.PI * x / (2 * T)) ** 2; c[i] = (Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w; s += c[i]; } for (let i = 0; i < 2 * T; i++) c[i] /= s; out.push(c); } return out; })();
export function truePeakTrack(ch) { const n = ch[0].length, pk = new Float32Array(n); for (const c of ch) for (let i = 0; i < n; i++) { let m = Math.abs(c[i]); if (m > 0.35) for (let p = 1; p < 4; p++) { let s = 0; const f = OS[p]; for (let k = 0; k < 24; k++) s += f[k] * (c[i + k - 11] || 0); m = Math.max(m, Math.abs(s)); } if (m > pk[i]) pk[i] = m; } return pk; }
export const truePeak = (ch) => { let m = 0; for (const v of truePeakTrack(ch)) if (v > m) m = v; return m; };

/** Look-ahead true-peak limiter. */
export function limiter(ch, ceil = db(-1.5), look = 0.004, rel = 0.12) {
  const n = ch[0].length, pk = truePeakTrack(ch), L = Math.round(look * SR), g = new Float32Array(n), kr = Math.exp(-1 / (rel * SR));
  const need = new Float32Array(n); for (let i = 0; i < n; i++) need[i] = pk[i] > ceil ? ceil / pk[i] : 1;
  const dq = []; let head = 0; // sliding minimum over [i, i+L]
  let env = 1; const mn = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++) { for (; j < Math.min(n, i + L + 1); j++) { while (dq.length > head && need[dq[dq.length - 1]] >= need[j]) dq.pop(); dq.push(j); } while (dq[head] < i) head++; mn[i] = need[dq[head]]; }
  for (let i = 0; i < n; i++) { env = mn[i] < env ? mn[i] : 1 - (1 - env) * kr; if (env > mn[i]) env = mn[i]; g[i] = env; }
  let acc = 0; const sm = new Float32Array(n); for (let i = 0; i < n; i++) { acc += g[i]; if (i > L) acc -= g[i - L - 1]; sm[i] = acc / Math.min(i + 1, L + 1); }
  let red = 1; for (const c of ch) for (let i = 0; i < n; i++) { c[i] *= sm[i]; if (sm[i] < red) red = sm[i]; }
  return todb(red);
}

/** Slow, gentle stereo-linked bus compressor. */
export function glue(ch, { thr = -20, ratio = 1.6, att = 0.03, rel = 0.4, knee = 8 } = {}) {
  const n = ch[0].length, ka = Math.exp(-1 / (att * SR)), kr = Math.exp(-1 / (rel * SR)); let e = 0, gr = 0, mx = 0;
  const hp = ch.map(() => new Biquad('hp', 110, 0.6)), kd = Math.exp(-1 / (0.02 * SR));
  for (let i = 0; i < n; i++) { let p = 0; for (let c = 0; c < ch.length; c++) { const v = hp[c].t(ch[c][i]); p += v * v; } e = p + (e - p) * kd;
    const l = 10 * Math.log10(e + 1e-12) - thr, o = l <= -knee / 2 ? 0 : l >= knee / 2 ? l : (l + knee / 2) ** 2 / (2 * knee), t = o * (1 - 1 / ratio);
    gr = t + (gr - t) * (t > gr ? ka : kr); if (gr > mx) mx = gr; const g = db(-gr); for (const c of ch) c[i] *= g; }
  return mx;
}

// ---------------------------------------------------------------- body and room impulse responses
/** Instrument body: direct path plus discrete and dense random modes. Peak gains are in dB against the direct path. */
export function bodyIR({ modes = [], dense, direct = 1, len = 0.18, seed = 1 }) {
  const rng = new RNG(seed), n = Math.round(len * SR), h = new Float32Array(n), all = modes.map((m) => [...m]);
  if (dense) for (let i = 0; i < dense.n; i++) { const x = (i + rng.r(0.1, 0.9)) / dense.n, f = dense.f0 * Math.pow(dense.f1 / dense.f0, x); all.push([f, rng.r(dense.q0 ?? 14, dense.q1 ?? 34), dense.g + dense.tilt * x + rng.r(-4, 3), rng.u() < 0.5 ? -1 : 1]); }
  for (const [f, q, g, sg = 1] of all) { const tau = q / (Math.PI * f), a = sg * db(g) * 2 / (tau * SR), w = TAU * f / SR, d = Math.exp(-1 / (tau * SR)); let e = a; for (let i = 0; i < n; i++) { h[i] += e * Math.sin(w * i + 0.35 * sg); e *= d; } }
  h[0] += direct; const f = Math.round(0.02 * SR); for (let i = 0; i < f; i++) h[n - 1 - i] *= i / f; return h;
}

/**
 * Warm stone-and-water room: discrete facade/water reflections, then a diffuse tail with
 * frequency-dependent decay. bands: [[centreHz, t60s, gain], ...]
 */
export function roomIR({ seed = 5, len = 3.4, pre = 0.012, bands, early = 16, earlySpan = 0.085, earlyGain = 0.5, build = 0.03, width = 1 }) {
  const n = Math.round(len * SR), out = stereo(n), p0 = Math.round(pre * SR);
  const mid = new Float32Array(n);
  for (let c = 0; c < 2; c++) {
    const rng = new RNG(seed * 31 + c * 7 + 1), h = out[c];
    for (const [f, t60, g] of bands) {
      const x = new Float32Array(n); for (let i = p0; i < n; i++) x[i] = rng.n();
      new Biquad('bp', f, 0.9).run(x); new Biquad('bp', f, 0.9).run(x);
      const k = Math.exp(-6.91 / (t60 * SR)); let e = g; for (let i = p0; i < n; i++) { const a = (i - p0) / (build * SR); h[i] += x[i] * e * (a < 1 ? a * a * (3 - 2 * a) * 0.92 + 0.08 : 1); e *= k; }
    }
    const er = new RNG(seed * 17 + 3);
    for (let i = 0; i < early; i++) {
      const t = pre * 0.5 + earlySpan * Math.pow((i + er.r(0.2, 0.9)) / early, 1.35), g = earlyGain * Math.exp(-t * 22) * er.r(0.55, 1) * (er.u() < 0.5 ? -1 : 1), pan = er.r(-0.85, 0.85), lpk = er.r(0.25, 0.6);
      const gg = g * Math.sqrt((1 + (c ? pan : -pan)) / 2), s = Math.round((t + (c ? pan : -pan) * 0.0004) * SR); let y = 0; for (let j = 0; j < 90 && s + j < n; j++) { y = (j === 0 ? 1 : 0) * (1 - lpk) + y * lpk; h[s + j] += gg * y; }
    }
  }
  if (width !== 1) for (let i = 0; i < n; i++) { const m = (out[0][i] + out[1][i]) / 2, s = (out[0][i] - out[1][i]) / 2 * width; out[0][i] = m + s; out[1][i] = m - s; }
  const f = Math.round(0.25 * SR); let e = 0; for (const h of out) { for (let i = 0; i < f; i++) h[n - 1 - i] *= (i / f) ** 2; for (const v of h) e += v * v; }
  const nn = 1 / Math.sqrt(e / 2); for (const h of out) for (let i = 0; i < n; i++) h[i] *= nn; void mid; return out;
}

// ---------------------------------------------------------------- mixing and files
export function mixMono(out, buf, at, gain = 1, pan = 0) {
  const o = Math.round(at * SR), a = (pan + 1) * Math.PI / 4, l = Math.cos(a) * gain * 1.4142, r = Math.sin(a) * gain * 1.4142, n = out[0].length;
  for (let i = Math.max(0, -o); i < buf.length && o + i < n; i++) { out[0][o + i] += buf[i] * l; out[1][o + i] += buf[i] * r; }
}
export function addTo(out, src, gain = 1, at = 0) { for (let c = 0; c < 2; c++) { const d = out[c], s = src[c], n = Math.min(s.length, d.length - at); for (let i = 0; i < n; i++) d[i + at] += s[i] * gain; } }
/** Fold everything beyond `len` back onto the start: a true circular render. */
export function wrap(ch, len) { return ch.map((c) => { const y = c.slice(0, len); for (let i = len; i < c.length; i++) y[i % len] += c[i]; return y; }); }
/** Slice a circular signal with pre/post roll so any decoder offset still loops exactly. */
export function rolled(ch, pre, post) { const n = ch[0].length; return ch.map((c) => { const y = new Float32Array(n + pre + post); for (let i = 0; i < y.length; i++) y[i] = c[((i - pre) % n + n) % n]; return y; }); }

export function writeWav(path, ch, bits = 24) {
  const n = ch[0].length, C = ch.length, B = bits / 8, buf = Buffer.alloc(44 + n * C * B), rng = new RNG(9);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * C * B, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(bits === 32 ? 3 : 1, 20); buf.writeUInt16LE(C, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * C * B, 28); buf.writeUInt16LE(C * B, 32); buf.writeUInt16LE(bits, 34); buf.write('data', 36); buf.writeUInt32LE(n * C * B, 40);
  let o = 44; const S = 2 ** (bits - 1) - 1;
  for (let i = 0; i < n; i++) for (let c = 0; c < C; c++) { const v = ch[c][i]; if (!Number.isFinite(v)) throw new Error(`non-finite sample at ${i} in ${path}`); if (bits === 32) buf.writeFloatLE(v, o); else { const q = clamp(Math.round(v * S + (bits === 16 ? rng.u() - rng.u() : 0)), -S - 1, S); bits === 24 ? buf.writeIntLE(q, o, 3) : buf.writeInt16LE(q, o); } o += B; }
  fs.writeFileSync(path, buf);
}
/** Read 32-bit float WAV (as produced by ffmpeg -c:a pcm_f32le). */
export function readWav(path) {
  const b = fs.readFileSync(path); let p = 12, C = 2, fmt = 3, bits = 32;
  while (p < b.length) { const id = b.toString('latin1', p, p + 4), sz = b.readUInt32LE(p + 4); if (id === 'fmt ') { fmt = b.readUInt16LE(p + 8); C = b.readUInt16LE(p + 10); bits = b.readUInt16LE(p + 22); } if (id === 'data') { const n = Math.floor(Math.min(sz, b.length - p - 8) / (C * bits / 8)), out = Array.from({ length: C }, () => new Float32Array(n)); for (let i = 0, o = p + 8; i < n; i++) for (let c = 0; c < C; c++, o += bits / 8) out[c][i] = bits === 32 ? b.readFloatLE(o) : bits === 24 ? b.readIntLE(o, 3) / 8388608 : b.readInt16LE(o) / 32768; return out; } p += 8 + sz + (sz & 1); }
  throw new Error('no data in ' + path + fmt);
}
