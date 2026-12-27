// node tools/shot.mjs "<url or path>" out.png [--w 1400 --h 800] [--wait 45000] [--eval "js"]
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const a = process.argv.slice(2), url = a[0].startsWith('http') ? a[0] : 'http://127.0.0.1:5199' + a[0], out = a[1], opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const W = +opt('w', 1400), H = +opt('h', 800);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', `--window-size=${W},${H}`], defaultViewport: { width: W, height: H, deviceScaleFactor: 1 } });
try { const p = await b.newPage(); p.on('console', (m) => { const t = m.text(); if (!t.includes('[vite]') && !t.includes('GPU stall')) console.log('·', t.slice(0, 1500)); }); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await p.goto(url + (url.includes('?') ? '&' : '?') + `w=${W}&h=${H}`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction('window.__ready||(window.__errors&&window.__errors.length&&window.__fatal)', { timeout: +opt('wait', 60000), polling: 200 }).catch((e) => console.log('TIMEOUT', e.message));
  const ev = opt('eval', null); if (ev) console.log('eval →', JSON.stringify(await p.evaluate(ev))); await p.screenshot({ path: out, type: out.endsWith('.jpg') ? 'jpeg' : 'png' }); const er = await p.evaluate('window.__errors||[]'); if (er.length) console.log('ERRORS', er.slice(0, 4).join('\n---\n')); console.log('saved', out);
} finally { await b.close(); }
