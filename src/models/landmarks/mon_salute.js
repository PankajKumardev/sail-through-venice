// Santa Maria della Salute (Baldassare Longhena, 1631-87). Plan from the OSM footprint; heights from published
// surveys (dome 25.6 m across, 30 m from drum to lantern tip) and measured photographs.
// Working frame: origin under the main dome, +z toward the Grand Canal.
import { Geo, MAT, TAU, archOutline, foilOutline } from '../../core/kit.js';
import * as K from './mon_common.js';
const { stone, ashlar, stucco, lead, iron, glass, face, wall, rect, sh, ngon } = K, PI = Math.PI;

const GND = 1.1, FLOOR = 4.0, PLINTH = 4.9, CAP = 12.2, MID = 13.8, EAVE = 18.3, TOP = 19.4, ATTIC = 22.0;
const DRUM = 22.6, ENT = 30.1, DCOR = 32.6, BAL = 34.1, SPRING = 36.3, CROWN = 50.0;
const AP = 20.1, CH = 22.4, HW = 5.05; // octagon apothem, chapel front plane, chapel half width

const starWindow = (g, x, y, r, L, z = 0) => { // oculus with its eight-pointed star
  g.push().translate(x, y, z); g.push(); glass(g).extrude(foilOutline(r, 0, L ? 8 : 20), .03, { z0: .0, back: false }); g.pop();
  if (!L) { const o = foilOutline(r * 1.3, 0, 20), q = foilOutline(r, 0, 20); g.extrude(o, .14, { holes: [q], bevel: .03, back: false }); for (let k = 0; k < 4; k++) { g.push().rotateZ(k * PI / 4); g.box(r * 1.9, r * .13, .06, { cy: true, z: .06, skip: 'b' }); g.pop(); } }
  return g.pop();
};
const medallion = (g, x, y, r, L) => { if (L) return; g.push().translate(x, y, 0); g.extrude(foilOutline(r, 0, 18), .12, { holes: [foilOutline(r * .74, 0, 18)], bevel: .03, back: false }); g.sphere(r * .55, 9, 6, { sz: .5, z: .02 }); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.sphere(r * .13, 5, 4, { x: Math.cos(a) * r * .62, y: Math.sin(a) * r * .62, z: .05 }); } g.pop(); };
const swag = (g, x0, x1, y, L) => { if (L) return; const P = []; for (let i = 0; i <= 8; i++) { const t = i / 8; P.push([x0 + (x1 - x0) * t, y - Math.sin(t * PI) * .42, .16]); } g.tube(P, (t) => .07 + .09 * Math.sin(t * PI) * (.8 + .2 * Math.cos(t * 40)), 6); g.sphere(.13, 6, 5, { x: x0, y, z: .14 }); g.sphere(.13, 6, 5, { x: x1, y, z: .14 }); };

/** one of the sixteen great scrolls. Local: x = distance out from the drum wall, y up, thickness along z (centred) */
const volute = (L) => K.memo('salVol' + L, () => {
  const g = new Geo(), uc = 4.15, R = 2.18, T = 1.05, n = L ? 9 : 26; stone(g, .5);
  const o = [[-.6, -.1], [uc - .4, -.1]]; for (let i = 0; i <= n; i++) { const t = -PI / 2 + (i / n) * PI * 1.18; o.push([uc + Math.cos(t) * R, R + Math.sin(t) * R]); }
  const m = L ? 4 : 11, e = o[o.length - 1]; for (let i = 1; i <= m; i++) { const t = (i / m) * PI / 2; o.push([e[0] - (e[0] - .1) * Math.sin(t), e[1] + (7.35 - e[1]) * (1 - Math.cos(t))]); } o.push([-.6, 7.35]);
  g.extrude(o, T, { z0: -T / 2, bevel: L ? 0 : .07 });
  if (L) return g;
  for (const s of [-1, 1]) { // the spiral itself, carved on both cheeks
    const P = [], N = 70; for (let i = 0; i <= N; i++) { const t = i / N, a = PI * .62 - t * TAU * 3.6, q = R * .93 * (1 - t * .9); P.push([uc + Math.cos(a) * q, R + Math.sin(a) * q, s * (T / 2 + .015)]); }
    g.tube(P, (t) => .145 - .05 * t, 5, { squash: 1 }); g.sphere(.26, 9, 6, { sz: .7, x: uc, y: R, z: s * T / 2 });
    const Q = []; for (let i = 0; i <= 12; i++) { const t = (i / 12) * PI / 2; Q.push([e[0] - (e[0] - .25) * Math.sin(t) , e[1] + (7.1 - e[1]) * (1 - Math.cos(t)) - .22, s * (T / 2)]); } g.tube(Q, .11, 5);
  }
  for (const z of [-.3, 0, .3]) { const P = []; for (let i = 0; i <= 18; i++) { const t = -PI * .42 + (i / 18) * PI * 1.0; P.push([uc + Math.cos(t) * (R + .01), R + Math.sin(t) * (R + .01), z]); } g.tube(P, .11, 5); } // ribbed rolling edge
  return g;
});

/** projecting chapel, in the frame of its octagon side with z=0 at the octagon wall */
function chapel(g, L, rich) {
  const D = CH - AP, W = HW * 2, body = stone; body(g, .4);
  // plinth of rusticated blocks
  ashlar(g, .55); g.box(W + .5, PLINTH - GND - .35, D + .6, { y: GND, z: D / 2 - .05, skip: 'bu' }); stone(g).sweep(K.baseMould(.34, .5, L), [[-HW, PLINTH - .45, -.3], [-HW, PLINTH - .45, D], [HW, PLINTH - .45, D], [HW, PLINTH - .45, -.3]].map((p) => p));
  if (!L) for (let k = 1; k < 5; k++) g.box(W + .54, .04, D + .62, { y: GND + k * .68, z: D / 2 - .05, skip: 'bu' });
  // lower storey
  const nich = rich ? [[-2.95, 7.6, .82, 1.5], [0, 7.4, 1.35, 2.35], [2.95, 7.6, .82, 1.5]] : [];
  (rich ? stone : stucco)(g, .45); g.push().translate(0, 0, D);
  wall(g, rect(-HW, PLINTH, HW, CAP), nich.map(([x, y, w, h]) => sh(archOutline(w, h, L ? 5 : 10), x, y)), .5);
  for (const [x, y, w, h] of nich) { stone(g, .5); K.niche(g, w, h, x, y, L); if (!L) { K.archBand(g, w, h, .16, .12, { x, y, seg: 10, bevel: .02 }); g.box(w + .5, .18, .3, { x, y: y - .18, z: .15, skip: 'b' }); } g.at(x, y, -w * .22, () => { g.scale(x ? .62 : 1.02); K.statue(g, 11 + x, L, x ? {} : { staff: true }); }); if (!x && !L) { K.archBand(g, w + .5, h + .1, .2, .22, { x, y, seg: 10, bevel: .03 }); g.box(1.5, .7, .5, { x, y: y - .9, z: .1, bevel: .06 }); medallion(g, 0, 6.0, .55, L); } }
  g.pop(); (rich ? stone : stucco)(g, .45);
  for (const s of [-1, 1]) g.push().translate(s * HW, 0, D / 2 - .1).rotateY(s * PI / 2).quad([-D / 2 - .1, PLINTH, 0], [D / 2 + .1, PLINTH, 0], [D / 2 + .1, CAP, 0], [-D / 2 - .1, CAP, 0]).pop();
  stone(g, .35);
  const pil = rich ? [-4.5, -3.95, -1.6, 1.6, 3.95, 4.5] : [-4.35, 4.35];
  for (const x of pil) K.pilaster(g, rich ? .86 : 1.15, CAP - PLINTH, Math.abs(x) > 4.2 ? .3 : .2, L, { x, y: PLINTH, z: D });
  for (const s of [-1, 1]) g.push().translate(s * HW, 0, D - .62).rotateY(s * PI / 2), K.pilaster(g, 1.0, CAP - PLINTH, .22, L, { y: PLINTH }), g.pop();
  if (rich) { for (const s of [-1, 1]) swag(g, s * 1.95, s * 3.5, CAP - .35, L); if (!L) for (const x of [-2.78, 2.78]) { g.push().translate(x, 5.35, D); g.extrude(rect(-.62, 0, .62, 1.55), .06, { holes: [rect(-.5, .12, .5, 1.43)], back: false }); g.pop(); } }
  else if (!L) for (const [y0, y1] of [[5.4, 7.6], [7.9, 11.6]]) { g.push().translate(0, 0, D); g.extrude(rect(-3.45, y0, 3.45, y1), .07, { holes: [rect(-3.3, y0 + .15, 3.3, y1 - .15)], back: false }); g.pop(); }
  // entablature between the storeys
  const run = (y, z, x = HW) => [[-x, y, -.3], [-x, y, z], [x, y, z], [x, y, -.3]];
  stone(g, .5).sweep(K.entablature(.75, MID - CAP, L), run(CAP, D + .12, HW + .12)); if (!L) K.dentils(g, -HW + .1, HW - .1, CAP + .92, D + .32, { w: .2, h: .2, d: .3, step: .5 });
  // upper storey with the thermal window
  const r = 2.9, y1 = 14.35, th = archOutline(r * 2, 0, L ? 8 : 20); (rich ? stone : stucco)(g, .4); g.push().translate(0, 0, D);
  wall(g, rect(-HW, MID, HW, EAVE), [sh(th, 0, y1)], .55); K.glazing(g, sh(th, 0, y1), -.5, { bars: [15, 8, .05], L });
  stone(g, .35); K.archBand(g, r * 2, 0, .42, .16, { y: y1, seg: L ? 8 : 20, bevel: L ? 0 : .04 }); g.box(r * 2 + 1.1, .22, .34, { y: y1 - .22, z: .1, skip: 'b' });
  for (const s of [-1, 1]) g.box(.42, L ? 2.6 : 2.72, .5, { x: s * 1.0, y: y1, z: -.22 });
  if (!L) { g.box(.55, .75, .42, { y: y1 + r - .05, z: .16, bevel: .06 }); g.sphere(.27, 9, 7, { y: y1 + r + .36, z: .4, sy: 1.2 }); medallion(g, -3.85, 17.05, .52, L); medallion(g, 3.85, 17.05, .52, L); }
  for (const s of [-1, 1]) K.pilaster(g, 1.0, EAVE - MID, .16, L, { cap: 'plain', x: s * 4.5, y: MID });
  g.pop(); (rich ? stone : stucco)(g, .45); for (const s of [-1, 1]) g.push().translate(s * HW, 0, D / 2 - .1).rotateY(s * PI / 2).quad([-D / 2 - .1, MID, 0], [D / 2 + .1, MID, 0], [D / 2 + .1, EAVE, 0], [-D / 2 - .1, EAVE, 0]).pop();
  stone(g, .5).sweep(K.cornice(.85, TOP - EAVE, L), run(EAVE, D + .1, HW + .1)); if (!L) { K.dentils(g, -HW + .1, HW - .1, EAVE + .2, D + .35, { step: .55 }); for (const s of [-1, 1]) g.push().translate(s * HW, 0, 0).rotateY(s * PI / 2), K.dentils(g, -D + .1, .1, EAVE + .2, .35, { step: .55 }), g.pop(); }
  // pediment + gabled lead roof running back to the drum
  const rise = 2.35; g.push().translate(0, TOP - .02, D + .1); K.pediment(g, W + .5, rise, { t: .72, p: .72, L, tymp: (q) => stone(q, .35) }); stone(g, .4); starWindow(g, 0, .92, .5, L, -.08); g.pop();
  lead(g); const z0 = -8.6, e = HW + .75, yr = TOP + rise + .22, yb = TOP + .05; for (const s of [-1, 1]) { const q = [[s * e, yb, D + .4], [s * e, yb, z0], [0, yr, z0], [0, yr, D + .4]]; s > 0 ? g.quad(...q) : g.quad(q[3], q[2], q[1], q[0]);
    if (!L) for (let k = 0; k < 15; k++) { const z = D - k * .72; g.tube([[s * e, yb + .04, z], [0, yr + .04, z]], .05, 4, { caps: false }); } }
  stone(g, .5); // acroteria and their figures
  for (const [x, y, v, o] of [[0, yr + .25, 3, { staff: rich }], [-HW + .2, TOP + .15, 5, {}], [HW - .2, TOP + .15, 7, {}]]) { g.box(.95, .95, .95, { x, y, z: D + .1, bevel: L ? 0 : .06 }); g.at(x, y + .95, D + .1, () => { g.scale(x ? .82 : .92); K.statue(g, v + (rich ? 1 : 0), L, { ...o, wings: rich && !x }); }); }
}

/** the triumphal-arch front toward the canal */
function facade(g, L) {
  const Z = 21.2, X = 9.0, F = FLOOR, CT = 17.35, ET = 19.75; // wall plane, half width, column top, entablature top
  const aw = 5.0, hs = 7.5, bx = [4.35, 8.0], ped = 3.75;
  g.push().translate(0, 0, Z);
  const low = [-1, 1].flatMap((s) => [[s * 6.2, 8.1, 1.5, 2.2], [s * 6.2, 12.7, 1.5, 2.3]]);
  stone(g, .42); const arch = archOutline(aw, hs, L ? 9 : 22), O = [[-X, F], [-aw / 2, F], ...arch.slice(2).reverse().map((p) => [p[0], p[1] + F]), [aw / 2, F], [X, F], [X, CT], [-X, CT]];
  wall(g, O, low.map(([x, y, w, h]) => sh(archOutline(w, h, L ? 5 : 10), x, y)), 1.1);
  for (const s of [-1, 1]) g.push().translate(s * X, 0, -2.2).rotateY(s * PI / 2).quad([-2.2, F, 0], [2.4, F, 0], [2.4, CT, 0], [-2.2, CT, 0]).pop();
  for (const [x, y, w, h] of low) { K.niche(g, w, h, x, y, L); g.at(x, y, -.3, () => { g.scale(1.03); K.statue(g, 20 + x + y, L, { book: y > 10 }); });
    if (!L) { K.archBand(g, w, h, .15, .1, { x, y, seg: 10, bevel: .02 }); for (const s of [-1, 1]) g.at(x + s * .98, y, .16, () => K.column(g, h + .15, .11, 0, { seg: 8 })); g.box(2.5, .26, .5, { x, y: y - .3, z: .2, bevel: .04, skip: 'b' }); g.box(2.4, .22, .42, { x, y: y + h + .15, z: .16, skip: 'b' }); K.archBand(g, w + .5, 0, .2, .34, { x, y: y + h + .3, seg: 10, bevel: .03 }); } }
  // portal: moulded archivolt, imposts, keystone figure, reclining angels, green bronze doors
  K.archBand(g, aw, hs, .62, .22, { y: F, seg: L ? 9 : 22, bevel: L ? 0 : .05 }); if (!L) K.archBand(g, aw - .02, hs, .22, .34, { y: F, seg: 22, bevel: .05 });
  for (const s of [-1, 1]) { g.box(1.5, .62, .75, { x: s * (aw / 2 + .42), y: F + hs - .35, z: 0, bevel: L ? 0 : .06 }); if (!L) K.pilaster(g, 1.0, hs - .35, .2, 0, { x: s * (aw / 2 + .62), y: F }); }
  if (!L) { g.box(.8, 1.5, .7, { y: F + hs + aw / 2 - .25, z: .25, bevel: .1 }); g.at(0, F + hs + aw / 2 + .2, .55, () => g.scale(.62), 0); for (const s of [-1, 1]) { g.push().translate(s * 2.45, F + hs + 1.75, .52).rotateZ(-s * .72).scale(.92); K.statue(g, 30 + s, 0, { wings: true }); g.pop(); } }
  g.push(); g.mat(MAT.paintedWood, 0x3c5a5c, { a: .3 }); g.box(aw + .2, hs + .1, .2, { y: F, z: -1.0, skip: 'bu' }); g.box(aw, .4, .5, { y: F + hs - .1, z: -.85 });
  if (!L) for (const s of [-1, 1]) for (let r = 0; r < 4; r++) { const y = F + .5 + r * 1.72; g.push().translate(s * 1.22, y, -.9); g.extrude(rect(-1.05, 0, 1.05, 1.5), .1, { holes: [rect(-.9, .15, .9, 1.35)], bevel: .03, back: false }); g.extrude([[-.7, .75], [0, .28], [.7, .75], [0, 1.22]], .1, { bevel: .06, back: false }); g.sphere(.14, 7, 5, { y: .75, z: .1, sz: .6 }); g.pop(); }
  g.pop(); K.glazing(g, sh(archOutline(aw, 0, L ? 8 : 18), 0, F + hs + .3), -.95, { bars: [7, 4, .09], L });
  stone(g, .4); for (const s of [-1, 1]) g.quad(...(s > 0 ? [[aw / 2, F, 0], [aw / 2, F, -1.1], [aw / 2, F + hs, -1.1], [aw / 2, F + hs, 0]] : [[-aw / 2, F, -1.1], [-aw / 2, F, 0], [-aw / 2, F + hs, 0], [-aw / 2, F + hs, -1.1]]).reverse());
  // four giant columns on pedestals, with responding pilasters
  for (const s of [-1, 1]) for (const x of bx) { const X0 = s * x; stone(g, .42); g.box(1.95, .5, 1.95, { x: X0, y: F, z: 1.0, bevel: L ? 0 : .05, skip: 'u' }); g.box(1.72, ped - .95, 1.72, { x: X0, y: F + .5, z: 1.0, skip: 'u', bevel: L ? 0 : .03 }); g.box(2.0, .45, 2.0, { x: X0, y: F + ped - .45, z: 1.0, bevel: L ? 0 : .08 });
    if (!L) { g.push().translate(X0, F + .8, 1.87); g.extrude(rect(-.62, 0, .62, 2.05), .05, { holes: [rect(-.5, .12, .5, 1.93)], back: false }); g.pop(); }
    g.at(X0, F + ped, 1.0, () => K.column(g, CT - F - ped, .62, L, { seg: L ? 8 : 24 })); K.pilaster(g, 1.15, CT - F - ped, .22, L, { x: X0, y: F + ped }); }
  // string course between the niche tiers
  if (!L) for (const s of [-1, 1]) g.box(2.3, .5, .42, { x: s * 6.18, y: F + hs - .3, z: .16, bevel: .05, skip: 'b' });
  // main entablature breaking forward over the columns
  const f = 1.72, b = .25, path = [[-X, CT, -3.2], [-X, CT, f], [-3.4, CT, f], [-3.4, CT, b], [3.4, CT, b], [3.4, CT, f], [X, CT, f], [X, CT, -3.2]];
  stone(g, .5).sweep(K.entablature(.95, ET - CT, L), path); g.push(); lead(g); g.box(X * 2, .1, 5, { y: ET - .12, z: -.8, skip: 'u' }); g.pop(); stone(g, .5); for (const s of [-1, 1]) g.box(5.5, ET - CT, 1.5, { x: s * 6.2, y: CT, z: .95, skip: 'bt' });
  if (!L) { for (const s of [-1, 1]) K.dentils(g, Math.min(s * X, s * 3.5), Math.max(s * X, s * 3.5), CT + 1.42, f + .3, { w: .26, h: .3, d: .42, step: .6 }); K.dentils(g, -2.7, 2.7, CT + 1.42, b + .3, { w: .26, h: .3, d: .42, step: .6 }); for (const s of [-1, 1]) { g.push().translate(s * X, 0, -.7).rotateY(s * PI / 2); K.dentils(g, -2.2, 2.2, CT + 1.42, .3, { w: .26, h: .3, d: .42, step: .6 }); g.pop(); } }
  // pediment over the centre, balustrades and figures
  const pw = 11.2, ph = 2.75; g.push().translate(0, ET, .5); K.pediment(g, pw, ph, { t: .85, p: 1.2, L, tymp: (q) => stone(q, .4), recess: .05, back: 1.2 }); stone(g, .4); starWindow(g, 0, 1.05, .6, L, 0); g.pop();
  lead(g); for (const s of [-1, 1]) { const q = [[s * pw * .56, ET + .02, 1.2], [s * pw * .56, ET + .02, -6.5], [0, ET + ph + .3, -6.5], [0, ET + ph + .3, 1.2]]; s > 0 ? g.quad(...q) : g.quad(q[3], q[2], q[1], q[0]); }
  stone(g, .45); for (const s of [-1, 1]) { K.balustrade(g, Math.min(s * 5.9, s * 8.5), Math.max(s * 5.9, s * 8.5), ET, 1.6, 1.35, L, { post: .9 }); g.push().translate(s * 8.6, 0, 0).rotateY(s * PI / 2); K.balustrade(g, -1.4, 3.2, ET, 0, 1.35, L, { post: .9 }); g.pop();
    g.at(s * 8.5, ET + 1.4, 1.6, () => K.statue(g, 40 + s, L, { wings: true, staff: true })); g.at(s * 5.9, ET + 1.4, 1.6, () => K.statue(g, 42 + s, L, {})); }
  g.box(1.9, 1.5, 1.8, { y: ET + ph + .1, z: .7, bevel: L ? 0 : .06 }); g.box(1.3, 1.5, 1.3, { y: ET + ph + 1.6, z: .7, bevel: L ? 0 : .06 }); g.box(1.7, .3, 1.7, { y: ET + ph + 3.0, z: .7, bevel: L ? 0 : .05 }); g.at(0, ET + ph + 3.3, .7, () => { g.scale(1.38); K.statue(g, 44, L, { crown: true, raise: .4 }); });
  for (const s of [-1, 1]) { g.box(1.5, 2.2, 1.5, { x: s * 2.6, y: ET + ph * .5, z: -1.4, bevel: L ? 0 : .06 }); g.at(s * 2.6, ET + ph * .5 + 2.2, -1.4, () => { g.scale(1.08); K.statue(g, 46 + s, L, { book: true }); }); }
  g.pop();
}

/** outer octagon wall between the chapels, attic, scrolls and drum */
function octagon(g, L) {
  const sideHalf = AP * Math.tan(PI / 8);
  for (let k = 0; k < 8; k++) if (k !== 4) face(g, k * PI / 4, AP, () => {
    for (const s of [-1, 1]) { const x0 = s > 0 ? HW - .2 : -sideHalf, x1 = s > 0 ? sideHalf : -HW + .2, xc = (HW + sideHalf) / 2 * s, wo = archOutline(1.25, 4.2, L ? 5 : 10);
      stucco(g, .5); wall(g, rect(x0, GND, x1, EAVE), [sh(wo, xc, 6.1)], .5); K.glazing(g, sh(wo, xc, 6.1), -.42, { bars: [4, 8, .04], L }); stone(g, .4); K.archBand(g, 1.25, 4.2, .2, .1, { x: xc, y: 6.1, seg: L ? 5 : 10 });
      if (k !== 0) { ashlar(g, .55); g.box(Math.abs(x1 - x0) + .9, 4.0, 1.25, { x: xc + s * .1, y: GND, z: .35, skip: 'bu' }); stone(g, .5).box(Math.abs(x1 - x0) + 1.2, .32, 1.5, { x: xc + s * .1, y: 5.1, z: .35, bevel: L ? 0 : .06 }); if (!L) { g.push(); K.dark(g).box(.5, .5, .06, { x: xc, y: 3.9, z: .96 }); g.pop(); g.push().translate(xc, 3.55, .98); g.extrude(rect(-.75, -.1, .75, 1.25), .07, { holes: [rect(-.3, .3, .3, .9)], bevel: .02, back: false }); g.pop(); } }
      stone(g, .5); g.box(.7, EAVE - 5.4, .16, { x: s * (sideHalf - .28), y: 5.4, z: .06, skip: 'btu' }); }
  });
  const ring = (y, ap) => ngon(8, ap, y); // continuous entablatures behind the chapels
  stone(g, .5).sweep(K.entablature(.42, MID - CAP, 1), ring(CAP, AP), { closed: true }); g.sweep(K.cornice(.85, TOP - EAVE, L), ring(EAVE, AP), { closed: true });
  if (!L) for (let k = 0; k < 8; k++) if (k !== 4 && k !== 0) face(g, k * PI / 4, AP, () => { for (const s of [-1, 1]) K.dentils(g, Math.min(s * (HW + .9), s * (sideHalf - .1)), Math.max(s * (HW + .9), s * (sideHalf - .1)), EAVE + .2, .32, { step: .55 }); });
  // attic storey with recessed panels and its small cornice
  const A2 = 19.3, h2 = A2 * Math.tan(PI / 8); stone(g, .42); g.sweep([[0, 0], [0, ATTIC - TOP - .3]], ring(TOP - .1, A2), { closed: true }); g.sweep(K.cornice(.4, .5, L), ring(ATTIC - .45, A2), { closed: true });
  for (let k = 0; k < 8; k++) if (k !== 4) face(g, k * PI / 4, A2, () => { if (!L) for (const s of [-1, 1]) { g.push().translate(s * 6.55, TOP + .45, 0); g.extrude(rect(-1.0, 0, 1.0, 1.45), .06, { holes: [rect(-.86, .14, .86, 1.31)], back: false }); g.pop(); g.box(.5, ATTIC - TOP - .3, .1, { x: s * (h2 - .3), y: TOP, z: .05, skip: 'btu' }); } });
  lead(g); const a = ring(ATTIC + .02, A2 + .1), b = ring(DRUM + .1, 12.8); for (let k = 0; k < 8; k++) { const n = (k + 1) % 8; g.quad(a[k], a[n], b[n], b[k]); }
  // scrolls with their prophets
  for (let k = 0; k < 8; k++) for (const s of [-1, 1]) { if (k === 4) continue; face(g, k * PI / 4, 0, () => { g.push().translate(s * 5.42, ATTIC + .35, 13.0).rotateY(-PI / 2); stone(g, .5); g.box(7.0, .5, 1.5, { x: 3.0, y: -.45, skip: 'u' }); g.add(volute(L)); g.pop();
    g.push().translate(s * 5.42, ATTIC + .35 + 4.36, 13.0 + 4.35); stone(g, .5); g.box(1.35, .3, 1.35, { y: -.12 }); g.box(1.05, .75, 1.05, { y: .1, bevel: L ? 0 : .04 }); g.box(1.4, .22, 1.4, { y: .82, bevel: L ? 0 : .06 }); g.at(0, 1.02, 0, () => { g.scale(1.06); K.statue(g, 60 + k * 2 + s, L, { staff: (k + s) % 3 === 0, book: (k + s) % 3 === 1 }); }); g.pop(); }); }
}

function drum(g, L) {
  const D = 13.2, h = D * Math.tan(PI / 8), base = 23.5, ww = 2.45, hs = 4.55;
  for (let k = 0; k < 8; k++) face(g, k * PI / 4, D, () => {
    const wo = archOutline(ww, hs, L ? 6 : 14), xs = [-2.3, 2.3]; stucco(g, .38); wall(g, rect(-h, ATTIC, h, ENT), xs.map((x) => sh(wo, x, base)), .7);
    for (const x of xs) { K.glazing(g, sh(wo, x, base), -.6, { bars: [5, 9, .05], L }); stone(g, .35); if (!L) { K.archBand(g, ww, hs, .24, .1, { x, y: base, seg: 14, bevel: .03 }); for (const s of [-1, 1]) g.box(.5, .24, .3, { x: x + s * (ww / 2 + .14), y: base + hs - .12, z: .1, skip: 'b' }); g.box(.36, .6, .3, { x, y: base + hs + ww / 2 - .1, z: .1, bevel: .05, skip: 'b' }); } }
    stone(g, .4); g.box(h * 2, .75, .5, { y: DRUM - .1, z: .15, skip: 'bu' }); g.box(h * 2, .22, .7, { y: DRUM + .62, z: .15, skip: 'b' });
    K.pilaster(g, 1.15, ENT - base + .1, .3, L, { cap: 'plain', x: 0, y: base - .1 }); for (const s of [-1, 1]) { K.pilaster(g, 1.0, ENT - base + .1, .34, L, { cap: 'plain', x: s * (h - .55), y: base - .1 }); }
  });
  const ring = ngon(8, D + .3, ENT); stone(g, .5).sweep(K.entablature(1.05, DCOR - ENT, L), ring, { closed: true });
  const hb = (D + .75) * Math.tan(PI / 8); for (let k = 0; k < 8; k++) face(g, k * PI / 4, D, () => { if (!L) K.dentils(g, -h, h, ENT + 1.5, .55, { w: .28, h: .34, d: .55, step: .74 }); K.balustrade(g, -hb, hb, DCOR, .72, BAL - DCOR, L, { posts: 2, post: .75, step: .46 }); });
  stone(g, .45).push().translate(0, DCOR - .04, 0).lathe([[14.9, 0], [12.9, .05]], 8, { a0: PI / 8, a1: PI / 8 + TAU, crease: .1 }).pop();
  stucco(g, .4).lathe([[12.95, DCOR], [12.95, SPRING - .65]], L ? 24 : 64); if (!L) { stone(g, .45); for (let k = 0; k < 16; k++) face(g, (k + .5) * TAU / 16, 12.95, () => g.box(.7, SPRING - DCOR - .6, .12, { y: DCOR, z: .05, skip: 'btu' })); }
  stone(g, .5).push().translate(0, SPRING - .7, 0).lathe([[12.95, 0], [13.15, .08], [13.2, .3], [13.55, .4], [13.55, .55], [13.7, .7], [13.0, .8]], L ? 24 : 64, { crease: .4 }).pop(); if (!L) K.dentilRing(g, 13.18, SPRING - .55, 120, { w: .26, h: .22, d: .28 });
}

function mainDome(g, L) {
  const R = 12.95, H = CROWN - SPRING; lead(g); g.push().translate(0, SPRING, 0); const P = K.domeProfile(R, H, 3.95, L ? 12 : 20, .025); K.ribbed(g, P, 80, L, { w: .16, h: .13 });
  if (!L) for (let k = 0; k < 8; k++) for (const [y, r] of [[4.7, 12.15]]) face(g, (k + .5) * PI / 4, r, () => { lead(g).push().translate(0, y, 0); g.box(.62, .9, 1.1, { z: -.2, skip: 'bu' }); g.push().translate(0, .9, -.75).rotateX(0); g.extrude([[-.42, 0], [.42, 0], [0, .5]], 1.1, {}); g.pop(); K.dark(g).box(.4, .75, .04, { y: .1, z: .37 }); g.pop(); });
  g.pop();
  // lantern: balustraded ring, eight paired piers with small scrolls, obelisks, ribbed cupola, Madonna as Capitana da Mar
  g.push().translate(0, CROWN, 0); stone(g, .55); g.lathe([[4.05, -.6], [4.05, .1], [4.3, .2], [4.3, .5], [4.1, .55], [3.2, .6]], L ? 12 : 32, { crease: .3 });
  const bh = 1.25; for (let k = 0; k < 8; k++) face(g, k * PI / 4, 4.02 * Math.cos(PI / 8), () => K.balustrade(g, -1.56, 1.56, .55, 0, bh, L, { post: .55, step: .34, t: .26 }));
  for (let k = 0; k < 8; k++) face(g, (k + .5) * PI / 4, 4.0, () => { stone(g, .55); g.box(.62, .5, .62, { y: .55 + bh, bevel: L ? 0 : .04 }); g.at(0, .55 + bh + .5, 0, () => { if (!L) g.lathe([[.18, 0], [.3, .2], [.34, .42], [.22, .7], [.14, .8]], 8); g.at(0, L ? 0 : .72, 0, () => K.obelisk(g, 2.7, .46, L)); }); });
  stone(g, .5); g.lathe([[2.75, .5], [2.75, 1.7], [2.55, 1.8]], 8, { a0: PI / 8, a1: PI / 8 + TAU, crease: .1 });
  for (let k = 0; k < 8; k++) face(g, (k + .5) * PI / 4, 2.35, () => { stone(g, .5); g.box(.72, 5.2, .7, { y: 1.7, bevel: L ? 0 : .05, skip: 'u' }); if (!L) { g.at(0, 1.7, .42, () => K.column(g, 4.6, .2, 0, { seg: 10, cap: 'simple' })); g.push().translate(0, 1.7, .5).rotateY(-PI / 2); g.extrude([[0, 0], [1.05, 0], [1.2, .35], [1.0, .75], [.62, .85], [.42, 1.3], [.25, 2.4], [0, 2.6]], .34, { z0: -.17, bevel: .04 }); g.pop(); } });
  g.push(); K.dark(g).lathe([[1.55, 1.7], [1.55, 6.9]], 8); g.pop(); if (!L) for (let k = 0; k < 8; k++) face(g, k * PI / 4, 2.3 * Math.cos(PI / 8), () => { stone(g, .5); const w = 1.05; g.push().translate(0, 5.4, 0); g.extrude([[-w / 2 - .2, 0], ...archOutline(w, 0, 8).slice(2).reverse(), [w / 2 + .2, 0], [w / 2 + .2, 1.5], [-w / 2 - .2, 1.5]], .4, { z0: -.2 }); g.pop(); });
  stone(g, .5); g.push().translate(0, 6.9, 0).lathe(K.entablature(.62, 1.05, L).map((p) => [p[0] + 2.62, p[1]]).concat([[2.4, 1.1]]), 8, { a0: PI / 8, a1: PI / 8 + TAU, crease: .1 }).pop(); if (!L) K.dentilRing(g, 2.72, 7.5, 32, { w: .16, h: .16, d: .22 });
  lead(g); g.push().translate(0, 7.95, 0); K.ribbed(g, K.domeProfile(2.55, 2.75, .5, L ? 6 : 10, .04), 24, L, { w: .12, h: .1 }); g.pop();
  stone(g, .5); g.lathe([[.62, 10.6], [.72, 10.75], [.5, 10.95], [.46, 11.2], [.7, 11.3], [.7, 11.45], [0, 11.5]], L ? 6 : 14); g.at(0, 11.45, 0, () => { g.scale(1.12); K.statue(g, 80, L, { metal: 'bronze', staff: true, crown: true, raise: .1 }); }); g.pop();
}

/** second dome, twin apses, bell turrets, choir */
function presbytery(g, L) {
  const Z = -26, H = 28.0, aR = 6.95, ax = 9.55; g.push().translate(0, 0, Z);
  stucco(g, .42); g.box(19.2, H - GND, 14.2, { y: GND, z: 0, skip: 'u' }); g.box(12.2, H - GND, 5, { y: GND, z: 6.0, skip: 'ub' });
  lead(g); { const e = 9.9, y0 = H + .75, y1 = H + 1.9; const a = K.rectPath(2 * e, 15, y0), b = K.rectPath(12, 11, y1); for (let k = 0; k < 4; k++) g.quad(a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]); g.quad(...b); }
  stone(g, .5).sweep(K.cornice(.6, .85, L), [[9.6, H - .1, -7.1], [-9.6, H - .1, -7.1]]); if (!L) face(g, PI, 7.1, () => K.dentils(g, -9.3, 9.3, H + .06, .3, { step: .5, w: .18, h: .18 }));
  for (const s of [-1, 1]) { g.push().translate(s * ax, 0, 0); const a0 = s > 0 ? 0 : PI, a1 = a0 + PI, sg = L ? 9 : 28; const cy = (P, m) => { g.lathe(P, sg, { a0, a1, crease: .4 }); };
    ashlar(g, .55); cy([[aR + .45, GND], [aR + .45, PLINTH - .4], [aR + .1, PLINTH]]); stucco(g, .42); cy([[aR, PLINTH], [aR, H]]);
    stone(g, .5); g.push().translate(0, 13.3, 0); cy(K.entablature(.5, 1.3, 1).map((p) => [p[0] + aR, p[1]])); g.pop(); g.push().translate(0, H - .1, 0); cy(K.cornice(.6, .85, L).map((p) => [p[0] + aR, p[1]])); g.pop(); if (!L) K.dentilRing(g, aR + .28, H + .06, 42, { a0, a1, step: .5, w: .18, h: .18 });
    lead(g); g.push().translate(0, H + .7, 0); cy([[aR + .55, 0], [0, 2.6]]); if (!L) for (let k = 1; k < 18; k++) { g.push().rotateY(a0 + PI * k / 18); g.tube([[0, .05, aR + .5], [0, 2.6, .1]], .05, 4, { caps: false }); g.pop(); } g.pop();
    for (let k = 0; k < 5; k++) { const a = a0 + PI * (k + .5) / 5; face(g, a, aR, () => { stone(g, .4); if (k !== 2 || 1) { for (const [y, w, h2, ar] of [[6.6, 1.5, 3.3, 1], [15.8, 1.35, 2.2, 0]]) { const o = ar ? sh(archOutline(w, h2, L ? 4 : 8), 0, y) : rect(-w / 2, y, w / 2, y + h2); K.glazing(g, o, .06, { bars: [4, 6, .04], L }); stone(g, .4); if (ar) K.archBand(g, w, h2, .22, .16, { y, seg: L ? 4 : 8, back: false }); else g.extrude(rect(-w / 2 - .2, y - .2, w / 2 + .2, y + h2 + .2), .16, { holes: [rect(-w / 2, y, w / 2, y + h2)], back: false }); } } }); }
    for (let k = 0; k <= 5; k++) { if (k === 0 || k === 5) continue; face(g, a0 + PI * k / 5, aR - .03, () => { stone(g, .4); K.pilaster(g, .95, 13.3 - PLINTH, .22, L, { y: PLINTH }); K.pilaster(g, .85, H - 14.6 - .1, .16, L, { cap: 'plain', y: 14.6 }); }); }
    g.pop(); }
  // drum and dome of the sanctuary
  const R = 8.15, dy = 34.4; stucco(g, .38).lathe([[R - .15, H], [R - .15, dy - .5]], L ? 18 : 48); stone(g, .5); g.push().translate(0, dy - .6, 0).lathe([[R - .15, 0], [R + .05, .06], [R + .08, .25], [R + .4, .33], [R + .4, .46], [R + .5, .6], [R, .7]], L ? 18 : 48, { crease: .4 }).pop(); if (!L) K.dentilRing(g, R + .05, dy - .5, 84, { w: .2, h: .18, d: .24 });
  for (let k = 0; k < 8; k++) face(g, (k) * PI / 4, R - .12, () => { K.glazing(g, rect(-.85, 30.4, .85, 32.9), .05, { bars: [4, 5, .06], L }); stone(g, .4); g.extrude(rect(-1.05, 30.2, 1.05, 33.1), .12, { holes: [rect(-.85, 30.4, .85, 32.9)], back: false }); });
  lead(g, .75, 0x8b9094); g.push().translate(0, dy, 0); K.ribbed(g, K.domeProfile(R, 10.4, 1.9, L ? 10 : 16, .03), 56, L, { w: .15, h: .11 }); stone(g, .55); g.push().translate(0, 10.3, 0);
  g.lathe([[2.05, -.3], [2.15, .2], [2.0, .5], [1.5, .6]], L ? 8 : 20); for (let k = 0; k < 8; k++) face(g, (k + .5) * PI / 4, 1.28, () => { if (L) g.box(.36, 2.8, .36, { y: .5, skip: 'u' }); else { g.at(0, .5, 0, () => K.column(g, 2.8, .19, 0, { seg: 9, cap: 'simple' })); g.push().translate(0, .5, .2).rotateY(-PI / 2); g.extrude([[0, 0], [.6, 0], [.68, .25], [.5, .5], [.25, .7], [0, 1.4]], .2, { z0: -.1, bevel: .02 }); g.pop(); } });
  g.push(); K.dark(g).lathe([[.8, .5], [.8, 3.3]], 8); g.pop(); g.push().translate(0, 3.3, 0).lathe(K.cornice(.5, .55, L).map((p) => [p[0] + 1.42, p[1]]).concat([[1.2, .6]]), L ? 8 : 20).pop(); lead(g, .7, 0x8b9094); g.push().translate(0, 3.85, 0); K.ribbed(g, K.domeProfile(1.55, 1.75, .3, L ? 5 : 8, .05), 16, L, { w: .09, h: .07 }); g.pop(); stone(g, .5); g.lathe([[.4, 5.55], [.45, 5.7], [.3, 5.9], [.42, 6.1], [0, 6.12]], L ? 5 : 10); g.at(0, 6.1, 0, () => { g.scale(.95); K.statue(g, 82, L, { metal: 'bronze', book: true, staff: true }); }); g.pop(); g.pop();
  g.pop();
  for (const s of [-1, 1]) turret(g, s * 9.0, -34.45, L);
  // choir and sacristy ranges behind
  stucco(g, .45); g.box(10.6, 21.4 - GND, 11.6, { x: -1.4, y: GND, z: -42.8, skip: 'u' }); g.box(10.5, 14.2 - GND, 8.1, { x: 9.3, y: GND, z: -39.7, skip: 'u' }); stone(g, .5); for (const [x, y, z, w, d] of [[-1.4, 21.2, -42.8, 10.6, 11.6], [9.3, 14.0, -39.7, 10.5, 8.1]]) g.sweep(K.cornice(.4, .55, 1), K.rectPath(w, d, y, x, z), { closed: true });
  if (!L) { for (const [a, d, x0, x1] of [[PI, 48.6, -3.9, 6.7], [-PI / 2, 6.7, -48.6, -37], [PI / 2, 3.9, 37, 48.6]]) face(g, a, d, () => { stone(g, .45); K.dentils(g, x0 + .2, x1 - .2, 21.35, .2, { step: .5, w: .16, h: .16, d: .22 }); g.box(x1 - x0, .35, .16, { x: (x0 + x1) / 2, y: 13.4, z: .06, skip: 'b' }); for (const x of [x0 + .4, x1 - .4]) g.box(.8, 20, .14, { x, y: 1.2, z: .05, skip: 'btu' }); }); }
  lead(g); hip(g, -1.4, 21.75, -42.8, 11.4, 12.4, 2.4, L); g.mat(MAT.roof, 0xffffff); hipUV(g, 9.3, 14.55, -39.7, 11.3, 8.9, 2.2);
  for (const [x, y, w, h2] of [[-3.8, 8, 1.5, 3], [1.0, 8, 1.5, 3], [-3.8, 15.4, 1.3, 2], [1.0, 15.4, 1.3, 2]]) face(g, PI, 48.6, () => { const o = sh(archOutline(w, h2, L ? 4 : 8), -x, y); K.glazing(g, o, .05, { bars: [3, 5, .05], L }); stone(g, .4); K.archBand(g, w, h2, .2, .12, { x: -x, y, seg: L ? 4 : 8, back: false }); });
}
export function hip(g, x, y, z, w, d, h) { const a = K.rectPath(w, d, y, x, z), k = Math.min(w, d) / 2, lx = Math.max(0, w / 2 - k), lz = Math.max(0, d / 2 - k), r = [[x - lx, y + h, z + lz], [x + lx, y + h, z + lz], [x + lx, y + h, z - lz], [x - lx, y + h, z - lz]]; for (let i = 0; i < 4; i++) { const n = (i + 1) % 4, same = Math.hypot(r[i][0] - r[n][0], r[i][2] - r[n][2]) < .01; same ? g.tri(a[i], a[n], r[i]) : g.quad(a[i], a[n], r[n], r[i]); } return g; }
/** hipped tile roof with v running up the slope so the barrel tiles lie the right way */
export function hipUV(g, x, y, z, w, d, h) { const a = K.rectPath(w, d, y, x, z), k = Math.min(w, d) / 2, lx = Math.max(0, w / 2 - k), lz = Math.max(0, d / 2 - k), r = [[x - lx, y + h, z + lz], [x + lx, y + h, z + lz], [x + lx, y + h, z - lz], [x - lx, y + h, z - lz]], s = Math.hypot(k, h);
  for (let i = 0; i < 4; i++) { const n = (i + 1) % 4, L = Math.hypot(a[n][0] - a[i][0], a[n][2] - a[i][2]), t = (L - Math.hypot(r[n][0] - r[i][0], r[n][2] - r[i][2])) / 2; if (L - 2 * t < .01) g.tri(a[i], a[n], r[i], [[0, 0], [L, 0], [t, s]]); else g.quad(a[i], a[n], r[n], r[i], [[0, 0], [L, 0], [L - t, s], [t, s]]); } return g; }

function turret(g, x, z, L) {
  const w = 5.2, h = w / 2; g.push().translate(x, 0, z); stucco(g, .4); g.box(w + .5, 27.4 - GND, w + .5, { y: GND, skip: 'u' }); stone(g, .5).sweep(K.cornice(.5, .7, L), K.rectPath(w + .5, w + .5, 27.2), { closed: true });
  stucco(g, .36); g.box(w, 9.7, w, { y: 27.7, skip: 'ut' });
  for (let k = 0; k < 4; k++) face(g, k * PI / 2, h, () => {
    stone(g, .38); for (const s of [-1, 1]) g.box(.62, 9.2, .14, { x: s * (h - .31), y: 27.9, z: .06, skip: 'btu' }); if (!L) { for (const s of [-1, 1]) K.archBand(g, 1.45, 7.2, .3, .13, { x: s * .92, y: 27.9, seg: 8 }); K.dentils(g, -h, h, 27.38, .52, { w: .16, h: .16, d: .22, step: .42 }); K.dentils(g, -h, h, 37.3, .22, { w: .16, h: .16, d: .22, step: .42 }); }
    // belfry arcade: two openings with a colonnette between
    const wo = (x0) => sh(archOutline(1.35, 3.6, L ? 5 : 10), x0, 38.7); wall(g, rect(-h, 37.9, h, 44.2), [wo(-.98), wo(.98)], .55); if (!L) { for (const x0 of [-.98, .98]) K.archBand(g, 1.35, 3.6, .17, .1, { x: x0, y: 38.7, seg: 10 }); K.pilaster(g, .5, 6.1, .14, 0, { cap: 'plain', x: -h + .28, y: 37.95 }); K.pilaster(g, .5, 6.1, .14, 0, { cap: 'plain', x: h - .28, y: 37.95 }); K.pilaster(g, .4, 3.8, .14, 0, { cap: 'plain', x: 0, y: 38.7 }); }
    g.push().translate(0, 44.75, .05); K.segPediment(g, w + .5, 1.15, { t: .45, p: .5, L }); g.pop(); });
  g.push(); K.dark(g); for (const s of [-1, 1]) { g.box(w - 1.2, .08, w - 1.2, { y: s > 0 ? 44.0 : 38.5 }); } g.box(.12, 5.6, w - 1.4, { y: 38.3 }); g.pop(); if (!L) { K.bronze(g); g.at(.9, 40.2, .9, () => g.lathe([[.62, 0], [.5, .25], [.4, .8], [.25, 1.05], [0, 1.1]], 14)); }
  stone(g, .5); g.sweep(K.cornice(.4, .6, L), K.rectPath(w, w, 37.35), { closed: true }); g.sweep(K.entablature(.5, .85, L), K.rectPath(w, w, 43.95), { closed: true }); g.box(w + .6, .12, w + .6, { y: 44.72 });
  lead(g); { const a = K.rectPath(w + .3, w + .3, 44.85), b = K.rectPath(3.2, 3.2, 46.2); for (let k = 0; k < 4; k++) g.quad(a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]); }
  stucco(g, .36); g.lathe([[2.15, 45], [2.15, 47.7]], L ? 10 : 28); stone(g, .5); g.lathe([[2.15, 47.5], [2.3, 47.6], [2.35, 47.8], [2.6, 47.9], [2.62, 48.1], [2.2, 48.2]], L ? 10 : 28, { crease: .4 }); if (!L) K.dentilRing(g, 2.28, 47.66, 34, { w: .12, h: .12, d: .16 });
  lead(g, .8, 0xa09a88); g.push().translate(0, 48.15, 0); K.ribbed(g, K.domeProfile(2.3, 2.9, .62, L ? 6 : 10, .05), 20, L, { w: .11, h: .08 }); g.push().translate(0, 2.9, 0); stone(g, .6, 0xa8a294); g.lathe([[.75, 0], [.75, .2], [.6, .25]], L ? 6 : 12); if (!L) for (let k = 0; k < 6; k++) face(g, k * TAU / 6, .48, () => g.box(.14, .85, .14, { y: .2 })); else g.box(.7, .9, .7, { y: .2 }); lead(g, .8, 0x7c8186); g.push().translate(0, 1.05, 0).lathe(K.onionProfile(.72, 1.5), L ? 6 : 14).pop(); iron(g); g.at(0, 2.4, 0, () => K.cross(g, 1.7, L, { stars: true })); g.pop(); g.pop(); g.pop();
}

/** podium and the monumental flight of steps wrapping the front */
function steps(g, L) {
  const n = 16, r = (FLOOR - GND) / n, t = .36; stone(g, .55, 0xe3dccd);
  // the platform keeps the octagon's front sides; steps follow the front with splayed ends
  const plat = (o) => [[-13.4 - o * .55, 15.5], [-10.4 - o * .85, 23.0 + o], [10.4 + o * .85, 23.0 + o], [13.4 + o * .55, 15.5]];
  if (L) { const N = 4; for (let k = 0; k < N; k++) { const y = GND + (FLOOR - GND) * (k + 1) / N, P = plat((N - 1 - k) * n * t / N).map(([x, z]) => [x, -z]); g.push().translate(0, y, 0).rotateX(-PI / 2); g.extrude(P, (FLOOR - GND) / N, { z0: -(FLOOR - GND) / N, back: false }); g.pop(); } return; }
  for (let k = 0; k < n; k++) { const y = GND + r * (k + 1), P = plat((n - 1 - k) * t).map(([x, z]) => [x, -z]); g.push().translate(0, y, 0).rotateX(-PI / 2); g.extrude(P, r, { z0: -r, back: false, bevel: .025 }); g.pop(); }
}

export function buildSalute(L = 0) {
  const g = new Geo(); g.push().translate(0, 0, 12.7);
  steps(g, L); octagon(g, L); for (const k of [1, 2, 3, 5, 6, 7]) face(g, k * PI / 4, AP, () => chapel(g, L, k === 1 || k === 7)); facade(g, L); drum(g, L); mainDome(g, L); presbytery(g, L);
  return g.pop();
}
