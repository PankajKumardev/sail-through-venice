// Sail Through Venice: runtime soundscape (Web Audio, no dependencies).
//
//   const audio = new Soundscape({ base: '/audio/' });
//   button.onclick = () => audio.start();              // must be called from a user gesture
//   each frame: audio.update(dt, { speed, openness, night, rain, crowd, listener: { x, z, yaw }, engines, bells, underBridge });
//   audio.stroke(0.8); audio.bump(0.5); audio.ring(17); audio.chime();
//   audio.setMusic(0.8); audio.setAmbience(1); audio.setMuted(false);
//
// World convention: metres, y up, the listener looks along -z when yaw = 0 and yaw grows counter-clockwise seen from
// above (the three.js camera/object rotation.y convention). Pass { yawSign: -1 } to the constructor for the opposite.
// Every file is optional: a missing or undecodable file is logged once and its layer stays silent.

const FILES = {
  theme: 'theme.m4a', night: 'night.m4a',
  water: 'water.m4a', wash: 'wash.m4a', rain: 'rain.m4a', murmur: 'murmur.m4a', birds: 'birds.m4a', crickets: 'crickets.m4a', vaporetto: 'vaporetto.m4a',
  bell_large: 'bell_large.m4a', bell_medium: 'bell_medium.m4a', bell_small: 'bell_small.m4a', peal: 'peal.m4a',
  gull1: 'gull1.m4a', gull2: 'gull2.m4a', gull3: 'gull3.m4a', gull4: 'gull4.m4a', pigeons: 'pigeons.m4a',
  oar1: 'oar1.m4a', oar2: 'oar2.m4a', oar3: 'oar3.m4a', oar4: 'oar4.m4a', knock1: 'knock1.m4a', knock2: 'knock2.m4a',
  thunder: 'thunder.m4a', chime: 'chime.m4a',
};
// load order: what you hear first comes first
const PRIORITY = ['water', 'theme', 'oar1', 'oar2', 'wash', 'birds', 'murmur', 'knock1', 'chime', 'oar3', 'oar4', 'knock2', 'gull1', 'gull2', 'bell_large', 'bell_medium', 'bell_small', 'night', 'crickets', 'rain', 'vaporetto', 'gull3', 'gull4', 'peal', 'pigeons', 'thunder'];
const LOOPS = ['theme', 'night', 'water', 'wash', 'rain', 'murmur', 'birds', 'crickets', 'vaporetto'];
const SEAM = 0.03; // seconds of crossfade folded into each loop seam

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
/** equal-power pair for a crossfade position 0..1 */
const eqp = (x) => [Math.cos(clamp(x) * Math.PI / 2), Math.sin(clamp(x) * Math.PI / 2)];

export class Soundscape {
  constructor({ base = '/audio/', yawSign = 1, log = console } = {}) {
    this.base = base.endsWith('/') ? base : base + '/';
    this.yawSign = yawSign; this.log = log;
    this.buffers = {}; this.missing = new Set(); this.layers = {}; this.voices = []; this.bellVoices = [];
    this.music = 0.8; this.ambience = 1; this.muted = false; this.started = false;
    this.s = { speed: 0, openness: 0.4, night: 0, rain: 0, crowd: 0.4, underBridge: 0, listener: { x: 0, z: 0, yaw: 0 }, engines: [], bells: [] };
    this.t = 0; this.next = { gull: 6, pigeon: 40, thunder: 20, peal: 160 }; this.last = {};
  }

  // ------------------------------------------------------------------ lifecycle
  async start() {
    if (this.started) { await this.ctx?.resume?.(); return; }
    this.started = true;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) { this.log.warn?.('[soundscape] Web Audio not available'); return; }
    const ctx = (this.ctx = new AC({ latencyHint: 'playback' }));
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    // graph: [layers] -> music / amb / sfx buses -> master -> safety soft-clip -> out. (No DynamicsCompressor:
    // Chrome adds automatic make-up gain to it.) The shaper is exactly linear below -4 dBFS.
    this.out = ctx.createWaveShaper(); this.out.curve = softClip(); this.out.oversample = '2x'; this.out.connect(ctx.destination);
    this.master = this.gain(0, this.out); this.master.gain.setTargetAtTime(this.muted ? 0 : 1, ctx.currentTime + 0.05, 0.9); // 2-3 s fade in
    // trims: score masters sit at -16 LUFS, so the music bus is trimmed to keep it under the world, not on top of it
    this.musicTrim = this.gain(0.56, this.master); this.ambTrim = this.gain(0.62, this.master); this.musicBus = this.gain(this.music, this.musicTrim); this.ambBus = this.gain(this.ambience, this.ambTrim); this.sfxBus = this.gain(0.7, this.ambBus);
    // space: three generated rooms crossfaded with equal power (open basin, narrow canal, under a bridge)
    this.reverbIn = this.gain(1); this.reverbOut = this.gain(1, this.ambBus); this.rooms = {};
    for (const [k, o] of Object.entries(ROOMS)) { const c = ctx.createConvolver(); c.normalize = false; c.buffer = makeImpulse(ctx, o); const g = this.gain(0, this.reverbOut); this.reverbIn.connect(c); c.connect(g); this.rooms[k] = g; }
    // music players (day / night), each with its own fader for the crossfade
    this.musicFade = { theme: this.gain(0, this.musicBus), night: this.gain(0, this.musicBus) };
    this.mood = this.s.night > 0.5 ? 1 : 0; this.silent = { theme: 99, night: 99 };
    let manifest = {};
    try { const r = await fetch(this.base + 'manifest.json'); if (r.ok) manifest = await r.json(); } catch { /* optional: loops then fall back to a self-crossfade */ }
    this.manifest = manifest;
    this.loading = this.loadAll();
    return this.loading;
  }

  async loadAll() {
    const queue = [...PRIORITY]; const work = async () => { while (queue.length) { const k = queue.shift(); await this.load(k); this.onLoaded(k); } };
    await Promise.all([work(), work(), work()]);
    this.ready = true;
  }

  async load(key) {
    try {
      const r = await fetch(this.base + FILES[key]); if (!r.ok) throw new Error(r.status + ' ' + r.statusText);
      let buf = await this.ctx.decodeAudioData(await r.arrayBuffer());
      if (LOOPS.includes(key)) buf = this.seamless(buf, this.manifest[key]);
      this.buffers[key] = buf;
    } catch (e) { this.missing.add(key); this.log.warn?.(`[soundscape] ${FILES[key]} unavailable (${e.message || e}); continuing without it`); }
  }

  /**
   * Build an exactly periodic buffer. The files are encoded with pre/post roll around one period, so the loop
   * region [start, start+length) is independent of the AAC priming delay. The last SEAM seconds are crossfaded
   * with the audio that precedes `start`, so the wrap is continuous even with codec noise. Without a manifest
   * entry the buffer's own tail is folded onto its head.
   */
  seamless(src, m) {
    const sr = src.sampleRate, C = src.numberOfChannels, X = Math.round(SEAM * sr);
    let s = m ? Math.round(m.start * sr) : 0, L = m ? Math.round(m.length * sr) : src.length - X;
    if (s < X || s + L > src.length) { s = X; L = Math.max(X * 4, Math.min(L, src.length - X)); if (s + L > src.length) L = src.length - s; }
    const out = this.ctx.createBuffer(C, L, sr);
    for (let c = 0; c < C; c++) {
      const a = src.getChannelData(c), y = out.getChannelData(c); y.set(a.subarray(s, s + L));
      for (let i = 0; i < X; i++) { const w = (i + 1) / X, [p, q] = m ? [1 - w, w] : eqp(w); y[L - X + i] = y[L - X + i] * p + a[(m ? s - X + i : s + L + i)] * q; }
    }
    return out;
  }

  onLoaded(key) {
    const b = this.buffers[key]; if (!b) return; const ctx = this.ctx;
    if (key === 'theme' || key === 'night') { this.layers[key] = { src: this.loop(b, this.musicFade[key]) }; return; }
    if (!LOOPS.includes(key) || key === 'vaporetto') return;
    // ambient loop: source -> level -> (filter) -> panner -> amb bus, with a send into the space
    const g = this.gain(0), send = this.gain(0, this.reverbIn), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 18000; lp.Q.value = 0.5;
    g.connect(lp); lp.connect(this.ambBus); lp.connect(send);
    const src = this.loop(b, g, Math.random() * b.duration); this.layers[key] = { src, g, lp, send };
  }

  // ------------------------------------------------------------------ per frame
  update(dt, s = {}) {
    if (!this.ctx || !this.master) return; dt = clamp(num(dt, 0.016), 0, 0.25); this.t += dt;
    const S = this.s; for (const k of ['speed', 'openness', 'night', 'rain', 'crowd', 'underBridge']) if (s[k] != null) S[k] = num(s[k], S[k]);
    if (s.listener) S.listener = { x: num(s.listener.x), z: num(s.listener.z), yaw: num(s.listener.yaw) };
    if (s.engines) S.engines = s.engines; if (s.bells) S.bells = s.bells;
    const now = this.ctx.currentTime, set = (p, v, tc = 0.6) => p.setTargetAtTime(v, now, tc);
    const open = clamp(S.openness), night = clamp(S.night), rain = clamp(S.rain), crowd = clamp(S.crowd), bridge = clamp(S.underBridge), speed = Math.max(0, S.speed), day = 1 - night;
    const narrow = clamp(Math.max(1 - open, bridge));

    // music: day theme <-> nocturne, equal-power, with a long glide; a track that has been silent restarts from its top
    const want = night > 0.62 ? 1 : night < 0.38 ? 0 : this.mood; this.mood += clamp(want - this.mood, -dt / 9, dt / 9);
    const [gd, gn] = eqp(smooth(0, 1, this.mood));
    for (const [k, g] of [['theme', gd], ['night', gn]]) {
      const L = this.layers[k]; if (!L) continue; this.silent[k] = g < 0.01 ? this.silent[k] + dt : 0;
      if (g > 0.01 && L.idle) { L.src.stop(); this.layers[k] = { src: this.loop(this.buffers[k], this.musicFade[k]) }; } else L.idle = this.silent[k] > 12; set(this.musicFade[k].gain, g * (k === 'night' ? 1.12 : 1) * (1 - rain * 0.15), 1.2);
    }

    // ambient beds
    const A = (k, v, tc, cut) => { const L = this.layers[k]; if (!L) return; set(L.g.gain, v, tc); if (cut) set(L.lp.frequency, cut, 0.5); set(L.send.gain, v * lerp(0.25, 0.7, narrow), tc); };
    A('water', lerp(0.62, 0.85, narrow) * (1 + 0.25 * bridge) * (1 - 0.25 * smooth(1, 4, speed)), 0.8, lerp(9000, 16000, open));
    const mv = smooth(0.25, 3.2, speed); A('wash', 0.95 * mv, 0.35, lerp(2500, 16000, smooth(0.2, 3.5, speed)));
    if (this.layers.wash) set(this.layers.wash.src.playbackRate, 0.9 + 0.22 * clamp(speed / 4), 0.5);
    A('rain', 0.9 * smooth(0.02, 0.6, rain) * (0.55 + 0.45 * rain), 1.2, lerp(5000, 16000, rain));
    A('murmur', 0.85 * crowd * (1 - 0.55 * night) * (1 - 0.6 * rain) * lerp(1, 0.6, open), 1.5, lerp(5200, 3000, open));
    A('birds', 0.9 * day * day * (1 - 0.85 * rain) * lerp(0.75, 1, open), 2, 16000);
    A('crickets', 0.9 * smooth(0.45, 0.95, night) * (1 - 0.9 * rain) * lerp(1, 0.55, open), 2, 16000);

    // the space: crossfade the rooms with equal power, and send more as the canal narrows or a bridge closes over
    const [o, c] = eqp(1 - open), w = Math.sqrt(1 - bridge * 0.85); if (this.rooms.open) {
      set(this.rooms.open.gain, o * w * 0.3, 0.4); set(this.rooms.canal.gain, c * w * 0.48, 0.4); set(this.rooms.bridge.gain, Math.sin(bridge * Math.PI / 2) * 0.55, 0.25);
    }

    this.engines(S.engines || [], now);
    this.schedule(dt, { open, night, rain, crowd, day });
  }

  /** Positional vaporetto voices: up to three nearest engines, each a loop panned by listener yaw. */
  engines(list, now) {
    const b = this.buffers.vaporetto; if (!b) return; const near = list.map((e) => ({ e, ...this.place(e) })).filter((v) => v.dist < 260).sort((a, c) => a.dist - c.dist).slice(0, 3);
    while (this.voices.length < near.length) { const g = this.gain(0), lp = this.ctx.createBiquadFilter(), p = this.ctx.createStereoPanner(), send = this.gain(0, this.reverbIn); lp.type = 'lowpass'; g.connect(lp); lp.connect(p); p.connect(this.ambBus); lp.connect(send); this.voices.push({ g, lp, p, send, src: this.loop(b, g, Math.random() * b.duration, 0.95 + Math.random() * 0.1) }); }
    this.voices.forEach((v, i) => { const n = near[i]; const level = n ? (n.e.type === 'taxi' ? 0.7 : 1) * n.gain * 1.6 : 0; v.g.gain.setTargetAtTime(level, now, 0.4); if (!n) return; v.p.pan.setTargetAtTime(n.pan * 0.9, now, 0.15); v.lp.frequency.setTargetAtTime(n.cut * 0.6, now, 0.3); v.send.gain.setTargetAtTime(level * 0.5, now, 0.4); v.src.playbackRate.setTargetAtTime(n.e.type === 'taxi' ? 1.25 : 1, now, 1); });
  }

  /** Listener-relative pan, distance gain and an occlusion-ish low-pass for sources behind. */
  place(p) {
    const L = this.s.listener, dx = num(p.x) - L.x, dz = num(p.z) - L.z, dist = Math.hypot(dx, dz) + 1e-6, yaw = L.yaw * this.yawSign;
    const right = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / dist, front = (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / dist;
    const gain = 1 / (1 + Math.pow(Math.max(0, dist - 4) / 22, 1.25)), behind = clamp(-front);
    return { dist, pan: clamp(right, -1, 1), gain, cut: lerp(18000, 3800, behind) * lerp(1, 0.35, smooth(40, 400, dist)), front };
  }

  // ------------------------------------------------------------------ events
  schedule(dt, { open, night, rain, crowd, day }) {
    const n = this.next, t = this.t;
    if (t > n.gull) { if (day > 0.25 && rain < 0.7) this.gull(open); n.gull = t + lerp(28, 9, open) * (0.6 + Math.random() * 0.9) / Math.max(0.3, day); }
    if (t > n.pigeon) { if (day > 0.5 && crowd > 0.3 && rain < 0.3) this.play('pigeons', { gain: 0.35 + 0.3 * Math.random(), pan: Math.random() * 1.6 - 0.8, rate: 0.95 + Math.random() * 0.1, send: 0.5 }); n.pigeon = t + 45 + Math.random() * 90; }
    if (t > n.thunder) { if (rain > 0.55) this.play('thunder', { gain: 0.35 + 0.5 * rain * Math.random(), pan: Math.random() * 1.2 - 0.6, rate: 0.85 + Math.random() * 0.25, send: 0.2 }); n.thunder = t + 22 + Math.random() * 55; }
    if (t > n.peal) { const b = this.nearestBells(1)[0]; if (b && rain < 0.5) this.play('peal', { gain: 0.3 * b.gain + 0.08, pan: b.pan * 0.8, cut: b.cut, send: 0.2 }); n.peal = t + 240 + Math.random() * 300; }
  }

  gull(open) {
    const k = this.pickNew('gull', ['gull1', 'gull2', 'gull3', 'gull4']), a = Math.random() * Math.PI * 2, d = lerp(30, 90, Math.random()) * lerp(1.4, 0.8, open), L = this.s.listener;
    const v = this.place({ x: L.x + Math.cos(a) * d, z: L.z + Math.sin(a) * d });
    this.play(k, { gain: 0.6 * v.gain + 0.1, pan: v.pan, cut: v.cut, rate: 0.94 + Math.random() * 0.12, send: 0.35 });
  }

  /** Oar stroke: forcola creak, blade dip, run-off drips. power 0..1. The gondolier rows on the right. */
  stroke(power = 0.7) { const p = clamp(num(power, 0.7)); this.play(this.pickNew('oar', ['oar1', 'oar2', 'oar3', 'oar4']), { gain: 0.25 + 0.75 * p, pan: 0.32, rate: 0.95 + Math.random() * 0.08 + 0.03 * p, send: 0.6 }); }
  /** Hull contact with a wall or pole. strength 0..1. */
  bump(strength = 0.5) { const s = clamp(num(strength, 0.5)); if (s < 0.02) return; this.play(Math.random() < 0.5 ? 'knock1' : 'knock2', { gain: 0.2 + 0.85 * s, pan: Math.random() * 0.6 - 0.3, rate: 0.92 + Math.random() * 0.14 - 0.06 * s, send: 0.8 }); }
  /** Soft UI chime (photo mode, discoveries). */
  chime(gain = 0.6) { this.play('chime', { gain, bus: this.master, send: 0 }); }

  /** Mark the hour from the nearest campanili: each tower counts the hour in its own voice and time, never in sync. */
  ring(hour = new Date().getHours()) {
    const n = (((Math.round(num(hour, 12)) - 1) % 12) + 12) % 12 + 1, towers = this.nearestBells(3), now = this.ctx?.currentTime; if (now == null) return;
    const list = towers.length ? towers : [{ size: 'large', gain: 0.5, pan: -0.3, cut: 9000 }, { size: 'medium', gain: 0.3, pan: 0.5, cut: 7000 }];
    list.forEach((b, i) => {
      const size = typeof b.size === 'number' ? (b.size > 0.66 ? 'large' : b.size > 0.33 ? 'medium' : 'small') : b.size || 'medium';
      const gap = { large: 2.7, medium: 2.15, small: 1.7 }[size] || 2.2, t0 = now + 0.2 + i * (0.9 + Math.random() * 1.6);
      for (let k = 0; k < n; k++) this.play('bell_' + size, { at: t0 + k * gap * (0.97 + Math.random() * 0.06), gain: (0.85 * b.gain + 0.06) * (k === 0 ? 1 : 0.92), pan: b.pan, cut: b.cut, send: 0.25 });
    });
    if (n === 12 || hour === 19) { const b = list[0]; this.play('peal', { at: now + 0.5 + n * 2.4, gain: 0.45 * b.gain + 0.1, pan: b.pan, cut: b.cut, send: 0.2 }); }
  }

  nearestBells(k) { return (this.s.bells || []).map((b) => ({ ...b, ...this.place(b) })).sort((a, c) => a.dist - c.dist).slice(0, k); }

  // ------------------------------------------------------------------ settings
  setMusic(v) { this.music = clamp(num(v, 0.8), 0, 1.5); if (this.musicBus) this.musicBus.gain.setTargetAtTime(this.music, this.ctx.currentTime, 0.25); }
  setAmbience(v) { this.ambience = clamp(num(v, 1), 0, 1.5); if (this.ambBus) this.ambBus.gain.setTargetAtTime(this.ambience, this.ctx.currentTime, 0.25); }
  setMuted(m) { this.muted = !!m; if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.12); }
  dispose() { try { this.ctx?.close(); } catch { /* already closed */ } this.ctx = null; }
  /** loading progress 0..1 (for a UI) */
  get progress() { return (Object.keys(this.buffers).length + this.missing.size) / PRIORITY.length; }

  // ------------------------------------------------------------------ plumbing
  gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  /** Looping source over a whole (already seamless) buffer. */
  loop(buf, to, offset = 0, rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(this.ctx.currentTime + 0.02, offset % buf.duration); return s; }
  pickNew(tag, keys) { const ok = keys.filter((k) => this.buffers[k] && k !== this.last[tag]); const k = ok.length ? ok[Math.floor(Math.random() * ok.length)] : keys.find((x) => this.buffers[x]); this.last[tag] = k; return k; }
  /** One-shot through gain -> low-pass -> stereo panner, with an optional send into the space. */
  play(key, { at, gain = 1, pan = 0, rate = 1, cut = 20000, send = 0.3, bus } = {}) {
    const b = this.buffers[key], ctx = this.ctx; if (!b || !ctx) return null;
    const s = ctx.createBufferSource(), g = this.gain(gain), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; lp.type = 'lowpass'; lp.frequency.value = clamp(cut, 200, 20000); p.pan.value = clamp(pan, -1, 1);
    s.connect(g); g.connect(lp); lp.connect(p); p.connect(bus || this.sfxBus);
    if (send > 0 && !bus) { const r = this.gain(send, this.reverbIn); p.connect(r); s.onended = () => { r.disconnect(); p.disconnect(); }; } else s.onended = () => p.disconnect();
    s.start(Math.max(ctx.currentTime, at ?? 0)); return s;
  }
}

/** Transfer curve: identity up to 0.63, then a smooth knee that never exceeds 0.95. */
function softClip(n = 4096) { const c = new Float32Array(n), k = 0.63; for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a <= k ? a : k + (0.95 - k) * Math.tanh((a - k) / (0.95 - k))); } return c; }

// ------------------------------------------------------------------ generated impulse responses
// Open water: short, soft and wide. Narrow canal: two facing facades give a flutter of reflections every
// 2w/c seconds that decays into a longer tail. Under a bridge: a dense, darker, boomy vault.
const ROOMS = {
  open: { t60: 0.9, pre: 0.012, lo: 300, hi: 5000, width: 1, flutter: 0, early: [[0.021, 0.18], [0.047, 0.1]] },
  canal: { t60: 1.75, pre: 0.008, lo: 220, hi: 4200, width: 0.8, flutter: 0.034, flutterGain: 0.28, early: [[0.017, 0.3], [0.029, 0.22]] },
  bridge: { t60: 1.3, pre: 0.003, lo: 140, hi: 2600, width: 0.6, flutter: 0.011, flutterGain: 0.4, early: [[0.006, 0.45], [0.013, 0.3], [0.02, 0.22]] },
};
function makeImpulse(ctx, o) {
  const sr = ctx.sampleRate, n = Math.ceil((o.t60 * 1.15 + o.pre) * sr), buf = ctx.createBuffer(2, n, sr), p = Math.floor(o.pre * sr);
  let seed = Math.round(o.t60 * 1000) + 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
  for (let c = 0; c < 2; c++) {
    const h = buf.getChannelData(c); let lo = 0, hi = 0, hi2 = 0; const al = Math.exp(-2 * Math.PI * o.lo / sr);
    for (let i = p; i < n; i++) {
      const t = (i - p) / sr, decay = Math.pow(10, -3 * t / o.t60), x = rnd() * decay * Math.min(1, t / 0.012);
      const ah = Math.exp(-2 * Math.PI * o.hi * Math.pow(0.35, t / o.t60) / sr); hi = hi * ah + x * (1 - ah); hi2 = hi2 * ah + hi * (1 - ah); lo = lo * al + hi2 * (1 - al); h[i] = hi2 - lo;
    }
    if (o.flutter) for (let k = 1; k * o.flutter < o.t60 * 0.6; k++) { const i = p + Math.round((k * o.flutter + (c ? 0.0007 : 0)) * sr); if (i < n) { const g = o.flutterGain * Math.pow(0.72, k) * (k % 2 ? 1 : -0.8); for (let j = 0; j < 24 && i + j < n; j++) h[i + j] += g * Math.exp(-j / 5) / 3; } }
    for (const [te, g] of o.early) { const i = p + Math.round((te + (c ? 0.0009 : 0)) * sr); for (let j = 0; j < 30 && i + j < n; j++) h[i + j] += g * Math.exp(-j / 6) / 3; }
  }
  const L = buf.getChannelData(0), R = buf.getChannelData(1); let e = 0;
  for (let i = 0; i < n; i++) { const m = (L[i] + R[i]) / 2, s = (L[i] - R[i]) / 2 * o.width; L[i] = m + s; R[i] = m - s; e += L[i] * L[i] + R[i] * R[i]; }
  const g = 1 / Math.sqrt(e / 2); for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; }
  return buf;
}
