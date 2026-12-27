import { MAT, TAU, balusterProfile } from '../core/kit.js';
/** Small canal bridges: record = [x,z,angle,span,width,ramp0,ramp1,clearance,seed,name] */
export const bridgeTop = (b) => b[7] + 0.42;
/** deck height at local distance lx along the bridge axis (0 = middle of the water) */
export function deckY(b, lx) {
  const h = b[3] / 2, land = 0.55, top = bridgeTop(b), L = lx < 0 ? h + b[5] : h + b[6], a = Math.abs(lx);
  if (a > L) return 1.1; if (a < land) return top; return 1.1 + (top - 1.1) * (1 - (a - land) / (L - land));
}
export function buildBridge(g, b, lod = 0) {
  const [, , , span, W, r0, r1, clear, seed] = b, h = span / 2, top = bridgeTop(b), L0 = h + r0, L1 = h + r1, kind = seed < .5 ? 0 : seed < .8 ? 1 : 2; // 0 stone parapet, 1 iron railing, 2 balustrade
  const brick = seed * 7 % 1 < .55, n = lod ? 8 : 18, y0 = .25, R = ((h * h) / (clear - y0) + (clear - y0)) / 2, cy = clear - R, A = Math.asin(Math.min(1, h / R));
  const arch = []; for (let i = 0; i <= n; i++) { const t = -A + (2 * A * i) / n; arch.push([Math.sin(t) * R, cy + Math.cos(t) * R]); }
  const deck = (x) => deckY(b, x) - .05, line = [[L1, 1.02], [.55, top - .05], [-.55, top - .05], [-L0, 1.02]];
  const body = [[-L0, -.6], [-h, -.6], ...arch, [h, -.6], [L1, -.6], ...line]; // CCW: along the bottom left to right, then back over the top
  g.push().translate(0, 0, -W / 2); if (brick) g.mat(MAT.brick, 0xf0e2d6, { a: 1 }); else g.mat(MAT.ashlar, 0xd8cdb8, { a: 1 }); g.extrude(body, W); g.pop();
  // voussoirs
  g.mat(MAT.stone, 0xe4dccb, { a: .9 }); const vo = arch.map(([x, y]) => { const k = (R + .36) / R; return [x * k, cy + (y - cy) * k]; }); for (const s of [-1, 1]) { g.push(); if (s < 0) g.rotateY(Math.PI); g.extrude([...arch.map(([x, y]) => [x, y]).reverse().reverse(), ...vo.slice().reverse()], .09, { z0: W / 2 - .03, back: false, bevel: lod ? 0 : .015 }); if (!lod) g.box(.34, .6, .2, { y: clear - .06, z: W / 2 + .02, bevel: .03 }); g.pop(); }
  // steps
  g.mat(MAT.paving, 0xb9b0a2); g.box(1.12, .1, W - .1, { y: top - .09 }); for (const [s, L] of [[-1, L0], [1, L1]]) { const rise = top - 1.1, k = Math.max(3, Math.round(rise / .15)), run = (L - .55) / k; for (let i = 0; i < k; i++) { const y = top - ((i + 1) * rise) / k, x = s * (.55 + run * (i + .5)); g.mat(MAT.paving, 0xb0a799); g.box(run + .03, .2, W - .1, { x, y: y - .13, skip: 'u' }); if (!lod) { g.mat(MAT.stone, 0xefe8d8, { a: .5 }); g.box(.09, .035, W - .1, { x: x + s * (run / 2 - .04), y: y + .062, bevel: .01 }); } } }
  // parapets follow the slope
  const pts = [[-L0 + .1, 1.1], [-.6, top], [.6, top], [L1 - .1, 1.1]];
  for (const s of [-1, 1]) { const z = s * (W / 2 - .13), seg = (yo, hh, d, bev) => { for (let i = 0; i < 3; i++) { const [xa, ya] = pts[i], [xb, yb] = pts[i + 1]; g.push().translate(0, 0, z - d / 2); g.extrude([[xa, ya + yo], [xb, yb + yo], [xb, yb + yo + hh], [xa, ya + yo + hh]], d, { bevel: bev }); g.pop(); } };
    if (kind === 0) { if (brick) g.mat(MAT.brick, 0xf0e2d6, { a: .8 }); else g.mat(MAT.stone, 0xddd4c2, { a: .8 }); seg(-.05, .95, .24, 0); g.mat(MAT.stone, 0xe9e2d2, { a: .6 }); seg(.88, .13, .34, lod ? 0 : .02); }
    else { g.mat(MAT.stone, 0xe4dccb, { a: .7 }); seg(-.06, .16, .3, lod ? 0 : .02); if (kind === 2) seg(.86, .13, .28, lod ? 0 : .02); for (const [x, y] of pts) g.box(.3, 1.12, .3, { x, y: y - .05, z, bevel: lod ? 0 : .03 });
      if (kind === 1) { g.mat(MAT.metal, 0x18211d, { a: .3 }); seg(.93, .045, .06, 0); seg(.2, .03, .03, 0); }
      for (let i = 0; i < 3; i++) { const [xa, ya] = pts[i], [xb, yb] = pts[i + 1], D = Math.hypot(xb - xa, yb - ya), m = Math.max(1, Math.round(D / (kind === 1 ? .14 : .26))); if (lod && kind === 1) continue; for (let j = 1; j < m; j += lod ? 2 : 1) { const t = j / m, x = xa + (xb - xa) * t, y = ya + (yb - ya) * t; if (kind === 1) { g.box(.016, .74, .016, { x, y: y + .2, z }); if (!lod && j % 4 === 2) { const c = []; for (let q = 0; q < 10; q++) c.push([x + Math.cos(q / 10 * TAU) * .11, y + .57 + Math.sin(q / 10 * TAU) * .11, z]); g.tube(c, .011, 4, { closed: true }); } } else g.at(x, y + .09, z, () => g.lathe(lod ? [[.05, 0], [.08, .25], [.05, .78]] : balusterProfile(.78, .075), lod ? 5 : 9)); } } } }
  return g;
}
