import { Geo, MAT, columnProfile, balusterProfile, archOutline, ogeeOutline, foilOutline } from '../src/core/kit.js';
export function testBench() { const g = new Geo();
  g.mat(MAT.plaster, 0xd98a5f, { a: .7 }).box(5, 8, 4, { x: -5 }); g.mat(MAT.brick, 0xffffff).box(3, 6, 3, { x: 0, z: -2 }); g.mat(MAT.roof, 0xffffff).quad([-8, 8, 2.4], [-2, 8, 2.4], [-2, 9.5, -1], [-8, 9.5, -1]);
  g.mat(MAT.stone, 0xe9e2d2, { a: .5 }); for (let i = 0; i < 4; i++) g.at(2.4 + i * 1.1, 0, 0, () => g.lathe(columnProfile(3, .17), 20)); g.at(4, 3, 0, () => g.box(4.6, .4, .6, { bevel: .04 }));
  g.at(8, 0, 0, () => g.extrude([[-1.4, 0], [1.4, 0], [1.4, 4], [-1.4, 4]], .3, { holes: [ogeeOutline(1.5, 1.9, 1.3), foilOutline(.32, 4, 40, -.95, 3.35), foilOutline(.32, 4, 40, .95, 3.35)], bevel: .04 }));
  g.mat(MAT.lacquer, 0x0a0a0c).at(3, .6, 3, () => g.sphere(.6)); g.mat(MAT.gold, 0xffffff).at(4.6, .6, 3, () => g.sphere(.6)); g.mat(MAT.copper, 0xffffff).at(6.2, .6, 3, () => g.sphere(.6)); g.mat(MAT.mahogany, 0xffffff).at(7.8, .6, 3, () => g.sphere(.6)); g.mat(MAT.glass, 0xffffff).at(-5, 3, 2.05, () => g.box(1.2, 2, .1));
  g.mat(MAT.diaper, 0xffffff).box(3, 6, .4, { x: 12, z: -1 }); g.mat(MAT.mosaic, 0xffffff).box(1, 2, .4, { x: 1, z: 2 }); g.mat(MAT.stone, 0xe9e2d2).sweep([[0, 0], [.1, 0], [.12, .1], [.3, .2], [.3, .3], [0, .3]], [[-7.5, 7.7, 2], [-2.5, 7.7, 2], [-2.5, 7.7, -2]]);
  return g; }
