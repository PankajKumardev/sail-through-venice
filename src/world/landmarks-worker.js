import { BRIDGES } from '../models/landmarks/bridges.js'; import { MONUMENTS } from '../models/landmarks/monuments.js';
const ALL = [...BRIDGES, ...MONUMENTS];
onmessage = ({ data: { id, lod } }) => { const p = ALL.find((d) => d.id === id).build(lod).pack(); postMessage({ id, lod, geo: p }, Object.values(p).map((a) => a.buffer)); };
