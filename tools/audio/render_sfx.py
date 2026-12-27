"""Environmental sound for Sail Through Venice: physical/procedural synthesis plus free field recordings.
  python tools/audio/render_sfx.py [name ...]      renders to public/audio/*.m4a and updates manifest.json
Every loop is built on a circular buffer, so it has no seam; files carry pre/post roll for AAC padding.
"""
import json, os, subprocess, sys, tempfile
import numpy as np
from scipy import signal
from fetch_sources import SOURCES, path as src_path
SR = 48000; ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); OUT = os.environ.get('SV_OUT') or os.path.join(ROOT, 'public', 'audio')
PRE, POST = int(.15 * SR), int(.45 * SR); TAU = 2 * np.pi; db = lambda x: 10 ** (x / 20)

# ------------------------------------------------------------------ helpers
def load(key, a=0, b=None, ch=2):
    c = ['ffmpeg', '-v', 'error', '-ss', str(a)] + (['-t', str(b - a)] if b else []) + ['-i', src_path(key), '-f', 'f32le', '-ac', str(ch), '-ar', str(SR), '-']
    return np.frombuffer(subprocess.run(c, capture_output=True, check=True).stdout, np.float32).reshape(-1, ch).T.astype(np.float64)
def filt(x, kind, f, order=2): return signal.sosfilt(signal.butter(order, f, kind, fs=SR, output='sos'), x)
def shelf(x, f, g, high=True):
    A, w = 10 ** (g / 40), TAU * f / SR; c, r = np.cos(w), 2 * np.sqrt(A) * np.sin(w) / 2 * np.sqrt(2); h = 1 if high else -1
    b = [A * ((A + 1) + h * (A - 1) * c + r), -2 * h * A * ((A - 1) + h * (A + 1) * c), A * ((A + 1) + h * (A - 1) * c - r)]; a = [(A + 1) - h * (A - 1) * c + r, 2 * h * ((A - 1) - h * (A + 1) * c), (A + 1) - h * (A - 1) * c - r]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x)
def peak(x, f, q, g):
    A, w = 10 ** (g / 40), TAU * f / SR; al = np.sin(w) / 2 / q; return signal.lfilter(np.array([1 + al * A, -2 * np.cos(w), 1 - al * A]) / (1 + al / A), np.array([1, -2 * np.cos(w) / (1 + al / A), (1 - al / A) / (1 + al / A)]), x)
def cnoise(rng, n, shape):
    """Perfectly periodic noise with magnitude response shape(f)."""
    f = np.fft.rfftfreq(n, 1 / SR); X = shape(np.maximum(f, 1)) * (rng.normal(size=len(f)) + 1j * rng.normal(size=len(f))); X[0] = 0; x = np.fft.irfft(X, n); return x / x.std()
def band(lo, hi, s=2): return lambda f: 1 / np.sqrt((1 + (lo / f) ** (2 * s)) * (1 + (f / hi) ** (2 * s)))
def ccurve(rng, n, rate, lo=0., hi=1.):
    """Periodic smooth random control signal."""
    k = max(3, int(round(n / SR * rate))); v = rng.uniform(lo, hi, k); t = np.arange(n) * k / n; i = t.astype(int); u = t - i; u = u * u * (3 - 2 * u); return v[i % k] * (1 - u) + v[(i + 1) % k] * u
def cadd(buf, y, t, g=1., pan=0.):
    n = buf.shape[1]; i = (int(t * SR) + np.arange(len(y))) % n; a = (pan + 1) * np.pi / 4; np.add.at(buf[0], i, y * g * np.cos(a) * 1.414); np.add.at(buf[1], i, y * g * np.sin(a) * 1.414)
def add(buf, y, t, g=1.): i = int(t * SR); m = min(len(y), buf.shape[-1] - i); buf[..., i:i + m] += y[..., :m] * g
def bubble(rng, f, amp=1., xi=.1):
    """Minnaert bubble (van den Doel): damped sine whose pitch rises as it nears the surface."""
    r = 3 / f; d = .13 / r + .0072 * r ** -1.5; n = int(min(.35, 7 / d) * SR); t = np.arange(n) / SR; y = np.sin(TAU * f * (t + .5 * xi * d * t * t)) * np.exp(-d * t); a = min(n, int(.0007 * SR) + 1); y[:a] *= np.linspace(0, 1, a); return amp * y
def ir(seed=1, t60=1.1, lo=200, hi=5000, pre=.008, early=()):
    out = []
    for c in range(2):
        r = np.random.default_rng(seed + c); n = int(t60 * 1.3 * SR); t = np.arange(n) / SR; h = r.normal(size=n) * 10 ** (-3 * t / t60); h = filt(filt(h, 'hp', lo), 'lp', hi, 1); h[int(t60 * .45 * SR):] = filt(h, 'lp', hi * .45, 1)[int(t60 * .45 * SR):]; h *= np.minimum(1, t / .02); h /= np.sqrt((h ** 2).sum()); h = np.concatenate([np.zeros(int(pre * SR)), h])
        for (te, g) in early: h[int((te + c * .0013) * SR)] += g
        out.append(h)
    return out
def rev(x, h, wet, dry=1., circ=False):
    x = np.atleast_2d(x); x = np.vstack([x, x]) if len(x) == 1 else x; n = x.shape[1]; out = []
    for c in range(2):
        y = signal.fftconvolve(x[c], h[c])
        if circ: z = y[:n].copy(); k = len(y) - n; z[:min(n, k)] += y[n:n + min(n, k)]; y = z
        else: x_ = np.pad(x[c], (0, len(y) - n)); out.append(x_ * dry + y * wet); continue
        out.append(x[c] * dry + y * wet)
    return np.array(out)
def circ(x, n, xf=3.):
    """Turn a recording into a circular buffer of n samples with an equal-power seam."""
    k = int(xf * SR); assert x.shape[1] >= n + k, (x.shape, n + k); y = x[:, :n].copy(); w = np.linspace(0, np.pi / 2, k); y[:, :k] = x[:, :k] * np.sin(w) + x[:, n:n + k] * np.cos(w); return y
def denoise(x, amount=1.6, floor=.05, q=25):
    """Spectral gate against the stationary background of a field recording."""
    f, t, Z = signal.stft(x, SR, nperseg=1024, noverlap=768); M = np.abs(Z); N = np.percentile(M, q, axis=1, keepdims=True) * amount; G = np.maximum(floor, 1 - (N / (M + 1e-12)) ** 1.5); G = signal.convolve2d(G, np.outer([.25, .5, .25], [.2, .2, .2, .2, .2]), 'same', 'symm'); return signal.istft(Z * G, SR, nperseg=1024, noverlap=768)[1][:len(x)]
def tame(x, thr_db=8., win=.02):
    """Pull isolated transients back towards the local median level (footsteps, clinks)."""
    e = np.sqrt(np.convolve((x ** 2).mean(0), np.ones(int(win * SR)) / int(win * SR), 'same')) + 1e-9; m = np.median(e); g = np.minimum(1, (m * db(thr_db) / e) ** .75); k = signal.windows.hann(int(.03 * SR)); return x * np.convolve(g, k / k.sum(), 'same')
def fade(x, a, b): n = x.shape[-1]; i, o = int(a * SR), int(b * SR); x = x.copy(); x[..., :i] *= np.sin(np.linspace(0, np.pi / 2, i)) ** 2; x[..., n - o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2; return x
def lufs(x):
    x = np.atleast_2d(x); k = signal.lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x); k = signal.lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], k); p = np.concatenate([[0], np.cumsum((k ** 2).sum(0))]); w = min(int(.4 * SR), x.shape[1] - 1); i = np.arange(0, x.shape[1] - w, SR // 10); e = (p[i + w] - p[i]) / w; e = e[e > 1e-7]; e = e[e > e.mean() * .1]; return -.691 + 10 * np.log10(e.mean() + 1e-12)
def lim(x, c=.7): return np.tanh(x / c * .9) * c / .9 if np.abs(x).max() > c else x

man = {}
def save(name, x, kbps, level=None, pk=None, loop=False):
    x = np.atleast_2d(x) - np.atleast_2d(x).mean(1, keepdims=True)
    if level is not None: x = x * db(level - lufs(x)); x = lim(x)
    if pk is not None: x = x * pk / np.abs(x).max()
    assert np.isfinite(x).all() and np.abs(x).max() < 1, name
    n = x.shape[1]
    if loop: i = (np.arange(-PRE, n + POST)) % n; man[name] = {'start': PRE / SR, 'length': n / SR}; y = x[:, i]
    else: man[name] = {'duration': round(n / SR, 3)}; y = x
    f = tempfile.mktemp('.f32'); y.T.astype(np.float32).tofile(f); os.makedirs(OUT, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(len(y)), '-i', f, '-c:a', 'aac_at', '-aac_at_mode', 'cvbr', '-b:a', f'{kbps}k', '-movflags', '+faststart', '-map_metadata', '-1', os.path.join(OUT, name + '.m4a')], check=True); os.remove(f)
    print(f"{name:12} {n/SR:7.2f}s ch{len(y)} peak {20*np.log10(np.abs(x).max()):6.1f} dB  {lufs(x):6.1f} LUFS  {os.path.getsize(os.path.join(OUT, name + '.m4a'))//1024} KB")

# ------------------------------------------------------------------ water
def wave(rng, buf, t, size, bright, pan, dur):
    """One small wave meeting a surface: noise surge, bubble cluster, a deep 'glop' and trickling run-off."""
    n = int(dur * 1.9 * SR); x = np.arange(n) / SR; at = dur * rng.uniform(.18, .3); e = np.where(x < at, (x / at) ** 1.7, np.exp(-(x - at) / (dur * .3)))
    lo = filt(rng.normal(size=n), 'bp', [220, 620], 1); mi = filt(rng.normal(size=n), 'bp', [600 * bright, 1700 * bright], 1); hi = filt(filt(rng.normal(size=n), 'bp', [1700 * bright, 3900 * bright], 1), 'lp', 5000, 2)
    y = (lo * e * .85 + mi * e ** 1.6 * .62 + hi * e ** 2.4 * .24) * .22 * size
    cadd(buf, fade(y, .01, .12), t, 1, pan)
    for _ in range(int(rng.poisson(46 * size * dur))):
        u = at + dur * .42 * rng.gamma(1.6, .55) - dur * .12; f = np.exp(rng.normal(np.log(820 * bright), .5)); cadd(buf, bubble(rng, np.clip(f, 260, 4200), rng.gamma(1.2, .07) * size * (700 / f) ** .3), t + max(0, u), 1, np.clip(pan + rng.normal() * .22, -.95, .95))
    for _ in range(rng.integers(1, 4)): cadd(buf, bubble(rng, rng.uniform(170, 400), .15 * size * rng.uniform(.4, 1), .06), t + at * rng.uniform(.8, 2.4), 1, pan * .7)

def water():
    rng = np.random.default_rng(3); L = 40; n = L * SR; b = np.zeros((2, n))
    t = .3
    while t < L - .6: wave(rng, b, t, rng.uniform(.45, 1), 1.12, .5 + rng.normal() * .12, rng.uniform(.9, 1.7)); t += rng.uniform(1.5, 3.3)   # stone, right
    t = 1.2; h = np.zeros((2, n))
    while t < L - .5: wave(rng, h, t, rng.uniform(.4, .85), .72, -.42 + rng.normal() * .1, rng.uniform(.7, 1.4)); t += rng.uniform(1.2, 2.8)      # hull, left
    for f, q, g in ((178, 5, 5), (312, 6, 4), (505, 6, 2)): h = np.array([peak(np.tile(c, 2), f, q, g)[n:] for c in h])
    bed = np.array([cnoise(rng, n, lambda f: band(180, 1500, 1)(f) / f ** .35) * ccurve(rng, n, .5, .35, 1) for _ in range(2)]) * .02
    for _ in range(70): cadd(b, bubble(rng, np.exp(rng.uniform(np.log(700), np.log(2600))), rng.gamma(1.3, .035)), rng.uniform(0, L), 1, rng.uniform(-.8, .8))
    r = tame(filt(filt(load('docks', 4, 4 + L + 3.2), 'hp', 260), 'lp', 5200), 9); r = circ(r, n); r *= .02 / r.std()
    x = rev(b + h * 1.05 + bed + r, ir(4, .75, 250, 4200, early=((.011, .3), (.023, .2), (.037, .14))), .3, 1, True)
    save('water', x, 112, level=-25, loop=True)

def wash():
    rng = np.random.default_rng(8); L = 30; n = L * SR; b = np.zeros((2, n)); sur = ccurve(rng, n, .8, .45, 1)
    for c in range(2):
        fast = ccurve(rng, n, 7, .6, 1); b[c] += cnoise(rng, n, lambda f: band(240, 900, 1)(f)) * sur * fast * .055 + cnoise(rng, n, lambda f: band(900, 2600, 1)(f)) * sur ** 1.8 * ccurve(rng, n, 11, .4, 1) * .036 + cnoise(rng, n, lambda f: band(2600, 6500, 1)(f)) * sur ** 2.6 * ccurve(rng, n, 14, .3, 1) * .015 + cnoise(rng, n, band(70, 210, 1)) * ccurve(rng, n, 2, .5, 1) * .022
    for t in rng.uniform(0, L, 150 * L):
        if rng.random() < sur[int(t * SR)]: f = np.clip(np.exp(rng.normal(np.log(900), .55)), 240, 5000); cadd(b, bubble(rng, f, rng.gamma(1.1, .045) * (700 / f) ** .35), t, 1, rng.uniform(-.85, .85))
    b = np.array([filt(np.tile(c, 2), 'lp', 5200, 2)[n:] for c in b]); save('wash', rev(b, ir(9, .5, 250, 4500), .18, 1, True), 104, level=-24, loop=True)

def rain():
    rng = np.random.default_rng(12); L = 32; n = L * SR
    r = circ(tame(shelf(filt(load('rain', 60, 60 + L + 3.2), 'hp', 170), 4800, -5), 9), n); r *= .05 / r.std(); b = np.zeros((2, n))
    for t in rng.uniform(0, L, 85 * L): f = np.clip(np.exp(rng.normal(np.log(2300), .42)), 900, 7000); cadd(b, bubble(rng, f, rng.gamma(.9, .03), .14), t, 1, rng.uniform(-.95, .95))  # on water
    tick = [fade(filt(rng.normal(size=260) * np.exp(-np.arange(260) / rng.uniform(10, 45)), 'bp', [rng.uniform(800, 1900), rng.uniform(3500, 6500)], 1), 0, .001) for _ in range(60)]
    for t in rng.uniform(0, L, 150 * L): cadd(b, tick[rng.integers(60)], t, rng.gamma(.8, .05), rng.uniform(-.95, .95))                       # on stone
    bed = np.array([cnoise(rng, n, lambda f: band(500, 5200, 1)(f) / f ** .25) * ccurve(rng, n, .4, .75, 1) for _ in range(2)]) * .02
    save('rain', rev(r + b + bed, ir(13, .9, 300, 5000), .2, 1, True), 112, level=-24, loop=True)

# ------------------------------------------------------------------ people, birds, night
def murmur():
    L = 44; n = L * SR; h = ir(21, 1.5, 220, 2600, .02, early=((.03, .3), (.052, .22))); out = np.zeros((2, n))
    for key, a, g, pan in (('trattoria', 2, 1, -.35), ('trattoria', 62, .85, .4), ('trattoria', 110, .7, .05), ('campo', 118, .45, 0)):
        x = load(key, a, a + L + 3.2); x = tame(np.array([filt(filt(c, 'hp', 190), 'lp', 2300, 2) for c in x]), 7); x = circ(x, n); x /= x.std(); gl, gr = np.cos((pan + 1) * np.pi / 4) * 1.41, np.sin((pan + 1) * np.pi / 4) * 1.41; out += np.array([x[0] * gl, x[1] * gr]) * g
    x = rev(out, h, .75, .55, True); save('murmur', np.array([shelf(c, 1800, -3) for c in x]), 88, level=-27, loop=True)

def birds():
    rng = np.random.default_rng(31); L = 46; n = L * SR; b = np.zeros((2, n)); far = np.zeros((2, n))
    clip = lambda k, a, z, lo=2600: (lambda y: fade(y / (np.sqrt(np.convolve(y ** 2, np.ones(4800) / 4800, 'same')).max() + 1e-9), .25, .5))(filt(filt(denoise(load(k, a, z, 1)[0], 2.0, .02), 'hp', lo, 4), 'lp', 7200, 2))
    S = [clip('swift1', 5.2, 9.8), clip('swift2', 20, 31), clip('swift2', 4, 13), clip('swift3', .4, 5.4), clip('swift4', .5, 6.8), clip('swift1', .2, 5)]
    for k, t, g, p0, p1 in ((0, 3, .42, -.8, .5), (4, 13.5, .2, .6, -.4), (3, 24, .3, .8, -.3), (2, 31, .2, -.9, .3), (5, 42, .16, .4, -.6)):
        y = S[k]; m = len(y); u = np.linspace(0, 1, m); a = (p0 + (p1 - p0) * u + 1) * np.pi / 4; e = .35 + .65 * np.sin(np.pi * u) ** 1.2; q = signal.resample_poly(y, 100, 100); i = (int(t * SR) + np.arange(m)) % n; np.add.at(far[0], i, q * e * np.cos(a) * g); np.add.at(far[1], i, q * e * np.sin(a) * g)
    sp = clip('sparrow', .2, 20.2, 1700); sp = filt(sp, 'lp', 7000); cadd(b, fade(sp[int(1 * SR):int(9 * SR)], .5, 1), 7, .15, .5); cadd(b, fade(sp[int(10 * SR):int(19 * SR)], .5, 1), 19, .12, -.45); cadd(b, fade(sp[int(4 * SR):int(12 * SR)], .5, 1), 35, .13, .35)
    air = np.array([cnoise(rng, n, lambda f: band(150, 700, 1)(f) / f ** .5) * ccurve(rng, n, .3, .6, 1) for _ in range(2)]) * .007
    x = rev(far, ir(33, 1.6, 900, 5200, .03, early=((.05, .25), (.083, .2))), .55, .5, True) + rev(b, ir(35, .9, 700, 5200, .015), .35, .8, True) + air
    save('birds', x, 96, level=-30, loop=True)

def crickets():
    rng = np.random.default_rng(41); L = 38; n = L * SR; b = np.zeros((2, n)); near = lambda k, a, z, lo, hi: (lambda y: fade(y / (np.sqrt(np.convolve(y ** 2, np.ones(4800) / 4800, 'same')).max() + 1e-9), .08, .1))(filt(filt(denoise(load(k, a, z, 1)[0], 2.2, .01), 'hp', lo, 4), 'lp', hi, 8))
    c1 = near('cricket', 1.3, 19.5, 3400, 5600); c2 = near('treecricket', .6, 5.1, 2300, 3700)
    cadd(b, c1, 2, .22, -.6); cadd(b, signal.resample_poly(c1, 104, 100), 20.5, .16, .7); cadd(b, signal.resample_poly(c1, 97, 100), 10, .07, .25)
    for t, g, p in ((0, .13, .55), (6.2, .1, -.3), (11.5, .13, .5), (17.3, .09, -.7), (23, .12, .4), (28.6, .1, -.2), (33.2, .12, .6)): cadd(b, c2, t, g, p)
    # a distant chorus of synthesised tree crickets: soft pulsed trills, each with its own pitch and pulse rate
    for k in range(9):
        f, pr, p, g = rng.uniform(2650, 3250), rng.uniform(38, 52), rng.uniform(-.95, .95), rng.uniform(.012, .03); t = np.arange(n) / SR; cyc = lambda r: np.round(r * L) / L; y = np.sin(TAU * cyc(f) * t + .6 * np.sin(TAU * cyc(.11 + .03 * k) * t)) * (.5 - .5 * np.cos(TAU * cyc(pr) * t)) ** 1.5 * np.clip(ccurve(rng, n, .45, -.7, 1.3), 0, 1); cadd(b, y, 0, g, p)
    air = np.array([cnoise(rng, n, lambda f: band(90, 420, 1)(f) / f ** .4) * ccurve(rng, n, .25, .6, 1) for _ in range(2)]) * .02 + np.array([cnoise(rng, n, band(400, 1600, 1)) * ccurve(rng, n, .4, .3, 1) for _ in range(2)]) * .0035
    for _ in range(26): cadd(b, bubble(rng, rng.uniform(350, 1100), rng.gamma(1.2, .018)), rng.uniform(0, L), 1, rng.uniform(-.7, .7))
    save('crickets', rev(b, ir(43, 1.2, 500, 4200, .02), .4, .7, True) + air, 88, level=-30, loop=True)

# ------------------------------------------------------------------ bells
def bell(rng, f, dur, size):
    """Minor-third bell. f is the strike note (prime); partials are true bell ratios, each a slightly split doublet that beats."""
    P = [(.5, .55, 1.), (1., .62, .62), (1.183, .8, .5), (1.506, .34, .33), (2., 1., .36), (2.514, .3, .22), (2.662, .34, .2), (3.011, .42, .17), (4.166, .36, .11), (5.433, .26, .075), (6.796, .18, .055), (8.215, .12, .042), (9.72, .07, .03)]
    n = int(dur * SR); t = np.arange(n) / SR; y = np.zeros(n); T = dict(large=17, medium=11, small=7)[size]
    for r, a, d in P:
        fr = f * r * (1 + rng.normal() * .0012); T60 = T * d ** .85 + .1; sp = rng.uniform(.12, .55) * (1 if r > .6 else .5); e = np.exp(-6.91 * t / T60); a = a * (1 if fr < 7000 else .3) * (.82 if r == .5 else 1)
        y += a * e * (np.sin(TAU * (fr - sp / 2) * t + rng.uniform(0, 6)) * .6 + np.sin(TAU * (fr + sp / 2) * t + rng.uniform(0, 6)) * .4) * (1 - np.exp(-t / (.012 if r <= 1 else .0025)))
    k = int(.06 * SR); y[:k] += filt(rng.normal(size=k), 'bp', [f * 3.5, min(f * 16, 9000)], 1) * np.exp(-np.arange(k) / (.006 * SR)) * .35  # clapper
    y = filt(y, 'hp', max(45, f * .4)); wet = rev(y, ir(int(f), 2.2, 160, 2600, .045, early=((.06, .22), (.11, .16), (.19, .1))), .3, .85)
    return fade(np.array([filt(c, 'lp', 5200, 1) for c in wet])[:, :n].mean(0), 0, dur * .35)
def bells():
    rng = np.random.default_rng(51); save('bell_large', bell(rng, 110., 11, 'large'), 80, pk=.7); save('bell_medium', bell(rng, 164.8, 8.5, 'medium'), 80, pk=.7); save('bell_small', bell(rng, 293.7, 6, 'small'), 72, pk=.7)
    x = load('noonbells', 262.6, 284.6); x = np.array([filt(filt(c, 'hp', 170), 'lp', 3600, 1) for c in x]); save('peal', fade(rev(x, ir(55, 2.2, 200, 2400, .05), .35, .85)[:, :int(23 * SR)], 2.4, 5.5), 88, level=-24)

# ------------------------------------------------------------------ one-shots
def gulls():
    A = lambda k, a, z: filt(filt(denoise(load(k, max(0, a - .6), z + .6, 1)[0], 1.8, .02), 'hp', 600, 3), 'lp', 4600, 2)[int(.5 * SR):-int(.5 * SR)]
    for i, y in enumerate((A('gullB', 2.35, 2.76), A('gullB', 7.0, 9.3), A('gullA', 11.14, 13.41), A('gullB', 18.1, 24.95))):
        y = fade(y, .02, .08); y = np.pad(y, (0, int(1.3 * SR))); w = rev(y, ir(60 + i, 1.6, 500, 3600, .04, early=((.07, .22), (.13, .14))), .4, .8)[:, :len(y)]; save(f'gull{i+1}', fade(w.mean(0), .005, .5), 72, pk=.6)

def pigeons():
    rng = np.random.default_rng(71); out = np.zeros((2, int(3.4 * SR)))
    for b in range(4):
        t, rate, pan, g = .03 + rng.gamma(1.6, .14), rng.uniform(8.5, 10.5), rng.uniform(-.8, .8), rng.uniform(.5, 1); whis = rng.uniform(1500, 2300); k = 0
        while t < rng.uniform(1.5, 2.6):
            far = np.exp(-k * .1) * g; n = int(rng.uniform(.05, .07) * SR); e = np.sin(np.linspace(0, np.pi, n)) ** 1.5; y = filt(rng.normal(size=n), 'bp', [260, 1100], 2) * e ** 1.6 * .9 + filt(rng.normal(size=n), 'bp', [1200, 3600], 2) * e ** 3 * .22 + np.sin(TAU * whis * np.arange(n) / SR * (1 + .06 * e)) * e ** 2 * .018
            if k < 7: m = int(.014 * SR); y[:m] += filt(rng.normal(size=m), 'bp', [650, 2800], 2) * np.exp(-np.arange(m) / 90) * 1.5  # wing clap on take-off
            cadd(out, y, t, far, np.clip(pan + k * .03, -.95, .95)); t += 1 / rate * rng.uniform(.93, 1.07); k += 1
    save('pigeons', fade(rev(out, ir(73, 1., 300, 4000, .015), .35)[:, :int(3.4 * SR)], 0, .6), 88, pk=.6)

def oars():
    for v in range(4):
        rng = np.random.default_rng(80 + v); n = int(2.7 * SR); x = np.zeros((2, n)); y = np.zeros(int(.6 * SR)); t = .01; f = rng.uniform(34, 50)  # stick-slip of oar in the walnut forcola
        while t < .42: u = t / .42; i = int(t * SR); m = min(200, len(y) - i); y[i:i + m] += np.exp(-np.arange(m) / 22) * np.sin(np.pi * u) ** 1.2 * rng.uniform(.5, 1); t += 1 / (f * (1 + 1.3 * u) * rng.uniform(.88, 1.12))
        c = sum(signal.sosfilt(signal.butter(1, [q * .955, q * 1.045], 'bp', fs=SR, output='sos'), y) * g for q, g in ((235 + 14 * v, 1), (410 + 20 * v, .9), (690 + 25 * v, .7), (1130, .5), (1720, .28)))
        cadd(x, c / np.abs(c).max(), .0, .17, -.15)
        t0 = .34 + rng.uniform(-.04, .06); m = int(.75 * SR); s = np.arange(m) / SR; e = np.minimum(1, s / .05) * np.exp(-s / .15); sp = filt(rng.normal(size=m), 'bp', [240, 1000], 2) * e * .42 + filt(rng.normal(size=m), 'bp', [1000, 3200], 2) * e ** 2.2 * .13; cadd(x, sp, t0, .42, .1)
        cadd(x, bubble(rng, rng.uniform(140, 210), .42, .05), t0 + .05, 1, .05)
        for _ in range(130): q = np.clip(np.exp(rng.normal(np.log(640), .55)), 200, 3200); cadd(x, bubble(rng, q, rng.gamma(1.3, .075) * (640 / q) ** .25), t0 + .04 + rng.gamma(1.5, .11), 1, rng.normal() * .3)
        w = int(.9 * SR); e = np.sin(np.linspace(0, np.pi, w)) ** 1.6; cadd(x, filt(rng.normal(size=w), 'bp', [200, 700], 2) * e, t0 + .1, .1, 0)  # the pull
        td = 1.25 + rng.uniform(-.05, .15)
        for k in range(15): cadd(x, bubble(rng, np.exp(rng.uniform(np.log(850), np.log(2700))), .12 * np.exp(-k * .1) * rng.uniform(.4, 1), .13), td, 1, rng.uniform(-.1, .5)); td += rng.gamma(2, .02 + .004 * k)
        save(f'oar{v+1}', fade(rev(x, ir(90 + v, .8, 250, 4200, .008, early=((.013, .22), (.027, .15))), .28)[:, :n], .002, .5), 88, pk=.6)

def knocks():
    for v, (modes, tone) in enumerate((([(88, 1, .16), (161, .8, .12), (243, .55, .09), (372, .4, .07), (565, .22, .045), (880, .1, .03)], 900), ([(104, 1, .12), (196, .7, .09), (318, .5, .07), (490, .36, .05), (760, .25, .035), (1290, .14, .022)], 1900))):
        rng = np.random.default_rng(100 + v); n = int(1.6 * SR); x = np.zeros((2, n)); t = np.arange(int(.7 * SR)) / SR
        for t0, g in ((.004, 1), (.19 + .05 * v, .3)): y = sum(a * np.sin(TAU * f * (1 + rng.normal() * .01) * t + rng.uniform(0, 1)) * np.exp(-t / d) for f, a, d in modes) * np.minimum(1, t / .003); k = int(.03 * SR); y[:k] += filt(rng.normal(size=k), 'lp', tone, 1) * np.exp(-np.arange(k) / (.005 * SR)) * .6; cadd(x, y, t0, g * .4, 0)
        for _ in range(16): cadd(x, bubble(rng, np.exp(rng.normal(np.log(520), .4)), rng.gamma(1.3, .03)), .15 + rng.gamma(1.6, .18), 1, rng.normal() * .3)
        save(f'knock{v+1}', fade(rev(x, ir(105 + v, .7, 150, 3000, .008), .25)[:, :n], .001, .4).mean(0), 72, pk=.65)

def vaporetto():
    rng = np.random.default_rng(111); fire = 31.0; L = 14; n = L * SR; cyl = rng.uniform(.75, 1.1, 6); y = np.zeros((2, n)); N = int(fire * L)  # six cylinders, four-stroke, about 620 rpm
    for k in range(N):
        t = k / fire + rng.normal() * .0009; a = cyl[k % 6] * rng.uniform(.88, 1.08); m = int(.11 * SR); s = np.arange(m) / SR; p = sum(g * np.sin(TAU * f * s) * np.exp(-s / d) for f, g, d in ((52, 1, .03), (93, .75, .022), (148, .5, .016), (236, .3, .011), (418, .16, .007))); p = p + filt(rng.normal(size=m), 'bp', [180, 1300], 1) * np.exp(-s / .012) * .45; cadd(y, p, t % L, a * .3, 0)
    r = load('vaporetto', 74, 74 + L + 3.2); r = circ(tame(np.array([filt(filt(c, 'hp', 42), 'lp', 1900, 1) for c in r]), 6), n); r *= .11 / r.std(); w = cnoise(rng, n, lambda f: band(300, 1500, 1)(f)) * ccurve(rng, n, 3, .3, 1) * .035
    x = (y / y.std() * .1 + r + w).mean(0); save('vaporetto', filt(np.tile(x, 2), 'lp', 2600, 1)[n:], 80, level=-24, loop=True)

def thunder():
    rng = np.random.default_rng(121); n = int(11 * SR); x = np.zeros((2, n)); t = np.arange(n) / SR
    for c in range(2):
        e = np.zeros(n)
        for t0, a, d in ((.35, .5, 1.1), (1.1, 1, 1.5), (2.3, .6, 1.4), (3.6, .75, 2.), (5.4, .35, 2.2)): t1 = t0 + c * .03; e += a * np.where(t > t1, (1 - np.exp(-(t - t1) / .18)) * np.exp(-(t - t1) / d), 0)
        wob = .35 + .65 * np.abs(cnoise(rng, n, band(.8, 7, 1))); x[c] = (filt(rng.normal(size=n), 'bp', [32, 95], 1) * 1.2 + filt(rng.normal(size=n), 'bp', [90, 260], 1) * e * .8) * e * wob
    x = np.array([filt(c, 'lp', 420, 2) for c in x]); m = x.mean(0); x = x * .5 + m * .6; save('thunder', fade(rev(x, ir(123, 3., 40, 400, .03), .5)[:, :n], .2, 3.5), 72, pk=.65)

def chime():
    n = int(1.7 * SR); t = np.arange(n) / SR; x = np.zeros((2, n))
    for t0, f, g, p in ((0, 587.33, .8, -.2), (.095, 880., 1, .2), (.19, 1174.66, .55, .05)): y = sum(a * np.sin(TAU * f * r * t) * np.exp(-t / d) for r, a, d in ((1, 1, .34), (2.0, .16, .2), (3.98, .1, .07), (.5, .12, .3))) * (1 - np.exp(-t / .0035)); cadd(x, y[:n - int(t0 * SR)], t0, g * .3, p)
    save('chime', fade(rev(x, ir(131, 1., 400, 3800, .01), .3)[:, :n], 0, .6), 88, pk=.42)

ALL = dict(water=water, wash=wash, rain=rain, murmur=murmur, birds=birds, crickets=crickets, bells=bells, gulls=gulls, pigeons=pigeons, oars=oars, knocks=knocks, vaporetto=vaporetto, thunder=thunder, chime=chime)
def credits():
    lines = ['# Audio credits', '', 'The score (`theme.m4a`, `night.m4a`, `showcase.wav`) is an original composition, "Acqua d\'oro", synthesised from scratch by `tools/audio/render_music.mjs`. No samples and no pre-existing melodies are used.', '', 'Sound effects are synthesised by `tools/audio/render_sfx.py`, except for the layers below, which are edited from free field recordings (filtered, denoised, layered, looped).', '', '| Used in | Recording | Author | Licence | Source |', '|---|---|---|---|---|']
    lines += [f'| {u} | {t} | {a} | {l} | {p} |' for f, _, t, a, l, p, u in SOURCES.values()]
    lines += ['', 'Everything else is synthesised: `wash`, `bell_large`, `bell_medium`, `bell_small`, `pigeons`, `oar1`-`oar4`, `knock1`, `knock2`, `thunder`, `chime`.', '', 'All source recordings are Public Domain Mark or CC0, so attribution is a courtesy rather than an obligation.', '', '- Public Domain Mark 1.0: https://creativecommons.org/publicdomain/mark/1.0/', '- CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/', '']
    open(os.path.join(OUT, 'CREDITS.md'), 'w').write('\n'.join(lines))
if __name__ == '__main__':
    for k in (sys.argv[1:] or ALL): ALL[k]()
    p = os.path.join(OUT, 'manifest.json'); m = json.load(open(p)) if os.path.exists(p) else {}; m.update(man); json.dump(dict(sorted(m.items())), open(p, 'w'), indent=1); credits()
