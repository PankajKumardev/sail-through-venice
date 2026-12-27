// "Acqua d'oro": an original barcarolle in D major, 6/8. Composition, harmony, voice-leading, performance.
// Notation "F#5:3" = pitch : eighths, "r" = rest. Flags after a second colon: g grace, t tremolo, p plain pluck, s slur.
import { RNG, clamp } from './dsp.mjs';

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const acc = (s) => (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);
const pcOf = (s) => (PC[s[0]] + acc(s) + 12) % 12;
export const midi = (s) => 12 * (+s.at(-1) + 1) + PC[s[0]] + acc(s);
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], m6: [0, 3, 7, 9], '7sus': [0, 5, 7, 10] };
export function chord(sym) {
  const [c, b] = sym.split('/'), k = c.match(/^([A-G][#b]?)(.*)$/), root = pcOf(k[1]), q = QUAL[k[2]];
  if (!q) throw new Error('unknown chord ' + sym);
  return { sym, root, pcs: q.map((i) => (root + i) % 12), bass: b ? pcOf(b) : root, third: (root + q[1]) % 12, seventh: q[3] != null ? (root + q[3]) % 12 : -1 };
}
const bassNote = (c, lo) => { let m = lo; while (m % 12 !== c.bass) m++; return m; };

/** Upper voices with minimal motion, complete harmony and no parallel fifths/octaves (Viterbi over all voicings). */
export function voiceLead(chords, ranges, bassLo = 36) {
  const cand = chords.map((c) => {
    const out = [];
    const rec = (i, a) => {
      if (i === ranges.length) {
        const s = new Set(a.map((m) => m % 12));
        if (!s.has(c.third) && c.bass !== c.third) return;
        if (c.seventh >= 0 && !s.has(c.seventh) && c.bass !== c.seventh) return;
        let p = 0; if (a.filter((m) => m % 12 === c.third).length > 1) p += 3; if (c.bass === c.third && s.has(c.third)) p += 3; if (s.size < Math.min(3, ranges.length)) p += 2.5;
        out.push({ a, p }); return;
      }
      for (let m = ranges[i][0]; m <= ranges[i][1]; m++) if (c.pcs.includes(m % 12) && (!i || (m > a[i - 1] && m - a[i - 1] <= 12))) rec(i + 1, [...a, m]);
    };
    rec(0, []); if (!out.length) throw new Error('no voicing for ' + c.sym); return out;
  });
  const mid = ranges.map((r) => (r[0] + r[1]) / 2);
  let cost = cand[0].map((v) => v.p + v.a.reduce((s, m, i) => s + Math.abs(m - mid[i]) * 0.3, 0)); const back = [];
  for (let k = 1; k < cand.length; k++) {
    const bk = [], b0 = bassNote(chords[k - 1], bassLo), b1 = bassNote(chords[k], bassLo);
    const next = cand[k].map((v) => {
      let best = 1e9, bi = 0; const B = [b1, ...v.a];
      cand[k - 1].forEach((u, j) => {
        const A = [b0, ...u.a]; let c = cost[j] + v.p;
        for (let i = 1; i < A.length; i++) {
          const d = Math.abs(B[i] - A[i]); c += (d > 4 ? d * 1.6 : d) + Math.abs(B[i] - mid[i - 1]) * 0.12;
          for (let h = 0; h < i; h++) { const x = (A[i] - A[h]) % 12, y = (B[i] - B[h]) % 12; if (x === y && (x === 7 || x === 0) && A[i] !== B[i] && Math.sign(B[i] - A[i]) === Math.sign(B[h] - A[h])) c += 9; }
        }
        if (c < best) { best = c; bi = j; }
      });
      bk.push(bi); return best;
    });
    cost = next; back.push(bk);
  }
  let i = cost.indexOf(Math.min(...cost)); const path = [i]; for (let k = back.length - 1; k >= 0; k--) { i = back[k][i]; path.unshift(i); }
  return path.map((j, k) => cand[k][j].a);
}

// ------------------------------------------------------------------ thematic material (one string per bar)
const A_CH = ['D', 'A/C#', 'G/B', 'A7', 'F#7/A#', 'Bm', 'E7/G#', 'A7', 'D', 'D7/C', 'G/B', 'Gm/Bb', 'D/A', 'Em7/G', 'A7', 'D'];
const A_MEL = [
  'F#5:3 A4:2 B4:1', 'C#5:3 D5:2 E5:1', 'G5:2 F#5:1 D5:3', 'E5:3 C#5:1 D5:1 E5:1',
  'F#5:3 A#4:2 C#5:1', 'D5:2 C#5:1 D5:1 E5:1 F#5:1', 'B5:3:g A5:2 G#5:1', 'A5:4 G5:1 E5:1',
  'F#5:3 A4:2 B4:1', 'C5:3 D5:2 F#5:1', 'G5:3 A5:2 B5:1', 'Bb5:3:g A5:2 G5:1',
  'F#5:4 E5:1 D5:1', 'E5:3 G5:2 B4:1', 'C#5:3 B4:1 C#5:1 E5:1', 'D5:6'];
const N6 = (mel) => mel.map((b, i) => (i === 13 ? 'Eb5:3 G5:2 Bb4:1' : b));
const N6c = (ch) => ch.map((c, i) => (i === 13 ? 'Eb/G' : c));
const A_CELLO = [
  'D4:2 C#4:1 D4:1 F#4:1 A4:1', 'E4:3 A3:3', 'B3:2 D4:1 G4:3', 'E4:2 D4:1 C#4:3',
  'C#4:1 E4:1 F#4:1 E4:3', 'D4:3 B3:3', 'G#3:1 B3:1 D4:1 E4:3', 'C#4:3 E4:1 D4:1 C#4:1',
  'D4:6', 'D4:1 C4:1 A3:1 F#3:3', 'G3:2 A3:1 B3:2 D4:1', 'D4:3 Bb3:2 G3:1',
  'A3:2 B3:1 A3:3', 'G3:3 B3:3', 'A3:3 G3:3', 'F#3:6'];
const cN6 = (l) => l.map((b, i) => (i === 13 ? 'G3:3 Bb3:3' : b));
const B_CH = ['Dm', 'Dm/C', 'Bbmaj7', 'F/A', 'Gm7', 'C7', 'Fmaj7', 'A7/E', 'Dm', 'D7/F#', 'Gm', 'Eb/G', 'Dm/A', 'E7/G#', 'A7sus', 'A7'];
const B_MEL = [
  'D5:4 E5:1 F5:1', 'A5:3 G5:2 F5:1', 'D5:4 C5:1 Bb4:1', 'C5:3 A4:3',
  'Bb4:1 D5:1 G5:1 F5:2 D5:1', 'E5:4 F5:1 G5:1', 'A5:3 F5:2 C5:1', 'C#5:6',
  'D5:4 E5:1 F5:1', 'A5:2 Bb5:1 C6:3', 'Bb5:3 A5:2 G5:1', 'G5:2 Bb5:1 Eb5:3',
  'D5:3 F5:2 D5:1', 'E5:2 D5:1 B4:3', 'A4:3 D5:2 E5:1', 'C#5:6'];
const B_CELLO2 = ['A3:6', 'F#3:3 A3:3', 'G3:3 Bb3:3', 'Bb3:3 G3:3', 'F3:3 A3:3', 'G#3:3 E3:3', 'D3:3 G3:3', 'E3:3 G3:3'];
const C_CH = ['G', 'B7/F#', 'Em', 'Em/D', 'C', 'Cm/Eb', 'G/D', 'A7'];
const C_MEL = ['D5:1 G5:1 B5:1 A5:2 G5:1', 'F#5:3 D#5:2 F#5:1', 'G5:2 F#5:1 E5:3', 'B4:1 E5:1 G5:1 F#5:2 E5:1', 'E5:1 G5:1 C6:1 B5:2 A5:1', 'G5:3 Eb5:2 C5:1', 'D5:3 B5:2 G5:1', 'A5:4 G5:1 E5:1'];

const at = (o, bar, lines) => lines.forEach((l, i) => { if (l) o[bar + i] = l; });
const fill = (n) => Array(n).fill(null);
const rep = (a, b, v) => { const o = {}; for (let i = a; i <= b; i++) o[i] = v; return o; };

// ------------------------------------------------------------------ pieces
/** 82 bars: intro 4, A 16, B 16 (minor), A' 16 (Neapolitan), C 8 (musette, G major), A'' 16, coda 6 -> loops. */
function theme() {
  const ch = ['D', 'Gm6/D', 'D', 'A7sus;A7', ...A_CH, ...B_CH, ...N6c(A_CH), ...C_CH, ...N6c(A_CH).slice(0, 15), 'Bbmaj7', 'Gm6/Bb', 'D/A', 'A7sus;A7', 'D', 'Gm/D', 'D'];
  const bpm = (b) => (b < 4 ? 50.5 : b < 20 ? 53.5 : b < 36 ? 51 : b < 52 ? 54.5 : b < 60 ? 56 : b < 72 ? 53 : b < 76 ? 49.5 : 48.5);
  const slow = { 3: 1.08, 11: 1.02, 19: 1.05, 27: 1.04, 34: 1.03, 35: 1.15, 51: 1.06, 58: 1.02, 59: 1.12, 73: 1.05, 74: 1.09, 75: 1.05, 77: 1.03, 78: 1.13, 81: 1.05 };
  const L = { mando: {}, mando2: {}, vln1: {}, vlnOct: {}, cello: {}, clar: {}, acc1: {}, acc2: {} };
  at(L.mando, 3, ['r:5 A4:1:p']); at(L.mando, 4, A_MEL);
  at(L.mando, 23, ['r:3 C5:1:p F5:1:p A5:1:p', 'Bb5:5:t r:1']); at(L.mando, 27, ['r:3 E5:1:p G5:1:p Bb5:1:p', 'A5:5:t r:1']); at(L.mando, 35, ['r:2 A4:1:p C#5:1:p E5:1:p G5:1:p']);
  at(L.mando, 36, N6(A_MEL)); at(L.mando2, 44, N6(A_MEL).slice(8)); at(L.mando2, 52, C_MEL); at(L.mando, 52, C_MEL);
  at(L.mando, 60, N6(A_MEL).slice(0, 15)); at(L.mando2, 60, A_MEL.slice(0, 13)); L.mando[75] = 'D5:6'; at(L.mando, 76, ['r:3 G5:2 E5:1', 'F#5:3 E5:2 D5:1', 'E5:3 C#5:2 E5:1', 'D5:6']);
  at(L.vln1, 28, B_MEL.slice(8)); at(L.vln1, 36, N6(A_MEL)); at(L.vln1, 60, N6(A_MEL).slice(0, 15)); L.vln1[75] = 'D5:6'; at(L.vln1, 76, ['D5:3 E5:3', 'D5:6', 'D5:3 C#5:3', 'D5:6']); at(L.vlnOct, 60, A_MEL.slice(0, 13));
  at(L.cello, 12, A_CELLO.slice(8)); at(L.cello, 20, B_MEL.slice(0, 8).map(down)); at(L.cello, 28, B_CELLO2); at(L.cello, 36, cN6(A_CELLO)); at(L.cello, 56, ['G3:3 C4:3', 'C4:3 G3:3', 'B3:3 D4:3', 'C#4:3 E4:3']); at(L.cello, 60, cN6(A_CELLO).slice(0, 15)); at(L.cello, 75, ['F3:3 A3:3', 'Bb3:3 E3:3', 'F#3:6', 'G3:6', 'F#3:3 A3:3', 'Bb3:3 G3:3', 'A3:6']);
  at(L.clar, 0, [null, 'r:3 Bb4:2 G4:1', 'A4:5 r:1']); at(L.clar, 28, B_MEL.slice(8).map(down)); at(L.clar, 52, C_MEL.map(down)); at(L.clar, 68, ['A4:6', 'A4:1 G4:1 F#4:1 D4:3', 'D4:3 G4:3', 'G4:3 D4:3', 'F#4:6', 'G4:3 Bb4:3', 'G4:6', 'F4:6']);
  at(L.acc1, 52, C_MEL); at(L.acc2, 52, C_MEL); at(L.acc1, 76, ['D5:6', 'D5:6', 'D5:3 C#5:3', 'D5:6', 'D5:6', 'D5:5 r:1']); at(L.acc2, 76, ['Bb4:6', 'A4:6', 'G4:6', 'F#4:6', 'G4:6', 'F#4:5 r:1']);
  const dyn = { all: [[0, 0.4], [3, 0.46], [4, 0.52], [10, 0.62], [12, 0.58], [15, 0.7], [18, 0.56], [20, 0.52], [26, 0.68], [28, 0.6], [31, 0.8], [33, 0.62], [35, 0.72], [36, 0.76], [42, 0.9], [44, 0.82], [47, 0.94], [49, 0.7], [51, 0.62], [52, 0.6], [57, 0.72], [59, 0.8], [60, 0.92], [66, 1], [68, 0.95], [71, 1], [72, 0.86], [73, 0.52], [75, 0.5], [78, 0.44], [81, 0.36], [82, 0.4]] };
  return build({ name: 'theme', ch, bpm, slow, L, dyn, loop: true, seed: 11,
    pads: [...bars(8, 11, 0.62), ...bars(12, 19, 0.78), ...bars(20, 35, 0.8), ...bars(36, 51, 0.92), ...bars(52, 59, 0.68), ...bars(60, 71, 1), ...bars(72, 78, 0.62), ...bars(79, 81, 0.4)],
    gtr: { ...rep(0, 19, 'a'), ...rep(20, 35, 'b'), ...rep(36, 51, 'c'), ...rep(52, 59, 'w'), ...rep(60, 72, 'c'), ...rep(73, 81, 'a') },
    bass: { ...rep(4, 19, 0.62), ...rep(20, 35, 0.6), ...rep(36, 51, 0.85), ...rep(52, 59, 0.8), ...rep(60, 72, 1), ...rep(73, 80, 0.55) },
    harp: { 0: 'up', 2: 'up', 7: 'glint', 11: 'glint', 19: 'up', 23: 'glint', 31: 'glint', 35: 'gliss', ...rep(36, 50, 'arp'), 51: 'up', 55: 'glint', 59: 'gliss', ...rep(60, 71, 'arp'), 73: 'up', 75: 'up', 79: 'up', 81: 'glint' }, timp: { 59: 'roll', 60: 'hit', 68: 'hit' } });
}
/** 44 bars: intro 4, A 16 (clarinet), B 8 (cello), A close 12 (mandolin, Neapolitan), coda 4 -> loops. */
function night() {
  const ch = ['D', 'Gm6/D', 'D', 'A7sus', ...A_CH, ...B_CH.slice(0, 8), ...N6c(A_CH).slice(4, 15), 'Bbmaj7', 'Gm6/Bb', 'D/A', 'A7sus;A7', 'D'];
  const L = { mando: {}, vln1: {}, cello: {}, clar: {}, acc1: {} };
  at(L.clar, 4, A_MEL.map(down)); at(L.clar, 28, ['C#4:6', 'D4:3 F#4:3', 'G#4:6', 'A4:3 G4:3', 'F#4:6', 'F#4:3 A4:3', 'G4:6', 'G4:3 D4:3', 'D4:6']);
  at(L.mando, 7, ['r:3 E5:1:p A5:1:p C#6:1:p']); at(L.mando, 11, ['r:3 C#6:1:p A5:1:p G5:1:p', 'F#5:6:p']); at(L.mando, 19, ['r:3 A5:1:p D6:1:p A5:1:p']); at(L.mando, 23, ['r:3 C5:1:p F5:1:p A5:1:p']); at(L.mando, 27, ['r:2 A4:1:p C#5:1:p E5:1:p G5:1:p']);
  at(L.mando, 28, N6(A_MEL).slice(4, 15)); at(L.mando, 39, ['D5:6:p', 'r:3 G5:2:p E5:1:p', 'F#5:3:p E5:2:p D5:1:p', 'E5:3:p C#5:2:p E5:1:p', 'D5:6:p']);
  at(L.cello, 12, A_CELLO.slice(8)); at(L.cello, 20, B_MEL.slice(0, 8).map(down)); at(L.cello, 32, ['D4:6', 'D4:1 C4:1 A3:1 F#3:3', 'G3:3 B3:3', 'D4:3 Bb3:3', 'A3:6', 'G3:3 Bb3:3', 'A3:3 G3:3', 'F3:3 A3:3', 'Bb3:3 G3:3', 'A3:6', 'G3:6', 'F#3:6']);
  at(L.vln1, 36, ['D5:6', 'Eb5:3 D5:3', 'C#5:6', 'D5:6', 'D5:3 E5:3', 'D5:6', 'D5:3 C#5:3', 'D5:6']);
  return build({ name: 'night', ch, bpm: (b) => (b < 4 ? 44 : b < 20 ? 46 : b < 28 ? 45 : b < 39 ? 46 : 43), slow: { 3: 1.08, 11: 1.03, 19: 1.07, 27: 1.1, 37: 1.05, 38: 1.08, 42: 1.1, 43: 1.06 }, L, loop: true, seed: 23, night: true,
    dyn: { all: [[0, 0.36], [4, 0.46], [10, 0.56], [12, 0.5], [15, 0.6], [19, 0.44], [20, 0.48], [26, 0.6], [28, 0.5], [35, 0.62], [38, 0.46], [43, 0.34], [44, 0.36]] },
    pads: [...bars(4, 19, 0.5), ...bars(20, 27, 0.6), ...bars(28, 39, 0.62), ...bars(40, 43, 0.45)], gtr: { ...rep(4, 19, 'n'), ...rep(20, 27, 'b'), ...rep(28, 42, 'n') }, bass: rep(4, 42, 0.42),
    harp: { 0: 'slow', 1: 'slow', 2: 'slow', 3: 'slow', 7: 'glint', 11: 'glint', 19: 'up', ...rep(20, 27, 'slow'), 31: 'glint', 35: 'up', 39: 'up', 40: 'slow', 41: 'slow', 42: 'slow', 43: 'up' }, timp: {} });
}
/** 41.0 s film cue with every bar placed on an exact time. */
export const SHOW_T = [0.4, 2.62, 4.82, 7.0, 9.17, 11.33, 13.5, 15.67, 17.83, 20.0, 22.0, 24.0, 26.2, 28.4, 30.62, 32.9, 35.2, 37.6, 41.0];
function showcase() {
  const ch = ['D', 'A/C#', 'G/B', 'A7sus;A7', 'F#7/A#', 'Bm', 'E7/G#', 'A7', 'D/F#', 'Gm/Bb', 'A7sus;A7', 'D', 'D7/C', 'G/B', 'Gm/Bb', 'D/A', 'Eb/G;A7', 'D'];
  const L = { mando: {}, mando2: {}, vln1: {}, vlnOct: {}, cello: {}, clar: {} };
  const front = [...A_MEL.slice(0, 8), 'F#5:3 A5:2 B5:1', 'Bb5:3 A5:2 G5:1', 'E5:1 F#5:1 G5:1 A5:1 C#6:1 E6:1'], peak = A_MEL.slice(8, 12);
  at(L.mando, 0, front); at(L.mando, 11, [...peak, 'F#5:4 E5:1 D5:1', 'G5:2 Eb5:1 C#5:2 E5:1', 'D5:6:p']); at(L.mando2, 8, ['F#5:3 A5:2 B5:1', 'Bb5:3 A5:2 G5:1', null, ...peak]);
  at(L.vln1, 4, front.slice(4)); at(L.vln1, 11, [...peak, 'F#5:6', 'G5:2 Eb5:1 C#5:3', 'D5:5 r:1']); at(L.vlnOct, 9, ['Bb5:3 A5:2 G5:1', 'E5:1 F#5:1 G5:1 A5:1 C#6:1 E6:1', ...peak]);
  L.vln1[10] = 'E5:3 A5:3';
  at(L.cello, 3, ['E3:3 A3:3', 'C#4:1 E4:1 F#4:1 E4:3', 'D4:3 B3:3', 'G#3:1 B3:1 D4:1 E4:3', 'C#4:3 E4:1 D4:1 C#4:1', 'A3:3 D4:3', 'D4:3 G4:3', 'E4:3 A3:3', 'D4:2 C#4:1 D4:1 F#4:1 A4:1', 'A4:3 F#4:3', 'D4:2 G4:1 B4:3', 'Bb4:3 G4:3', 'F#4:3 A3:3', 'Bb3:3 G3:3', 'F#3:5 r:1']);
  at(L.clar, 3, ['r:3 E4:3', 'F#4:6', 'F#4:3 D4:3', null, null, null, null, null, 'A4:6', 'A4:3 D5:3', 'D5:6', 'D5:3 Bb4:3', 'A4:6']);
  return build({ name: 'showcase', ch, times: SHOW_T, slow: {}, L, seed: 37, end: 41,
    dyn: { all: [[0, 0.5], [3, 0.55], [5, 0.66], [7, 0.8], [9, 0.8], [10, 0.86], [10.9, 1], [11, 1.06], [13, 1.12], [14.6, 1], [15, 0.6], [16, 0.52], [17, 0.46], [17.35, 0.36], [18, 0.02]] },
    pads: [...bars(3, 3, 0.8), ...bars(4, 10, 1), ...bars(11, 14, 1.12), ...bars(15, 17, 0.85)], gtr: { ...rep(0, 4, 'a'), ...rep(5, 14, 'c'), 15: 'a', 16: 'a', 17: 'roll' }, bass: { ...rep(3, 10, 0.75), ...rep(11, 14, 1.05), 15: 0.6, 16: 0.55, 17: 0.6 },
    harp: { 0: 'up', 3: 'up', 7: 'glint', ...rep(8, 9, 'arp'), 10: 'gliss', ...rep(11, 14, 'arp'), 15: 'up', 17: 'up' }, timp: { 10: 'roll', 11: 'hit', 13: 'hit' } });
}
export const PIECES = { theme, night, showcase };
export const cues = () => {
  const p = showcase(), label = ['mandolin enters', 'second gesture', 'strings bloom', 'B minor turn, violins sing', 'half cadence, line opens', 'harmony darkens, build begins', 'CLIMAX: full theme', 'climax peak (G major)', 'hush: mandolin returns', 'final D major chord, ring-out'], b = [0, 1, 3, 5, 7, 9, 11, 13, 15, 17], s = [0.5, 0.4, 0.75, 0.6, 0.65, 0.7, 1, 0.9, 0.7, 0.85];
  return { duration: 41, sampleRate: 48000, key: 'D major', metre: '6/8', cues: b.map((k, i) => ({ t: SHOW_T[k], strength: s[i], label: label[i] })), sections: [{ name: 'intimate', from: 0, to: 7 }, { name: 'bloom', from: 7, to: 20 }, { name: 'build', from: 20, to: 24 }, { name: 'climax', from: 24, to: 32.9 }, { name: 'cadence', from: 32.9, to: 37.6 }, { name: 'ring-out', from: 37.6, to: 41 }], downbeats: SHOW_T.slice(0, 18), beats: SHOW_T.slice(0, 17).flatMap((_, i) => [p.T(i, 0), p.T(i, 3)]).map((x) => +x.toFixed(3)) };
};

function bars(a, b, v) { const o = []; for (let i = a; i <= b; i++) o.push([i, v]); return o; }
function down(l) { return l.replace(/([A-G][#b]?)(\d)/g, (_, n, o) => n + (o - 1)); }

// ------------------------------------------------------------------ performance: score -> timed events
function build(P) {
  const rng = new RNG(P.seed), nb = P.ch.length, H = P.ch.map((c) => c.split(';').map(chord)), lilt = [1.055, 0.975, 0.955, 1.04, 0.985, 0.99];
  // tempo map: section tempo x phrase breathing x written ritards
  const br = [1.02, 0.985, 0.975, 0.995, 0.985, 0.97, 0.985, 1.035], tb = [P.times ? P.times[0] : 0];
  if (P.times) for (let i = 1; i <= nb; i++) tb[i] = P.times[i]; else for (let b = 0; b < nb; b++) tb[b + 1] = tb[b] + 120 / P.bpm(b) * br[(b + 4) % 8] * (P.slow[b] || 1) * (1 + rng.n() * 0.004);
  const cum = [0]; lilt.forEach((x) => cum.push(cum.at(-1) + x / 6)); const tot = cum[6];
  const T = (b, e) => { b += Math.floor(e / 6); e = ((e % 6) + 6) % 6; const k = Math.floor(e), f = (cum[k] + (e - k) * (cum[k + 1] - cum[k])) / tot; if (b >= nb) return tb[nb] + (b - nb + f) * 2.4; return tb[b] + f * (tb[b + 1] - tb[b]); };
  const curve = (pts) => (t) => { let b = 0; while (b < nb - 1 && t >= tb[b + 1]) b++; const x = b + clamp((t - tb[b]) / (tb[b + 1] - tb[b]), 0, 1); for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, u] = pts[i - 1], [c, v] = pts[i]; return u + (v - u) * clamp((x - a) / (c - a), 0, 1); } return pts.at(-1)[1]; };
  const dyn = curve(P.dyn.all), beatW = [1, 0.8, 0.84, 0.93, 0.79, 0.86], parts = {}, meta = { bars: tb, T, nb };

  const line = (rows, seed, late = 0) => {
    const r = new RNG(P.seed * 100 + seed), out = [];
    for (const [bs, s] of Object.entries(rows)) { const b = +bs; let e = 0; for (const tok of s.trim().split(/\s+/)) { const [n, d, fl = ''] = tok.split(':'), dd = +d; if (n !== 'r') { const m = midi(n), t0 = T(b, e), t1 = T(b, e + dd), arc = 0.9 + 0.12 * Math.sin(Math.PI * (((b % 4) + e / 6) / 4)); out.push({ t: Math.max(0, t0 + late + r.n() * 0.007), d: t1 - t0, m, e, eighths: dd, bar: b, fl, v: arc * (0.93 + 0.07 * beatW[Math.floor(e)]) * (0.94 + clamp((m - 74) * 0.008, -0.1, 0.12)) * (1 + r.n() * 0.03) }); } e += dd; } if (Math.abs(e - 6) > 1e-6) throw new Error(`${P.name} bar ${b} has ${e} eighths: ${s}`); }
    return out.sort((a, b) => a.t - b.t);
  };
  const chordAt = (b, e) => (H[b].length > 1 && e >= 3 ? H[b][1] : H[b][0]);
  const below = (n) => { const c = chordAt(n.bar, n.e), min = /^(Gm|Eb|Bb|Dm|Cm|F|C7)/.test(c.sym), sc = min ? [2, 4, 5, 7, 9, 10, 0] : c.sym.startsWith('B7') ? [4, 6, 7, 9, 11, 1, 3] : [2, 4, 6, 7, 9, 11, 1], on = c.pcs.includes(n.m % 12); for (const s of [[3, 4], [8, 9], [5, 7]]) for (const i of s) if (on ? c.pcs.includes((n.m - i + 120) % 12) : sc.includes((n.m - i + 120) % 12)) return n.m - i; return n.m - 12; };

  const mel = P.L.mando ? line(P.L.mando, 1) : []; parts.mando = mel;
  if (P.L.mando2) parts.mando2 = line(P.L.mando2, 2, 0.011).map((n) => ({ ...n, m: below(n), v: n.v * 0.9 }));
  for (const k of ['vln1', 'cello', 'clar', 'acc1']) if (P.L[k]) parts[k] = line(P.L[k], 10 + k.length + k.charCodeAt(0), k === 'vln1' ? -0.03 : k === 'cello' ? -0.015 : 0);
  if (P.L.vlnOct) parts.vlnOct = line(P.L.vlnOct, 31, -0.03).map((n) => ({ ...n, m: n.m + 12 }));
  if (P.L.acc2) parts.acc2 = line(P.L.acc2, 41).map((n) => (n.bar >= 76 ? n : { ...n, m: below(n) }));

  // sustained strings: each voice is a continuous, voice-led line
  const segs = []; P.ch.forEach((_, b) => H[b].forEach((c, i) => segs.push({ b, c, e0: i * 3, e1: H[b].length > 1 ? (i + 1) * 3 : 6 })));
  const pv = new Map(P.pads), vs = voiceLead(segs.map((s) => s.c), [[52, 64], [57, 69], [62, 74]], 36); parts.vla = []; parts.vln2 = []; parts.vln3 = []; parts.vc = [];
  segs.forEach((s, i) => { const g = pv.get(s.b); if (!g) return; const t = T(s.b, s.e0) - 0.05, d = T(s.b, s.e1) - T(s.b, s.e0);
    [['vla', 0], ['vln2', 1], ['vln3', 2]].forEach(([k, j]) => { const last = parts[k].at(-1), m = vs[i][j]; if (last && last.m === m && Math.abs(last.t + last.d - t) < 0.06 && last.n < 2) { last.d += d; last.n++; } else parts[k].push({ t: Math.max(0, t + j * 0.008), d, m, v: g * 0.8, n: 1, slur: true }); });
    parts.vc.push({ t: Math.max(0, t - 0.01), d, m: bassNote(s.c, 38), v: g * 0.85, slur: true }); });

  // guitar: classical right-hand patterns, thumb slightly early and heavier
  const gs = voiceLead(segs.map((s) => s.c), [[55, 64], [59, 69], [64, 74]], 40), pat = { a: [0, 1, 2, 3, 2, 1], c: [0, 2, 3, 1, 3, 2], b: [0, 1, 2, 0.5, 3, 2], w: [0, 9, 9, 0.5, 9, 9], n: [0, 1, 2, 3, -1, 2] }; parts.gtr = []; const gr = new RNG(P.seed + 71);
  segs.forEach((s, i) => { const p = P.gtr[s.b]; if (!p) return; const bn = bassNote(s.c, 40), v = [bn, ...gs[i]], fifth = s.c.pcs[2] != null ? (() => { let m = bn + 3; while (m % 12 !== s.c.pcs[2] && m % 12 !== s.c.root) m++; return m; })() : bn; const put = (m, e, a, d, off = 0) => { const t = T(s.b, e) + gr.n() * 0.006 + off; parts.gtr.push({ t: Math.max(0, t), d: T(s.b, Math.min(e + d, 6.4)) - T(s.b, e), m, v: clamp(a * dyn(T(s.b, e)) * (1 + gr.n() * 0.07), 0.05, 1) }); };
    if (p === 'roll') { [bn, bn + 12 > 58 ? bn + 7 : bn + 12, ...gs[i]].forEach((m, k) => put(m, 0, 0.75 - k * 0.04, 6, k * 0.045)); return; }
    for (let e = s.e0; e < s.e1; e++) { const k = pat[p][e - s.e0 === 0 && s.e0 === 3 ? 0 : e]; if (k === -1) continue; if (k === 9) { gs[i].forEach((m, j) => put(m, e, 0.46 * beatW[e], 0.8, j * 0.009)); continue; } const m = k === 0 ? bn : k === 0.5 ? fifth : v[k]; put(m, e, (k < 1 ? 0.92 : 0.66) * beatW[e], k < 1 ? 5.5 : 2.6, k < 1 ? -0.008 : 0); } });

  // contrabass pizzicato
  parts.bass = []; const br2 = new RNG(P.seed + 81); segs.forEach((s) => { const g = P.bass[s.b]; if (!g) return; const m = bassNote(s.c, 28); parts.bass.push({ t: T(s.b, s.e0) + br2.n() * 0.007, d: (T(s.b, s.e1) - T(s.b, s.e0)) * 0.72, m, v: g * (0.9 + br2.n() * 0.05) * 0.9 }); if (!P.night && s.e1 - s.e0 === 6 && g > 0.7 && s.b % 2) { let f = m + 5; while (!s.c.pcs.includes(f % 12)) f++; parts.bass.push({ t: T(s.b, 4.98) + br2.n() * 0.008, d: 0.32, m: f, v: g * 0.5 }); } });

  // harp
  parts.harp = []; const hr = new RNG(P.seed + 91), hp = (t, m, v, d = 2.2) => parts.harp.push({ t: Math.max(0, t + hr.n() * 0.005), d, m, v: clamp(v * (0.55 + 0.45 * dyn(t)) * (1 + hr.n() * 0.06), 0.04, 1) });
  for (const [bs, k] of Object.entries(P.harp)) { const b = +bs, c = H[b][0], c2 = H[b].at(-1), tones = (lo, n, q = c) => { const o = []; for (let m = lo; o.length < n; m++) if (q.pcs.includes(m % 12)) o.push(m); return o; };
    if (k === 'up') tones(50, 7).forEach((m, i) => hp(T(b, 0) + i * 0.085 + i * i * 0.004, m, 0.62 - i * 0.03, 3));
    else if (k === 'glint') tones(78, 4, c2).forEach((m, i) => hp(T(b, 3.5 + i * 0.5), m, 0.62 - i * 0.05, 2.4));
    else if (k === 'slow') { const t = tones(50, 6); [0, 2, 3, 4, 5, 4].forEach((j, e) => hp(T(b, e), t[j], e ? 0.42 : 0.6, 3)); }
    else if (k === 'arp') { const t = tones(57 + (b % 2) * 3, 8); [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 2].forEach((j, i) => hp(T(b, i / 2), t[j], (i % 6 ? 0.32 : 0.5) * (0.85 + 0.15 * (j / 7)), 1.6)); }
    else { const sc = [1, 2, 4, 6, 7, 9, 11], o = []; for (let m = 52; o.length < 24; m++) if (sc.includes(m % 12)) o.push(m); const t0 = T(b, 2.6), t1 = T(b, 6) - 0.03; o.forEach((m, i) => hp(t0 + (t1 - t0) * Math.pow(i / 23, 0.86), m, 0.24 + 0.3 * (i / 23), 0.8)); } }

  // timpani: a felt roll into the climax
  parts.timp = []; for (const [bs, k] of Object.entries(P.timp)) { const b = +bs; if (k === 'hit') parts.timp.push({ t: T(b, 0), m: 38, v: 0.8 }); else { const r = new RNG(5 + b); let t = T(b, 1); const t1 = T(b, 6) - 0.05; while (t < t1) { const x = (t - T(b, 1)) / (t1 - T(b, 1)); parts.timp.push({ t, m: 33, v: (0.06 + 0.42 * x * x) * (1 + r.n() * 0.1) }); t += 0.078 + r.n() * 0.004; } } }
  return { ...P, parts, dynAt: dyn, ...meta, length: P.end ?? tb[nb], H, segs, voicings: vs };
}
