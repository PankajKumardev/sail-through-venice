// The great monuments of the lagoon front. Every descriptor: { id, osm, x, z, ry, build(lod), lamps }.
import { buildSalute } from './mon_salute.js';
import { buildDucale } from './mon_ducale.js';
import { buildCampanile, buildColonna } from './mon_campanile.js';
import { buildBasilica } from './mon_basilica.js';

/** world position of a local offset (lx,lz) inside a frame at cx,cz rotated by ry (three.js convention) */
const at = (cx, cz, ry, lx, lz) => { const c = Math.cos(ry), s = Math.sin(ry), r = (v) => Math.round(v * 100) / 100; return { x: r(cx + c * lx + s * lz), z: r(cz - s * lx + c * lz), ry }; };

const SAL = Math.PI + .0524;
export const salute = { id: 'salute', osm: [138801509], ...at(290.9, 646.8, SAL, -.2, -12.7), build: (lod = 0) => buildSalute(lod), lamps: [] };

export const ducale = { id: 'ducale', osm: [138803915], ...at(705.4, 333.2, .2745, 39.7, -71.2), build: (lod = 0) => buildDucale(lod), lamps: [] };
export const campanile = { id: 'campanile', osm: [252637693, 252637694], x: 629.5, z: 273.8, ry: .3447, build: (lod = 0) => buildCampanile(lod), lamps: [] };
export const basilica = { id: 'basilica', osm: [138800932], ...at(652.0, 227.5, -1.271, .5, -44.8), build: (lod = 0) => buildBasilica(lod), lamps: [] };
export const colonnaLeone = { id: 'colonnaLeone', osm: [430963095], x: 697.05, z: 350.2, ry: .2745 + Math.PI, build: (lod = 0) => buildColonna('lion', lod), lamps: [] };
export const colonnaTodaro = { id: 'colonnaTodaro', osm: [431003750], x: 677.2, z: 357.45, ry: .2745, build: (lod = 0) => buildColonna('todaro', lod), lamps: [] };

export const MONUMENTS = [salute, ducale, campanile, basilica, colonnaLeone, colonnaTodaro];

const L = (q) => +(q?.lod || 0);
export const previewSalute = (q) => salute.build(L(q));
export const previewDucale = (q) => ducale.build(L(q));
export const previewCampanile = (q) => campanile.build(L(q));
export const previewBasilica = (q) => basilica.build(L(q));
export const previewColonne = (q) => { const g = colonnaLeone.build(L(q)); g.push().translate(9, 0, 0).add(colonnaTodaro.build(L(q))).pop(); return g; };
