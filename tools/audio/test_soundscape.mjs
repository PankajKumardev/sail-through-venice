// node tools/audio/test_soundscape.mjs [--out /tmp/capture.wav]
// Loads src/audio/soundscape.js in headless Chrome from the running Vite server, drives update() through day, canal,
// bridge, rain, night and engines, fires every event, records the real output and checks it. Also checks graceful
// degradation with a bad base URL.
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const URL = process.env.SV_URL || 'http://127.0.0.1:5199', out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null;
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
try {
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { const t = m.text(); if (!t.includes('[vite]')) console.log('  ·', t.slice(0, 300)); });
  await p.goto(URL + '/audio/manifest.json');
  const r = await p.evaluate(async () => {
    const { Soundscape } = await import('/src/audio/soundscape.js');
    const a = new Soundscape({ base: '/audio/' }); const t0 = performance.now(); await a.start(); const loadMs = performance.now() - t0;
    const ctx = a.ctx, rec = ctx.createScriptProcessor(4096, 2, 2), L = [], R = []; a.out.connect(rec); rec.connect(ctx.destination);
    rec.onaudioprocess = (e) => { L.push(new Float32Array(e.inputBuffer.getChannelData(0))); R.push(new Float32Array(e.inputBuffer.getChannelData(1))); };
    const marks = []; const S = { speed: 0, openness: 0.3, night: 0, rain: 0, crowd: 0.6, listener: { x: 0, z: 0, yaw: 0 }, engines: [], bells: [{ x: 80, z: -120, size: 'large' }, { x: -200, z: 40, size: 'medium' }, { x: 30, z: 300, size: 'small' }], underBridge: 0 };
    const phases = [['canal day', 6, {}], ['rowing', 6, { speed: 2.8 }], ['bridge', 4, { speed: 1.5, underBridge: 1 }], ['open basin', 5, { underBridge: 0, openness: 1, speed: 1, engines: [{ x: 30, z: -20, type: 'vaporetto' }] }], ['rain', 5, { rain: 0.9, openness: 0.5 }], ['night', 12, { rain: 0, night: 1, crowd: 0.2, engines: [] }]];
    const t1 = ctx.currentTime; let k = 0;
    for (const [name, dur, d] of phases) {
      Object.assign(S, d); marks.push([name, ctx.currentTime - t1]); const end = performance.now() + dur * 1000;
      while (performance.now() < end) { a.update(0.05, S); if (k % 30 === 5) a.stroke(0.4 + 0.5 * Math.random()); if (k % 70 === 33) a.bump(0.6); if (name === 'open basin' && k % 40 === 0) a.gull(1); k++; await new Promise((ok) => setTimeout(ok, 50)); }
      if (name === 'bridge') a.ring(3); if (name === 'canal day') a.chime();
    }
    a.setMuted(true); await new Promise((ok) => setTimeout(ok, 800)); a.setMuted(false); a.setMusic(0.5); a.setAmbience(0.7); await new Promise((ok) => setTimeout(ok, 400));
    rec.disconnect();
    const n = L.reduce((s, x) => s + x.length, 0), l = new Float32Array(n), rr = new Float32Array(n); let o = 0; for (let i = 0; i < L.length; i++) { l.set(L[i], o); rr.set(R[i], o); o += L[i].length; }
    let nan = 0, pk = 0; for (let i = 0; i < n; i++) { if (!Number.isFinite(l[i]) || !Number.isFinite(rr[i])) nan++; pk = Math.max(pk, Math.abs(l[i]), Math.abs(rr[i])); }
    const loaded = Object.keys(a.buffers), loops = Object.fromEntries(['theme', 'night', 'water', 'wash', 'rain', 'murmur', 'birds', 'crickets', 'vaporetto'].map((k) => [k, a.buffers[k] ? +a.buffers[k].duration.toFixed(3) : null]));
    // seam check on the actual runtime buffers: jump across the wrap vs typical sample-to-sample motion
    const seams = {}; for (const k of Object.keys(loops)) { const B = a.buffers[k]; if (!B) continue; const c = B.getChannelData(0), N = c.length; let s = 0; for (let i = 1; i < N; i += 7) s += Math.abs(c[i] - c[i - 1]); seams[k] = +(Math.abs(c[0] - c[N - 1]) / (s / (N / 7))).toFixed(2); }
    // graceful degradation
    const bad = new Soundscape({ base: '/nope/', log: { warn: () => {} } }); await bad.start(); bad.update(0.1, S); bad.stroke(1); bad.bump(1); bad.ring(5); bad.chime(); const badOk = bad.missing.size;
    const enc = (x) => { const s = 2000; let str = ''; for (let i = 0; i < x.length; i += s) str += String.fromCharCode(...new Uint8Array(x.buffer, i * 4, Math.min(s, x.length - i) * 4)); return btoa(str); };
    return { sr: ctx.sampleRate, loadMs, loaded, missing: [...a.missing], loops, seams, n, nan, pk, marks, badOk, state: ctx.state, l: enc(l), r: enc(rr) };
  });
  ok(errs.length === 0, `no page errors ${errs.join(' | ')}`); ok(r.missing.length === 0, `all ${r.loaded.length} files decoded in ${(r.loadMs / 1000).toFixed(2)} s (ctx ${r.sr} Hz, ${r.state})`);
  ok(Object.values(r.loops).every(Boolean), 'loop buffers ' + JSON.stringify(r.loops)); ok(Object.values(r.seams).every((v) => v < 4), 'seam jump / mean step ' + JSON.stringify(r.seams));
  ok(r.nan === 0, `no NaN in ${(r.n / r.sr).toFixed(1)} s of output`); ok(r.pk < 0.9, `output peak ${(20 * Math.log10(r.pk)).toFixed(2)} dBFS`); ok(r.badOk === Object.keys(r.loops).length + 17, `missing-file mode survives (${r.badOk} files absent, no throw)`);
  console.log('phases', r.marks.map(([n, t]) => `${n}@${t.toFixed(1)}`).join(' '));
  if (out) { const dec = (s) => new Float32Array(Uint8Array.from(Buffer.from(s, 'base64')).buffer); const l = dec(r.l), rr = dec(r.r), n = l.length, B = Buffer.alloc(44 + n * 8); B.write('RIFF', 0); B.writeUInt32LE(36 + n * 8, 4); B.write('WAVEfmt ', 8); B.writeUInt32LE(16, 16); B.writeUInt16LE(3, 20); B.writeUInt16LE(2, 22); B.writeUInt32LE(r.sr, 24); B.writeUInt32LE(r.sr * 8, 28); B.writeUInt16LE(8, 32); B.writeUInt16LE(32, 34); B.write('data', 36); B.writeUInt32LE(n * 8, 40); for (let i = 0; i < n; i++) { B.writeFloatLE(l[i], 44 + i * 8); B.writeFloatLE(rr[i], 48 + i * 8); } fs.writeFileSync(out, B); fs.writeFileSync(out + '.json', JSON.stringify(r.marks)); console.log('wrote', out); }
} finally { await b.close(); }
process.exit(fail ? 1 : 0);
