// The gondolier: skeleton, Venetian standing stroke, and an implicit-surface body sculpted in his mid-stroke pose
// (so skinning only ever bends joints by small angles). DOM-free. Everything is in boat space.
import { Geo, MAT, TAU } from '../core/kit.js';
import { add, sub, mul, mad, dot, cross, norm, len, mix, mix3, clamp, smooth, hue, Sculpt, putMesh, bandMesh, keep, wrapGrid, curve, sample } from './model_util.js';
import { crutch, OAR, STAGE } from './model_gondola.js';

export const B = { pelvis: 0, abdomen: 1, chest: 2, neck: 3, head: 4, uaL: 5, faL: 6, haL: 7, uaR: 8, faR: 9, haR: 10, thL: 11, shL: 12, ftL: 13, thR: 14, shR: 15, ftR: 16 };
export const BONES = 17;
const FY = STAGE.y - .003, P0 = crutch(), UA = .300, FA = .270, HAND = .078, TH = .445, SH = .430, ANK = .085, GR = [.68, 1.11]; // grip distances inboard of the crutch: right, left
const rx = (t) => [[1, 0, 0], [0, Math.cos(t), Math.sin(t)], [0, -Math.sin(t), Math.cos(t)]], ry = (t) => [[Math.cos(t), 0, -Math.sin(t)], [0, 1, 0], [Math.sin(t), 0, Math.cos(t)]], rz = (t) => [[Math.cos(t), Math.sin(t), 0], [-Math.sin(t), Math.cos(t), 0], [0, 0, 1]];
const ap = (m, v) => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]];
const mm = (a, b) => [ap(a, b[0]), ap(a, b[1]), ap(a, b[2])];
const eul = (yaw, pitch, roll) => mm(mm(ry(yaw), rx(pitch)), rz(roll));
export const at = (b, x, y, z) => add(b.o, ap(b.m, [x, y, z]));
const limb = (a, b, bend) => { const y = norm(sub(b, a)), x = norm(cross(y, bend)), z = cross(x, y); return { o: a, m: [x, y, z] }; }; // y runs down the bone, z toward the bend
const ik = (a, c, l1, l2, pole) => { const d = sub(c, a), D = Math.min(len(d), (l1 + l2) * .9995), n = norm(d), k = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), p = norm(mad(pole, n, -dot(pole, n))); return { j: mad(mad(a, n, k), p, h), e: mad(a, n, D), p }; };
const soft = (x, k = .02) => (x > k ? x - k * .5 : x < 0 ? 0 : x * x / (2 * k)); // C1 max(0,x)

/** Oar attitude for a phase. alpha: sweep (+ = handle toward the bow), beta: dip, roll: feather (0 = blade upright and biting). */
export function oarPose(ph, { power = 1, steer = 0, duck = 0, t = 0 } = {}) {
  const s = Math.sin(ph), k = Math.tanh(2.3 * s) / Math.tanh(2.3), dr = .5 - .5 * Math.cos(ph - .10 * Math.sin(ph)), A = power;
  const stal = Math.max(0, steer) * .5; // a right turn keeps the blade buried on the return and pries with it (stalir)
  let al = mix(.10 + .012 * Math.sin(t * .7), mix(-.27, .56, dr), A) - .10 * steer * (1 - .5 * A), be = mix(.437 + .006 * Math.sin(t * .9), .437 + .086 * (k < 0 ? k * (1 - stal) : k), A), ro = mix(.55, 1.22 * (.5 - .5 * k), A) - steer * .18;
  al = mix(al, .30, duck * .8); be = mix(be, .275, duck); ro = mix(ro, 1.25, duck);
  return { al, be, ro, dr, k };
}
/** unit vector crutch -> handle */
const oarDir = (o) => [-Math.cos(o.be) * Math.cos(o.al), Math.sin(o.be), -Math.cos(o.be) * Math.sin(o.al)];

/** Full-body pose -> { bones:[{o,m}], oar } */
export function pose(ph, { power = 1, steer = 0, duck = 0, heel = 0, t = 0 } = {}) {
  const o = oarPose(ph, { power, steer, duck, t }), A = power * (1 - duck), dr = mix(.36, o.dr, A), br = .5 + .5 * Math.sin(t * 1.55), push = Math.max(0, Math.sin(ph)) * A;
  const D = oarDir(o), grip = (r) => mad(P0, D, r), GRr = grip(GR[0]), GLf = grip(GR[1]);
  // pelvis drives forward over the front foot, sinking slightly
  const lat = Math.sin(t * .8) * .010 * (1 - A), pel = [-.300 + lat + .012 * dr + heel * .10, FY + mix(.908, mix(.893, .835, dr), .35 + .65 * A) - .40 * duck - .010 * push, STAGE.z + .085 - .185 * dr + .03 * duck];
  let lean = mix(.05, mix(.03, .50, dr ** 1.15), .25 + .75 * A) + .95 * duck, yaw = -mix(.22, mix(.12, .42, dr), A) - steer * .14, roll = -.03 - .05 * dr * A - heel * .6 + steer * .05;
  const R = (k) => eul(yaw * mix(.45, 1, k), -lean * mix(.34, 1, k), roll * mix(.3, 1, k));
  const b = []; b[B.pelvis] = { o: pel, m: R(0) }; b[B.abdomen] = { o: at(b[0], 0, .10, 0), m: R(.5) }; b[B.chest] = { o: at(b[1], 0, .125, 0), m: R(1) };
  const ch = b[B.chest], gaze = Math.sin(t * .31) * .30 * (1 - .75 * A) + Math.sin(t * .13 + 1) * .12, nod = .10 + .05 * Math.sin(ph - .6) * A + .02 * Math.sin(t * .9);
  const hy = -.10 - steer * .35 + gaze; b[B.neck] = { o: at(ch, 0, .272 + .003 * br, .018), m: eul(mix(yaw, hy, .5), -lean * mix(.62, .45, duck) - nod * .3, roll * .4) }; b[B.head] = { o: at(b[B.neck], 0, .098, -.006), m: eul(hy, -(nod + lean * .16) + .10 * duck, roll * .15) };
  // arms: clavicles follow the reach, wrists sit behind the loom, elbows drop
  const arm = (sd, G, iu) => {
    let S = at(ch, sd * .182, .222 + .004 * br, .006); const pole = ap(ch.m, sd > 0 ? [.62, -.70, .52] : [-.80, -.62, .30]);
    let d = norm(mad(sub(G, S), D, -dot(sub(G, S), D))); d = norm(add(d, [0, -.15, 0])); d = norm(mad(d, D, -dot(d, D))); const W = mad(G, d, -HAND), v = sub(W, S), L = (UA + FA) * .975, ex = soft(len(v) - L + .01); S = mad(S, norm(v), ex);
    const s = ik(S, W, UA, FA, pole); b[iu] = limb(S, s.j, mul(s.p, -1)); b[iu + 1] = limb(s.j, s.e, mul(s.p, -1));
    const wr = (o.ro - .5) * .30, up = cross(D, d), y = norm(mad(mul(d, Math.cos(wr)), up, Math.sin(wr))); b[iu + 2] = { o: G, m: [D, y, cross(D, y)] };
  };
  arm(-1, GLf, B.uaL); arm(1, GRr, B.uaR);
  // legs: forward (port) foot planted, rear heel peels off with the drive
  const leg = (sd, foot, toe, lift, iu) => {
    const H = at(b[0], sd * .088, -.015, 0), F = ry(-toe), r = lift, ball = add(foot, ap(F, [0, .012, -.13])), Fm = mm(F, rx(-r)), an = add(ball, ap(Fm, [0, ANK - .012, .13])), pole = ap(F, [0, .12, -1]), s = ik(H, an, TH, SH, pole);
    b[iu] = limb(H, s.j, s.p); b[iu + 1] = limb(s.j, s.e, s.p); b[iu + 2] = { o: s.e, m: Fm };
  };
  leg(-1, [-.355, FY, STAGE.z - .235], -.18, 0, B.thL); leg(1, [-.195, FY, STAGE.z + .285], .62, .06 + .42 * dr * A + .3 * duck, B.thR);
  return { bones: b, oar: o, D };
}
export const REST_PHASE = Math.PI * .5;

// ---- the body --------------------------------------------------------------------------------
export class Skin { // Geo plus bone influences
  constructor() { this.g = new Geo(); this.i = []; this.w = []; this.n = 0; }
  bind(f) { const g = this.g; for (; this.n < g.vertexCount; this.n++) { const w = f([g.p[this.n * 3], g.p[this.n * 3 + 1], g.p[this.n * 3 + 2]]); for (let k = 0; k < 4; k++) { this.i.push(w[k] ? w[k][0] : 0); this.w.push(w[k] ? w[k][1] : 0); } } return this; }
  rigid(b) { return this.bind(() => [[b, 1]]); }
}
/** loft shrink-wrapped onto field f around an axis frame: used for sash, collar, hat band */
function belt(g, f, fr, y0, y1, nu, nv, { r = .34, off = 0, fold = null } = {}) {
  const P = (u, v) => { const a = u * TAU, d = ap(fr.m, [Math.sin(a), 0, Math.cos(a)]), c = at(fr, 0, mix(y0, y1, v), 0); let t = r; for (let k = 0; k < 40; k++) { const q = f(c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t); t -= q * .8; if (Math.abs(q) < 1e-4) break; } return mad(c, d, t + off * Math.sqrt(Math.max(0, Math.sin(Math.PI * clamp(v * .96 + .02)))) + (fold ? fold(a, v) : 0)); };
  g.grid(nu, nv, P, { wrapU: true });
}
/** head field in head space (metres, face toward -z, origin between the ears). Shared by every hero face. */
export function headField({ nose = 1, jaw = 1, brow = 1, female = 0, age = 0 } = {}) {
  const S = new Sculpt(.02), m = (f) => { f(1); f(-1); }, F = female;
  S.ell([0, .038, .014], [.0750, .086, .0950]); S.ell([0, .030, -.040], [.0600, .050, .0480], { k: .04 }); // cranium, forehead
  S.ell([0, -.020, -.022], [.0580 - .003 * F, .074, .0660], { k: .03 }); // face mass
  m((s) => S.ell([s * .0430 * jaw * (1 - .07 * F), -.054, -.004], [.0150, .028, .032], { k: .036 })); // jaw angle
  m((s) => S.cap([s * .0360 * jaw, -.074, -.026], [s * .0130, -.0900, -.0600], .0125, .0120, { k: .032 })); // jaw line
  S.ell([0, -.0860, -.0705], [.0185 * jaw * (1 - .14 * F), .0145, .0150], { k: .026 }); // chin
  m((s) => S.ell([s * .0425, -.0150, -.0650], [.0190, .0140, .0165], { k: .030 })); // cheekbones
  m((s) => S.ell([s * .0290, -.0440, -.0700], [.0170, .0200, .0140], { k: .030 })); // cheeks beside the mouth
  m((s) => S.cap([s * .0100, .0245, -.0905], [s * .0430, .0235, -.0720], .0068 * brow * (1 - .25 * F), .0058 * brow * (1 - .25 * F), { k: .016 })); // brow ridge
  m((s) => S.ell([s * .0305, .0050, -.1000], [.0180, .0110, .0140], { k: .014, cut: true })); // sockets
  m((s) => S.ell([s * .0312, .0035, -.0750], [.0152, .0128, .0140], { k: .003 })); // lid over the globe
  m((s) => S.ell([s * .0312, .0022, -.0905], [.0126, .0040, .0075], { k: .0012, cut: true, axes: [norm([1, -.08 * s, s * .30]), norm([.08 * s, 1, 0]), norm([-s * .30, 0, 1])] })); // almond opening
  S.cap([0, .0160, -.0915], [0, -.0230, -.1065 - .003 * nose], .0054, .0070 * nose, { k: .013 }); S.ell([0, -.0275, -.1085 - .0025 * nose], [.0082 * nose, .0072, .0078], { k: .008 }); // bridge, tip
  m((s) => S.ell([s * .0112 * nose, -.0305, -.0990], [.0060, .0056, .0078], { k: .008 })); // wings
  S.ell([0, -.0560, -.0770], [.0330, .0230, .0140], { k: .026 }); // muzzle
  S.ell([0, -.0425, -.0970], [.0030, .0050, .0026], { k: .006, cut: true }); // philtrum
  m((s) => S.cap([s * .0040, -.0512, -.0925], [s * .0235, -.0556, -.0835], .0034 + .0010 * F, .0014, { k: .006 })); S.cap([-.0135, -.0622, -.0888], [.0135, -.0622, -.0888], .0042 + .0010 * F, .0042 + .0010 * F, { k: .008 }); // lips
  m((s) => S.cap([s * .0255, -.0560, -.0860], [0, -.0563, -.0958], .0008, .0009, { k: .0032, cut: true })); S.ell([0, -.0735, -.0920], [.0150, .0040, .0045], { k: .012, cut: true }); // mouth line, labiomental fold
  if (age) m((s) => S.cap([s * .0200, -.0320, -.0945], [s * .0320, -.0540, -.0835], .0008, .0008, { k: .006, cut: true })); // laugh lines
  m((s) => { S.ell([s * .0755, .000, .014], [.0050, .0285, .0165], { k: .004, axes: [norm([1, 0, s * -.42]), norm([0, 1, .15]), norm([s * .42, -.15, 1])] }); S.ell([s * .0812, .002, .012], [.0035, .0170, .0090], { k: .003, cut: true }); }); // ears
  S.cap([0, -.070, .022], [0, -.13, .030], .050 * mix(1, .84, F), .050 * mix(1, .84, F), { k: .035 }); // throat
  return S;
}
/** directions for wrapGrid: columns crowd toward the face */
export const faceDir = (fr, c) => (u, v) => { const x = u * 2 - 1, a = Math.PI * (x * .32 + .68 * x * x * x), p = (v - .5) * Math.PI, q = p - .27 * Math.sin(2 * p); return ap(fr, [Math.sin(a) * Math.cos(q), Math.sin(q), -Math.cos(a) * Math.cos(q)]); };
/** paint a head-space face point */
export function faceColour(p, sk, lip) {
  const ax = Math.abs(p[0]), c = [...sk], G = (x, w, y, h) => Math.exp(-(((ax - x) / w) ** 2) - (((p[1] - y) / h) ** 2)), fr = smooth(-.070, -.085, p[2]);
  const lp = smooth(.0245, .0185, ax) * smooth(.0085, .0050, Math.abs(p[1] + .0570)) * fr, ch = G(.040, .017, -.026, .017) * smooth(-.03, -.06, p[2]), ns = G(0, .012, -.026, .011) * smooth(-.095, -.105, p[2]), ey = G(.0312, .0150, .006, .0085) * fr, ln = G(0, .024, -.0565, .0013) * fr, no = G(.0062, .0030, -.0340, .0022) * smooth(-.092, -.100, p[2]);
  for (let i = 0; i < 3; i++) { c[i] = mix(c[i], sk[i] * [1.06, .84, .80][i], ch * .6 + ns * .5); c[i] = mix(c[i], lip[i], lp * .75); c[i] *= 1 - .22 * ey - .40 * ln; c[i] *= 1 - .75 * no; } return c;
}
/** eyeballs, brows (head space) */
export function eyes(g, fr, { iris = 0x3a2412, brow = 0x1c120b, seg = 14, look = 0, thick = 1 } = {}) {
  for (const s of [-1, 1]) { const c = [s * .0312, .0036, -.0757]; g.push(); g.m = [...fr.m[0], ...fr.m[1], ...fr.m[2], ...fr.o]; g.mat(MAT.plain, 0xcfc4b8, { a: .85 }); g.sphere(.0122, seg, Math.round(seg * .7), { x: c[0], y: c[1], z: c[2] });
    const d = norm([look, -.05, -1]), D = (r, k, col) => { g.mat(MAT.plain, col, { a: 1 }); g.push(); g.translate(c[0] + d[0] * k, c[1] + d[1] * k, c[2] + d[2] * k); g.rotateX(-Math.PI / 2); g.lathe([[r, 0], [r * .7, r * .22], [0, r * .32]], seg); g.pop(); }; D(.0058, .0106, iris); D(.0027, .0122, 0x040303);
    g.mat(MAT.cloth, brow, { a: 1 }); g.tube([[s * .0125, .0205, -.0965], [s * .022, .0238, -.0955], [s * .033, .0252, -.0900], [s * .042, .0232, -.0805], [s * .049, .0180, -.0700]], (t) => .0042 * thick * (1 - .60 * t) * (.7 + .3 * smooth(0, .15, t)), 6, { squash: .9 }); g.pop(); }
}

export const LOOKS = [ // a few crews
  { stripe: 0x14182a, base: 0xf1ece1, sash: 0x9c1220, ribbon: 0xa3141f, skin: [.44, .235, .145], hair: 0x1b110a },
  { stripe: 0x8f1320, base: 0xf1ece1, sash: 0x11131c, ribbon: 0x9c1220, skin: [.47, .26, .165], hair: 0x2c1c10 },
  { stripe: 0x0f1116, base: 0xf3efe6, sash: 0x16264a, ribbon: 0x16264a, skin: [.38, .19, .11], hair: 0x120c08 },
];
/** @param q 1 hero (~30k tris), .4 traffic (~7k) */
export function buildGondolier({ q = 1, look = 0 } = {}) {
  const hi = q >= .8, K = LOOKS[look % LOOKS.length], sk = new Skin(), g = sk.g, rest = pose(REST_PHASE).bones, b = rest, L = (k, x, y, z) => at(b[k], x, y, z), ax = (k) => b[k].m; const C = (s, k, c, r, o = {}) => s.ell(L(k, ...c), r, { axes: ax(k), bone: k, ...o });
  const each = (f) => { f(-1, B.uaL, B.thL); f(1, B.uaR, B.thR); };
  // ---- shirt: one continuous body with set-in sleeves
  const T = new Sculpt(.05);
  C(T, B.pelvis, [0, .055, .004], [.146, .10, .108]); C(T, B.abdomen, [0, .045, .0], [.143, .125, .104]); C(T, B.chest, [0, .085, .004], [.158, .165, .112], { k: .06 }); C(T, B.chest, [0, .175, .022], [.142, .105, .088], { k: .05 });
  each((s, u) => { C(T, B.chest, [s * .070, .135, -.062], [.080, .062, .046], { k: .035 }); C(T, B.chest, [s * .080, .150, .070], [.062, .092, .036], { k: .04 }); T.cap(L(B.chest, s * .02, .275, .026), L(B.chest, s * .150, .228, .010), .040, .050, { bone: B.chest, k: .045 });
    T.ell(L(u, 0, .012, 0), [.064, .072, .066], { axes: ax(u), bone: u, k: .045 }); T.cap(L(u, 0, .02, 0), L(u, 0, .195, 0), .0575, .0600, { bone: u, k: .035 }); });
  each((s, u) => T.cap(L(B.chest, s * .095, .185, .004), L(u, 0, .0, 0), .066, .060, { bone: B.chest, k: .05 }));
  const T0 = new Sculpt(.05); T0.s = T.s.filter((p) => p.bone < 3);
  T.fn((x, y, z) => { const p = sub([x, y, z], L(B.chest, 0, .335, .010)), a = ax(B.chest), v = [dot(p, a[0]) / .067, dot(p, a[1]) / .060, dot(p, a[2]) / .062]; return (Math.hypot(...v) - 1) * .06; }, null, null, { cut: true, k: .008 }); // scooped neck
  const chO = b[B.chest].o, chA = ax(B.chest);
  T.post = (d, x, y, z) => { if (Math.abs(d) > .03) return d; const p = [x - chO[0], y - chO[1], z - chO[2]], u = dot(p, chA[0]), v = dot(p, chA[1]), w = dot(p, chA[2]); // soft folds: waist blousing, armpit drags, back pleats
    const wa = Math.exp(-(((v + .13) / .07) ** 2)), up = Math.exp(-(((Math.abs(u) - .13) / .05) ** 2) - ((v - .13) / .08) ** 2); return d - .0065 * wa * (.35 + .65 * Math.sin(u * 46 + Math.sin(v * 21 + w * 9) * 1.3) * Math.cos(w * 24)) - .0045 * up * Math.sin((v * .8 + w * .6 - Math.abs(u)) * 95) - .003 * Math.sin(v * 33 + u * 17 + w * 25) * smooth(.2, .0, Math.abs(v)); };
  const shirtF = (x, y, z) => T.d(x, y, z); let mesh = T.mesh(hi ? .0170 : .034, { project: hi ? 2 : 1 });
  const wT = (p) => T.weights(p, .032), sw = hi ? .0225 : .040; // stripe width: city by-law allows 1-2.5 cm
  const seam = (s, u) => { const n = norm(add(mul(chA[0], s), mul(ax(u)[1], .42))), o = L(B.chest, s * .152, .19, 0); return (p) => 1 + clamp(dot(sub(p, o), n) * 20, -.5, .5); };
  const paint = (m, f) => { for (const [lv, q2] of bandMesh(m, f)) { g.mat(MAT.cloth, ((lv % 2) + 2) % 2 ? K.stripe : K.base, { a: .85 }); putMesh(g, q2); } };
  let body = mesh; each((s, u) => { const r = bandMesh(body, seam(s, u)); body = r.get(0) || { P: [], N: [], T: [] }; const sl = r.get(1); if (sl) paint(sl, (p) => dot(sub(p, b[u].o), ax(u)[1]) / sw + 20.35); });
  paint(body, (p) => { const v = dot(sub(p, chO), chA[1]); return v / sw + 40; }); sk.bind(wT);
  // collar and sleeve hems
  { const c = { o: L(B.chest, 0, .262, .012), m: ax(B.chest) }; g.mat(MAT.cloth, K.stripe, { a: .9 }); const n = hi ? 40 : 14, pts = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, d = ap(c.m, [Math.sin(a), 0, Math.cos(a)]); let best = c.o; for (let h = .06; h > -.07; h -= .002) { const o = mad(mad(c.o, d, .066 + .003 * Math.cos(a)), c.m[1], h); if (T.d(...o) < 0) { best = o; break; } } return best; }); const sm = pts.map((p, i) => mul(add(add(pts[(i - 1 + n) % n], p), pts[(i + 1) % n]), 1 / 3)); g.tube(sm, hi ? .0060 : .007, hi ? 8 : 4, { closed: true }); sk.bind(wT); }
  each((s, u) => { g.mat(MAT.cloth, K.stripe, { a: .9 }); belt(g, shirtF, { o: L(u, 0, .238, 0), m: ax(u) }, -.010, .004, hi ? 30 : 9, hi ? 4 : 2, { r: .09, off: .0035 }); sk.rigid(u); });

  // ---- trousers: high-waisted, pressed, breaking softly on the shoe
  const Q = new Sculpt(.05); C(Q, B.pelvis, [0, .045, .004], [.147, .095, .110]); C(Q, B.pelvis, [0, -.02, .008], [.152, .095, .112]);
  each((s, u, h) => { C(Q, B.pelvis, [s * .070, -.045, .056], [.082, .088, .074], { k: .04 }); Q.cap(L(h, 0, -.01, 0), L(h, 0, TH * .55, -.004), .092, .079, { bone: h, k: .045 }); Q.cap(L(h, 0, TH * .55, -.004), L(h, 0, TH, 0), .079, .068, { bone: h, k: .03 }); Q.cap(L(h + 1, 0, 0, .004), L(h + 1, 0, SH * .5, -.012), .067, .066, { bone: h + 1, k: .04 }); Q.cap(L(h + 1, 0, SH * .5, -.012), L(h + 1, 0, SH - .012, -.004), .066, .061, { bone: h + 1, k: .03 }); });
  const Q0 = new Sculpt(.05); Q0.s = Q.s.filter((p) => p.bone === 0);
  const fr = [[B.thL, B.shL], [B.thR, B.shR]].map(([a, c]) => ({ t: b[a], s: b[c] }));
  Q.post = (d, x, y, z) => { if (Math.abs(d) > .03) return d; let w = 0; for (const f of fr) { const p = sub([x, y, z], f.s.o), v = dot(p, f.s.m[1]), a = Math.atan2(dot(p, f.s.m[0]), dot(p, f.s.m[2])), r = len(sub(p, mul(f.s.m[1], v))); if (r > .13) continue; w += .0050 * Math.exp(-(((v) / .09) ** 2)) * Math.sin(v * 95 + Math.cos(a) * 2.4) * (.4 - .6 * Math.cos(a)) + .0055 * smooth(SH - .15, SH - .02, v) * Math.sin(v * 120 + Math.sin(a * 2) * 1.6) + .0045 * Math.exp(-((Math.abs(a) - 0) ** 2) / .02) * smooth(SH, .1, v); } return d - w; };
  g.mat(MAT.cloth, 0x14141a, { a: .9 }); putMesh(g, Q.mesh(hi ? .0205 : .042, { project: 1 })); sk.bind((p) => Q.weights(p, .035));
  // ---- sash with a knot and fringed tails on the port hip
  const waist = (x, y, z) => Math.min(T0.d(x, y, z), Q0.d(x, y, z)); const wfr = { o: L(B.pelvis, 0, .098, 0), m: ax(B.pelvis) };
  g.mat(MAT.cloth, K.sash, { a: .8 }); belt(g, waist, wfr, -.052, .048, hi ? 64 : 18, hi ? 14 : 4, { r: .26, off: .010, fold: hi ? (a, v) => .0028 * Math.sin(v * 21 + Math.sin(a * 3) * .9) : null }); sk.bind((p) => { const v = dot(sub(p, wfr.o), wfr.m[1]), w = smooth(-.01, .07, v) * .5; return [[B.pelvis, 1 - w], [B.abdomen, w]]; });
  { const kn = add(wfr.o, ap(wfr.m, [-.128, -.004, -.088])); g.push(); g.translate(...kn); g.sphere(.022, hi ? 14 : 6, hi ? 10 : 4, { sy: 1.15, sz: .8 }); g.pop(); sk.rigid(B.pelvis);
    for (const [dx, l, w] of [[-.012, .30, .040], [.016, .25, .036]]) for (const fl of [false, true]) { const n = hi ? 14 : 5; g.push(); for (let k = 0; k < 1; k++) { const base = g.vertexCount, m = 4, f = (u, v) => add(kn, [dx * (1 + v) - (.018 + .012 * v) + (u - .5) * w * .4, -.005 - v * l, -.018 + (u - .5) * w * .9 + .005 * Math.sin(u * 9 + v * 3) - .03 * v]); for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) { const u = i / m, v = j / n, e = .02; let N = norm(cross(sub(f(u + e, v), f(u - e, v)), sub(f(u, v + e), f(u, v - e)))); if (fl) N = mul(N, -1); g.mat(MAT.cloth, v > .93 ? 0xc99a3a : K.sash, { a: .4, flex: .10 * v * v }); g.v(...f(u, v), ...N); } for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = base + j * (m + 1) + i; if (!fl) { g.f(a, a + 1, a + m + 2); g.f(a, a + m + 2, a + m + 1); } else { g.f(a, a + m + 2, a + 1); g.f(a, a + m + 1, a + m + 2); } } } g.pop(); sk.rigid(B.pelvis); } }

  // ---- arms: skin from inside the sleeve to the wrist, then hands closed round the loom
  const SKN = K.skin;
  each((s, u) => {
    const A = new Sculpt(.03); A.cap(L(u, 0, .15, 0), L(u, 0, UA, 0), .0435, .0385, { bone: u }); A.cap(L(u + 1, 0, 0, 0), L(u + 1, 0, .085, -.002), .0400, .0425, { bone: u + 1 }); A.cap(L(u + 1, 0, .085, -.002), L(u + 1, 0, .20, 0), .0425, .0300, { bone: u + 1, k: .03 }); A.cap(L(u + 1, 0, .20, 0), L(u + 1, 0, FA + .008, 0), .0300, .0262, { bone: u + 1, k: .02 }); A.ell(L(u, 0, UA + .010, -.020), [.017, .020, .017], { bone: u + 1, k: .02 });
    g.mat(MAT.skin, SKN, { a: 1 }); putMesh(g, A.mesh(hi ? .0140 : .030, { project: hi ? 2 : 1 }), (p) => { const h = clamp(dot(sub(p, b[u + 1].o), b[u + 1].m[1]) / FA, -1, 1); return mul(SKN, 1 - .10 * Math.max(0, h)); }); sk.bind((p) => A.weights(p, .022));
    hand(sk, b, u, s, hi, SKN);
  });
  // ---- neck and head
  { const N = new Sculpt(.03); N.cap(L(B.chest, 0, .235, .020), L(B.neck, 0, .05, .010), .060, .0515, { bone: B.chest }); N.cap(L(B.neck, 0, .03, .008), L(B.head, 0, -.045, .018), .0515, .0520, { bone: B.neck }); each((s) => N.cap(L(B.neck, s * .020, -.02, -.040), L(B.head, s * .050, -.030, .012), .010, .011, { bone: B.neck, k: .02 })); g.mat(MAT.skin, SKN); putMesh(g, N.mesh(hi ? .016 : .034, { project: 1 }), () => mul(SKN, .93)); sk.bind((p) => N.weights(p, .03)); }
  head(sk, b[B.head], K, hi); sk.rigid(B.head);
  // ---- shoes
  each((s, u, h) => { const F = b[h + 2], S = new Sculpt(.02), c = (x, y, z) => at(F, x, y - ANK, z); S.ell(c(0, .038, .012), [.036, .036, .050], { axes: F.m, k: .03 }); S.ell(c(0, .032, -.085), [.040, .030, .085], { axes: F.m, k: .04 }); S.ell(c(0, .024, -.140), [.041, .022, .050], { axes: F.m, k: .03 }); S.cap(c(0, .06, .012), c(0, .095, .008), .036, .040, { k: .03 }); S.post = (d, x, y, z) => Math.max(d, .003 - dot(sub([x, y, z], c(0, 0, 0)), F.m[1])); g.mat(MAT.lacquer, 0x0d0c0c, { a: .3 }); putMesh(g, S.mesh(hi ? .0145 : .032, { project: 1 })); sk.rigid(h + 2); });
  return { geo: g, index: sk.i, weight: sk.w, rest };
}
/** Fist closed on the oar. Hand space: x = along the oar toward its handle end, y = wrist -> loom, z = x cross y. */
function hand(sk, b, u, s, hi, SKN) {
  const g = sk.g, H = b[u + 2], S = new Sculpt(.007), R = .0215, p = (x, a, r) => at(H, x, -Math.cos(a) * r, Math.sin(a) * r), th = -s; // a = 0 on the wrist side of the loom, increasing over the top
  const zs = ap(H.m, [0, 0, 1])[1] > 0 ? 1 : -1; // knuckles ride on whichever side faces up
  S.ell(at(H, 0, -.034, zs * .008), [.0400, .0300, .0155], { axes: H.m, k: .012 }); S.ell(at(H, th * .026, -.040, -zs * .004), [.0155, .0260, .0165], { axes: H.m, k: .012 }); S.cap(at(H, 0, -.055, zs * .002), at(b[u + 1], 0, FA - .015, 0), .0245, .0255, { k: .02 });
  const F = [[th * .031, .0092, 1.0], [th * .0105, .0096, 1.04], [-th * .0105, .0092, 1.0], [-th * .030, .0080, .90]]; for (const [x, r, l] of F) { const A = [.62, 1.35, 2.35, 3.35 * l + .05].map((a, i) => p(x + (i > 1 ? 0 : th * .001), zs * a, R + r * [1.45, 1.10, .92, .86][i])); for (let i = 0; i < 3; i++) S.cap(A[i], A[i + 1], r * [1.12, 1.0, .92][i], r * [1.0, .92, .80][i], { k: .0045 }); S.cap(at(H, x * .8, -.040, zs * .010), A[0], r * .95, r * 1.12, { k: .010 }); }
  { const x = th * .040, A = [at(H, th * .030, -.046, -zs * .008), p(x, -zs * .80, R + .0125), p(x + th * .002, -zs * 1.75, R + .0095), p(x - th * .006, -zs * 2.55, R + .0085)]; for (let i = 0; i < 3; i++) S.cap(A[i], A[i + 1], [.0135, .0112, .0100][i], [.0112, .0100, .0085][i], { k: .006 }); }
  g.mat(MAT.skin, SKN); putMesh(g, S.mesh(hi ? .0066 : .016, { project: 1 }), (q) => { const v = dot(sub(q, H.o), H.m[1]); return mul(SKN, 1.02 - .10 * smooth(-.03, .03, v)); });
  sk.bind((q) => { const v = dot(sub(q, H.o), H.m[1]), w = smooth(-.085, -.050, v); return [[u + 2, w], [u + 1, 1 - w]]; });
}
/** Boater, hair, face. */
export function head(sk, fr, K, hi) {
  const g = sk.g, S = headField({ nose: 1.05, jaw: 1.03, brow: 1.05, age: 1 }), inv = (x, y, z) => { const p = [x - fr.o[0], y - fr.o[1], z - fr.o[2]]; return [dot(p, fr.m[0]), dot(p, fr.m[1]), dot(p, fr.m[2])]; }, f = (x, y, z) => S.d(...inv(x, y, z)), lip = [K.skin[0] * .84, K.skin[1] * .60, K.skin[2] * .60];
  const stub = (p) => smooth(-.030, -.055, p[1]) * smooth(.030, -.03, p[2]) * smooth(-.118, -.096, p[1]) * .20 + Math.exp(-(((p[1] + .0435) / .005) ** 2) - ((p[0] / .02) ** 2)) * .16 * smooth(-.08, -.09, p[2]); // evening stubble
  g.mat(MAT.skin, K.skin, { a: 1 }); wrapGrid(g, f, at(fr, 0, -.012, -.012), hi ? 84 : 24, hi ? 66 : 18, faceDir(fr.m), .19, { color: (p) => { const q = inv(...p), c = faceColour(q, K.skin, lip), t = stub(q) * (1 - smooth(.010, .006, Math.abs(q[1] + .0570)) * smooth(.026, .020, Math.abs(q[0]))); return c.map((v, i) => mix(v, [.10, .085, .08][i], t)); } });
  eyes(g, fr, { seg: hi ? 16 : 7, brow: K.hair });
  // short cropped hair: the same skull inflated behind the hairline, sunk below the skin elsewhere
  const th = (p) => { const ax = Math.abs(p[0]), line = mix(.052, -.062, smooth(-.055, .060, p[2])) + .012 * Math.sin(p[2] * 60) * 0, ear = Math.exp(-(((p[2] - .012) / .024) ** 2) - ((p[1] + .002) / .034) ** 2) * smooth(.05, .07, ax); return mix(-.006, .0075 + .0014 * Math.sin(p[1] * 330 + p[2] * 150 + ax * 90), smooth(line - .008, line + .010, p[1])) - .016 * ear; };
  g.mat(MAT.cloth, K.hair, { a: 1 }); wrapGrid(g, (x, y, z) => { const p = inv(x, y, z); return S.d(...p) - th(p); }, at(fr, 0, .0, .012), hi ? 40 : 14, hi ? 30 : 10, (u, v) => { const a = u * TAU, p = (v - .5) * Math.PI; return ap(fr.m, [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)]); }, .2);
  boater(g, fr, K, hi);
}
function boater(g, fr, K, hi) {
  g.push(); g.m = [...fr.m[0], ...fr.m[1], ...fr.m[2], ...fr.o]; g.translate(0, .070, .006); g.rotateX(-.075); g.rotateZ(.045); g.scale(1, 1, 1.12); const n = hi ? 44 : 14, rip = (a, m, f) => { const o = []; for (let i = 0; i <= m; i++) o.push(f(i / m)); return o; };
  const straw = 0xd9bd7c, br = hi ? 14 : 3, cr = hi ? 9 : 2, w = hi ? .0009 : 0; g.mat(MAT.cloth, straw, { a: 1 });
  g.lathe([[.0805, -.002], ...rip(0, br, (t) => [mix(.082, .152, t), -.004 - .003 * t * t + w * Math.sin(t * br * 2.6)]), [.1540, -.0055], [.1540, -.0025], ...rip(0, br, (t) => [mix(.152, .0845, t), .0005 - .003 * (1 - t) ** 2 + w * Math.sin(t * br * 2.6)])], n, { crease: 1.4 });
  g.lathe([...rip(0, cr, (t) => [.0835 - .0015 * t + w * Math.sin(t * cr * 2.4), mix(0, .078, t)]), [.0800, .0815], ...rip(0, cr, (t) => [mix(.078, 0, t), .0825 + .0012 * (1 - t) + w * Math.sin(t * cr * 2.2)])], n, { crease: 1.4 });
  g.mat(MAT.cloth, K.ribbon, { a: .9 }); g.lathe([[.0838, .001], [.0862, .003], [.0862, .035], [.0835, .037]], n, { crease: .9 });
  g.push(); g.translate(.0860, .018, .010); for (const s of [-1, 1]) g.sphere(1, hi ? 10 : 5, hi ? 7 : 3, { sx: .006, sy: .013, sz: .016, z: s * .015 }); g.sphere(.007, 8, 5, { sx: .9 }); g.pop();
  for (const [dz, l, a] of [[-.004, .15, .1], [.010, .12, .35]]) for (const fl of [false, true]) { const base = g.vertexCount, m = hi ? 10 : 3; for (let j = 0; j <= m; j++) for (const s of [-1, 1]) { const v = j / m; g.mat(MAT.cloth, K.ribbon, { a: .3, flex: .14 * v * v }); g.v(.0865 + .020 * smooth(0, .3, v) + .035 * v * v, .016 - (.010 * v + .10 * v * v) * l / .13 + s * .010, .012 + dz + v * l * (.62 + a * .4) + s * .0015, fl ? -.9 : .9, fl ? -.25 : .25, fl ? .3 : -.3); } for (let j = 0; j < m; j++) { const q = base + j * 2; if (fl) { g.f(q, q + 1, q + 3); g.f(q, q + 3, q + 2); } else { g.f(q, q + 3, q + 1); g.f(q, q + 2, q + 3); } } }
  g.pop();
}
/** bone matrices as 3 row vectors each (current * inverse rest) */
export function boneMatrices(rest, cur, out) {
  for (let i = 0; i < BONES; i++) {
    const r = rest[i], c = cur[i], k = i * 12; for (let a = 0; a < 3; a++) { let t = c.o[a]; for (let q = 0; q < 3; q++) { const v = c.m[0][a] * r.m[0][q] + c.m[1][a] * r.m[1][q] + c.m[2][a] * r.m[2][q]; out[k + a * 4 + q] = v; t -= v * r.o[q]; } out[k + a * 4 + 3] = t; }
  }
  return out;
}
export const EYE_GONDOLIER = (() => { const b = pose(0, { power: 0 }).bones[B.head]; return at(b, 0, .02, -.13); })();
