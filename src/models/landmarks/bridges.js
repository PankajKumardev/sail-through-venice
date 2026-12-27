// The four bridges over the Grand Canal. Local frame of every model: origin at mid-span on the water line,
// +x across the canal, +z along it, metres. See the descriptor fields at the bottom of the file.
import { Geo, MAT } from '../../core/kit.js';
import { relief, doveRelief, mask } from './bridges_relief.js';
import { buildScalzi, scalziDeck, scalziSoffit, buildAccademia, accademiaDeck, accademiaSoffit, buildCostituzione, costituzioneDeck, costituzioneSoffit } from './bridges_spans.js';
import { buildSighs, sighsSoffit } from './bridges_sighs.js';
import { buildRialto, rialtoDeck, rialtoSoffit, RIALTO_LAMPS } from './bridges_rialto.js';

const rad = (d) => (d * Math.PI) / 180;
export const rialto = { id: 'rialto', osm: [2289364], x: 385.78, z: -172.5, ry: rad(-39.7), build: (lod = 0) => buildRialto(lod), lamps: RIALTO_LAMPS, deck: rialtoDeck, soffit: rialtoSoffit };
/** yaw that turns local +x onto the world direction (ux, uz) */
const along = (ux, uz) => Math.atan2(-uz, ux), strip = (f, hw) => (x, z) => (Math.abs(z) < hw ? f(x) : null);
export const scalzi = { id: 'scalzi', osm: [], x: -646.9, z: -516.1, ry: along(.516, .856), build: buildScalzi, lamps: [[28.1, 3.9, 3.5], [28.1, 3.9, -3.5], [-28.1, 3.9, 3.5], [-28.1, 3.9, -3.5]], deck: strip(scalziDeck, 3.3), soffit: scalziSoffit };
export const accademia = { id: 'accademia', osm: [], x: -160.6, z: 535.3, ry: along(.488, -.873), build: buildAccademia, lamps: [[15, 11.4, 3.1], [15, 11.4, -3.1], [-15, 11.4, 3.1], [-15, 11.4, -3.1]], deck: strip(accademiaDeck, 2.9), soffit: accademiaSoffit };
export const costituzione = { id: 'costituzione', osm: [], x: -904.2, z: -261.1, ry: along(.609, -.793), build: buildCostituzione, lamps: [], deck: strip(costituzioneDeck, 2.9), soffit: costituzioneSoffit };
export const sospiri = { id: 'sospiri', osm: [], x: 771.35, z: 271.25, ry: along(.957, -.290), build: buildSighs, lamps: [], deck: () => null, soffit: sighsSoffit };
export const BRIDGES = [rialto, scalzi, accademia, costituzione, sospiri];
export const previewSpan = (q = {}) => BRIDGES.find((b) => b.id === q.id).build(+(q.lod || 0));
export const previewRialto = (q = {}) => rialto.build(+(q.lod || 0));
/** the carvings side by side, for close review */
export const previewFigures = () => { const g = new Geo(); g.mat(MAT.ashlar, 0xe6decc).quad([-4, 1, 0], [6.4, 1, 0], [6.4, 5, 0], [-4, 5, 0]); ['gabriel', 'virgin', 'theodore', 'mark'].forEach((n, i) => g.at(-3.8 + i * 1.95, 2, 0.01, () => relief(g, n))); g.at(4.2, 3.2, 0.01, () => doveRelief(g)); g.at(5.6, 3.1, 0.01, () => mask(g)); return g; };
