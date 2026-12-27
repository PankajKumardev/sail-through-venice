// node tools/audio/render_music.mjs [theme night showcase] [--stems dir] [--out dir]
// Renders the score to 48 kHz stereo. One worker per instrument, then room, mix and master.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { SR, TAU, RNG, Biquad, addTo, clamp, convolve, db, eq, glue, limiter, lufs, mixMono, mtof, roomIR, rolled, stereo, todb, truePeak, wrap, writeWav } from './dsp.mjs';
import { BODIES, OPEN_COURSES, mandolinNote, playLine, singlePluck } from './instruments.mjs';
import { PIECES, cues } from './score.mjs';

const TAIL = 7;
/** Stem: source part, instrument, target loudness (LUFS before master), pan, room send (dB), EQ. */
const STEMS = {
  mando: { kind: 'mandolin', lu: -20.5, pan: -0.1, send: -9.5, eq: [['hp', 170, 0.7], ['hs', 2600, 0.6, 4]] },
  mando2: { kind: 'mandolin', lu: -26.5, pan: 0.34, send: -8, eq: [['hp', 180, 0.7], ['hs', 2600, 0.6, 2]] },
  gtr: { kind: 'guitar', lu: -26, pan: 0.2, send: -11, eq: [['hp', 75, 0.7], ['pk', 220, 1, -2], ['hs', 850, 0.55, 11]] },
  harp: { kind: 'harp', lu: -30, pan: -0.42, send: -6.5, eq: [['hp', 110, 0.7], ['hs', 1000, 0.55, 10]] },
  bass: { kind: 'bass', lu: -26.5, pan: 0.04, send: -17, eq: [['hp', 34, 0.7], ['hs', 210, 0.6, 9]] },
  vln1: { voice: 'violins', body: 'violins', lu: -22.5, pan: -0.32, send: -7.5, eq: [['hp', 170, 0.7], ['pk', 2700, 0.9, -2]] },
  vlnOct: { voice: 'violins', body: 'violins', lu: -30, pan: -0.36, send: -6, mute: 0.3, eq: [['hp', 300, 0.7], ['hs', 5000, 0.7, -2]] },
  vln2: { voice: 'violins', body: 'violins', lu: -28, pan: -0.16, send: -7, mute: 0.35, eq: [['hp', 170, 0.7], ['hs', 5000, 0.7, -2]] },
  vln3: { voice: 'violins', body: 'violins', lu: -28.5, pan: -0.38, send: -7, mute: 0.4, eq: [['hp', 170, 0.7], ['hs', 5000, 0.7, -2]] },
  vla: { voice: 'violas', body: 'violas', lu: -27.5, pan: 0.2, send: -7, mute: 0.2, eq: [['hp', 120, 0.7], ['hs', 4500, 0.7, -4]] },
  vc: { voice: 'cellos', body: 'cello', lu: -28, pan: 0.36, send: -8.5, mute: 0.2, eq: [['hp', 55, 0.7], ['pk', 200, 1, -1.5], ['hs', 4000, 0.7, -4]] },
  cello: { voice: 'cello', body: 'cello', lu: -23, pan: 0.17, send: -9, eq: [['hp', 60, 0.7], ['pk', 260, 1, -1.5]] },
  clar: { voice: 'clarinet', body: 'clarinet', lu: -25.5, pan: -0.22, send: -8.5, eq: [['hp', 110, 0.7]] },
  acc1: { voice: 'accordion', body: 'accordion', lu: -30, pan: 0.42, send: -9, eq: [['hp', 160, 0.7], ['pk', 2400, 0.9, -2], ['hs', 4500, 0.7, -5]] },
  acc2: { voice: 'accordion', body: 'accordion', lu: -32.5, pan: 0.46, send: -9, eq: [['hp', 160, 0.7], ['hs', 4500, 0.7, -5]] },
  timp: { kind: 'timp', lu: -27.5, pan: 0.1, send: -8, eq: [['hp', 45, 0.7]] },
};
/** Per-piece loudness offsets. */
const MIX = {
  theme: {}, showcase: { mando: 0.5, vln1: 1, vlnOct: 1.5, timp: 1.5, cello: 0.5, vla: 1.5, vln2: 1.5, vln3: 1.5, vc: 1 },
  night: { mando: -3, clar: 3, harp: 3.5, cello: 0.5, gtr: -1.5, vla: -1, vln2: -1.5, vln3: -2, vc: -1, vln1: -4, bass: -1 },
};
const ROOM = { bands: [[125, 2.5, 0.75], [250, 2.6, 0.95], [500, 2.45, 1], [1000, 2.2, 0.9], [2000, 1.85, 0.68], [4000, 1.3, 0.4], [8000, 0.75, 0.16]], len: 3.6, pre: 0.016, early: 18, earlySpan: 0.09, earlyGain: 0.42, build: 0.035, width: 1 };

export function renderStem(piece, name) {
  const P = PIECES[piece](), S = STEMS[name], notes = P.parts[name] || [], N = Math.ceil((P.length + TAIL) * SR), out = stereo(N); if (!notes.length) return out;
  const rng = new RNG(P.seed * 7 + name.length * 131 + name.charCodeAt(0)), dyn = P.dynAt;
  if (S.voice) playLine(out, notes, S.voice, P.seed * 3 + name.charCodeAt(name.length - 1) + name.length, { dyn, mute: (S.mute || 0) + (P.night ? 0.3 : 0), depth: P.night ? 0.8 : 1 });
  else if (S.kind === 'mandolin') notes.forEach((n, i) => {
    const nx = notes[i + 1], course = (m) => OPEN_COURSES.filter((o) => o <= m).length, lv = dyn(n.t + n.d * 0.3), gapless = nx && nx.t - n.t - n.d < 0.05;
    const trem = !n.fl.includes('p') && (n.fl.includes('t') || n.eighths >= 3 || (n.eighths >= 2 && lv > 0.86)), hi = 1 + Math.max(0, n.m - 76) * 0.045, soft = clamp((P.night ? 0.75 : 0.42) - lv * 0.3 + (name === 'mando2' ? 0.15 : 0), 0, 1);
    const ring = nx && gapless && course(nx.m) === course(n.m) ? 0.05 : n.fl.includes('p') || !gapless ? 0.55 : 0.2;
    const put = (y, t) => { mixMono(out, y[0], t, 1, -0.16); mixMono(out, y[1], t, 1, 0.16); };
    if (n.fl.includes('g')) put(mandolinNote(rng, { m: n.m + (([2, 7, 9, 4, 0].includes(n.m % 12)) ? 2 : 1), dur: 0.055, v: n.v * lv * 0.5 * hi, ring: 0.04, soft }), Math.max(0, n.t - 0.06));
    put(mandolinNote(rng, { m: n.m, dur: n.d, v: n.v * lv * hi * (trem ? 0.8 : 1), trem, ring, soft, rate: P.night ? 11.4 : 12.3 + 1.1 * lv, swell: (x) => (0.7 + 0.32 * Math.sin(Math.PI * Math.pow(Math.min(1, x), 0.85))) * dyn(n.t + x * n.d) / Math.max(0.05, lv) }), n.t);
  });
  else if (S.kind === 'timp') for (const n of notes) { const L = Math.round(1.8 * SR), y = new Float32Array(L), f = mtof(n.m); for (const [r, a, t] of [[1, 1, 1.1], [1.5, 0.6, 0.8], [1.98, 0.32, 0.6], [2.44, 0.2, 0.45], [2.9, 0.1, 0.3]]) { const k = Math.exp(-6.91 / (t * SR)); let e = a * n.v; for (let i = 0; i < L; i++) { y[i] += e * Math.sin(TAU * f * r * i / SR) * Math.min(1, i / 180); e *= k; } } const lp = new Biquad('lp', 500, 0.6); for (let i = 0; i < 1500; i++) y[i] += lp.t(rng.n() * Math.exp(-i / 300)) * 0.4 * n.v; mixMono(out, y, n.t); }
  else for (const n of notes) { const hi = 1 + Math.max(0, n.m - 74) * 0.05; mixMono(out, singlePluck(rng, S.kind, { m: n.m, dur: n.d, v: clamp(n.v, 0, 1.1), ring: S.kind === 'harp' ? 0.9 : S.kind === 'bass' ? 0.12 : 0.3, bright: P.night ? -0.4 : (dyn(n.t) - 0.6) * 0.5 }), n.t, hi, S.kind === 'harp' ? clamp((n.m - 66) * 0.012, -0.25, 0.25) : 0); }
  const body = BODIES[S.body || S.kind]?.(); if (body) for (let c = 0; c < 2; c++) out[c] = convolve(out[c], body[c]).subarray(0, N);
  return eq(out, S.eq);
}

async function renderAll(piece) {
  const P = PIECES[piece](), names = Object.keys(STEMS).filter((k) => P.parts[k]?.length), stems = {}; let next = 0; const self = fileURLToPath(import.meta.url);
  await Promise.all(Array.from({ length: Math.min(names.length, os.cpus().length - 1) }, () => new Promise((ok, no) => { const w = new Worker(self); const go = () => { if (next >= names.length) { w.terminate(); ok(); } else w.postMessage([piece, names[next++]]); }; w.on('message', ([n, b]) => { stems[n] = b; go(); }); w.on('error', no); go(); })));
  return { P, stems };
}

export function mixdown(piece, P, stems, { log = true } = {}) {
  const N = Math.ceil((P.length + TAIL) * SR), len = Math.round(P.length * SR), dry = stereo(N), wet = stereo(N), rep = [];
  for (const [k, s] of Object.entries(stems)) {
    const S = STEMS[k], L = lufs(s), g = db(S.lu + (MIX[piece][k] || 0) - L), a = (S.pan + 1) * Math.PI / 4, gl = Math.cos(a) * 1.4142 * g, gr = Math.sin(a) * 1.4142 * g, w = db(S.send + (P.night ? 1.5 : 0)); s.gain = [gl, gr, w];
    for (let c = 0; c < 2; c++) { const d = dry[c], q = wet[c], x = s[c], m = c ? gr : gl; for (let i = 0; i < N; i++) { const v = x[i] * m; d[i] += v; q[i] += v * w; } }
    rep.push(`${k} ${todb(g).toFixed(1)}`);
  }
  if (log) console.log(`[${piece}] stem gains dB: ${rep.join(', ')}`);
  const ir = roomIR(ROOM); eq(wet, [['hp', 140, 0.7], ['lp', 9000, 0.7]]);
  let mix = [0, 1].map((c) => { const y = convolve(wet[c], ir[c]), o = new Float32Array(N + ir[c].length); o.set(dry[c]); for (let i = 0; i < y.length && i < o.length; i++) o[i] += y[i]; return o; });
  mix = P.loop ? wrap(mix, len) : mix.map((c) => c.slice(0, len));
  // master: process a loop twice around and keep the second lap, so every state variable is already settled at the seam
  const lap = P.loop ? 2 : 1, M = mix.map((c) => { const o = new Float32Array(len * lap); for (let i = 0; i < lap; i++) o.set(c, i * len); return o; });
  eq(M, [['hp', 28, 0.7], ['ls', 130, 0.7, 0.8], ['pk', 330, 0.8, -1.2], ['hs', 3600, 0.6, piece === 'showcase' ? 1.5 : 2.8]]);
  const pre = db(-18 - lufs(M)); for (const c of M) for (let i = 0; i < c.length; i++) c[i] *= pre;
  const gr = glue(M, { thr: -17, ratio: piece === 'night' ? 1.35 : 1.6 }), target = piece === 'night' ? -19 : -16; let red = 0;
  for (let k = 0; k < 3; k++) { const g = db(target - lufs(M)); for (const c of M) for (let i = 0; i < c.length; i++) c[i] *= g; red = Math.min(red, limiter(M, db(-1.6))); }
  const out = M.map((c) => c.slice(len * (lap - 1)));
  if (!P.loop) { const a = Math.round(39.4 * SR); for (const c of out) for (let i = a; i < len; i++) { const x = (i - a) / (len - a); c[i] *= Math.pow(Math.cos(x * Math.PI / 2), 1.5); } }
  if (log) console.log(`[${piece}] ${P.length.toFixed(3)} s, ${lufs(out).toFixed(2)} LUFS, true peak ${todb(truePeak(out)).toFixed(2)} dBTP, glue ${gr.toFixed(1)} dB, limiter ${red.toFixed(1)} dB`);
  return out;
}

export const PRE = Math.round(0.15 * SR), POST = Math.round(0.45 * SR);
export function encode(ch, file, kbps, { loop = false } = {}) {
  const tmp = path.join(os.tmpdir(), `sv_${path.basename(file)}_${process.pid}.wav`); writeWav(tmp, loop ? rolled(ch, PRE, POST) : ch, 24);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-c:a', 'aac_at', '-aac_at_mode', 'cvbr', '-b:a', kbps + 'k', '-movflags', '+faststart', '-map_metadata', '-1', file]); fs.unlinkSync(tmp);
}
/** Loop table read by the runtime: play [start, start+length) of the decoded buffer. */
export function manifest(file, entries) { let m = {}; try { m = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first run */ } Object.assign(m, entries); fs.writeFileSync(file, JSON.stringify(m, null, 1) + '\n'); }

if (!isMainThread) parentPort.on('message', ([p, n]) => { const s = renderStem(p, n); parentPort.postMessage([n, s], s.map((c) => c.buffer)); });
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = (k) => { const i = a.indexOf('--' + k); return i < 0 ? null : a[i + 1]; }, root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = opt('out') || path.join(root, 'public/audio'), sd = opt('stems'); fs.mkdirSync(out, { recursive: true }); if (sd) fs.mkdirSync(sd, { recursive: true });
  const list = a.filter((x) => PIECES[x]);
  for (const piece of list.length ? list : Object.keys(PIECES)) {
    const t0 = Date.now(), { P, stems } = await renderAll(piece), mix = mixdown(piece, P, stems);
    if (sd) { for (const [k, s] of Object.entries(stems)) writeWav(path.join(sd, `${piece}_${k}.wav`), s.map((c, i) => c.map((v) => v * s.gain[i])), 24); writeWav(path.join(sd, `${piece}.wav`), mix, 24); fs.writeFileSync(path.join(sd, `${piece}.json`), JSON.stringify({ bars: P.bars, length: P.length, parts: P.parts, chords: P.ch })); }
    if (piece === 'showcase') { writeWav(path.join(out, 'showcase.wav'), mix, 24); fs.writeFileSync(path.join(root, 'tools/audio/showcase_cues.json'), JSON.stringify(cues(), null, 1) + '\n'); }
    else { encode(mix, path.join(out, piece + '.m4a'), piece === 'theme' ? 176 : 144, { loop: true }); manifest(path.join(out, 'manifest.json'), { [piece]: { start: PRE / SR, length: mix[0].length / SR } }); }
    console.log(`[${piece}] done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
}
