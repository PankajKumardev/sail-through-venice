"""Objective checks and plots for the audio (needs numpy, scipy, matplotlib, ffmpeg).
  analyze.py plot out.png file [file...] [--score piece.json]   overview: waveform, log spectrogram, loudness, balance
  analyze.py stats file [file...]                               spectral balance, harshness, crest, NaN/clip
  analyze.py melody mix.wav piece.json part                     pitch (cents) and onset error of a melodic part
  analyze.py loops public/audio                                 seam checks against manifest.json on decoded AAC
"""
import json, os, subprocess, sys
import numpy as np
from scipy import signal
SR = 48000

def load(f):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).T.astype(np.float64)

def kw(x):
    y = signal.lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x)
    return signal.lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], y)

def loud(x, win=0.4, hop=0.1):
    k = kw(x); p = (k ** 2).sum(0); c = np.concatenate([[0], np.cumsum(p)]); w, h = int(win * SR), int(hop * SR)
    i = np.arange(0, len(p) - w + 1, h); return (i + w / 2) / SR, -0.691 + 10 * np.log10((c[i + w] - c[i]) / w + 1e-12)

BANDS = [(20, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 6000), (6000, 10000), (10000, 20000)]
def balance(x):
    f, p = signal.welch(x.mean(0), SR, nperseg=16384); t = p.sum(); return [10 * np.log10(p[(f >= a) & (f < b)].sum() / t + 1e-12) for a, b in BANDS]

def stats(f):
    x = load(f); pk = np.abs(x).max(); rms = np.sqrt((x ** 2).mean()); b = balance(x); f1, p = signal.welch(x.mean(0), SR, nperseg=8192)
    m = x.mean(0); s = (x[0] - x[1]) / 2; hf = 10 * np.log10(p[f1 > 6000].sum() / p.sum() + 1e-12); cen = (f1 * p).sum() / p.sum(); d = np.abs(np.diff(m)); cen2 = np.sqrt((f1 ** 2 * p).sum() / p.sum())
    t, l = loud(x); print(f"{os.path.basename(f):24} {x.shape[1]/SR:8.3f}s pk {20*np.log10(pk+1e-9):6.2f} rms {20*np.log10(rms+1e-9):6.1f} crest {20*np.log10(pk/rms):4.1f} >6k {hf:6.1f}dB cen {cen:5.0f}Hz rmsf {cen2:5.0f} side/mid {10*np.log10((s**2).mean()/((m**2).mean()+1e-12)+1e-12):5.1f} LRmax-momentary {l.max():.1f} maxstep {d.max():.3f} finite {np.isfinite(x).all()} clip {(np.abs(x)>=0.999).sum()} DC {x.mean():.1e}")
    print('    balance ' + ' '.join(f"{a}-{c}:{v:.0f}" for (a, c), v in zip(BANDS, b)))

def logspec(x, fmin=40, fmax=16000, bins=420, hop=1200):
    m = x.mean(0); out = None; fs = np.geomspace(fmin, fmax, bins); n = len(m) // hop; S = np.zeros((bins, n))
    for nfft, lo, hi in ((16384, 0, 300), (8192, 300, 1200), (2048, 1200, 1e9)):
        f, t, Z = signal.stft(m, SR, nperseg=nfft, noverlap=nfft - hop, boundary='zeros'); A = np.abs(Z)[:, :n] * 2; k = (fs >= lo) & (fs < hi)
        for j in np.where(k)[0]: a = A[min(len(f) - 1, int(round(fs[j] * nfft / SR)))]; S[j, :len(a)] = a
    return fs, np.arange(n) * hop / SR, 20 * np.log10(S + 1e-7)

def plot(out, files, score=None):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    n = len(files); fig, ax = plt.subplots(3 * n, 1, figsize=(20, 11 * n), gridspec_kw={'height_ratios': [1, 5, 1.4] * n}, squeeze=False)
    for i, f in enumerate(files):
        x = load(f); t = np.arange(x.shape[1]) / SR; a, b, c = ax[3 * i][0], ax[3 * i + 1][0], ax[3 * i + 2][0]; q = max(1, x.shape[1] // 6000)
        e = x[:, :x.shape[1] // q * q].reshape(2, -1, q); a.fill_between(t[::q][:e.shape[1]], e[0].min(1), e[0].max(1), color='#b06a2c', lw=0); a.set_xlim(0, t[-1]); a.set_ylim(-1, 1); a.set_title(os.path.basename(f))
        fs, tt, S = logspec(x, hop=max(480, int(x.shape[1] / 4000))); b.pcolormesh(tt, fs, S, vmin=-95, vmax=-18, cmap='magma', shading='auto', rasterized=True); b.set_yscale('log'); b.set_xlim(0, t[-1]); b.set_yticks([55, 110, 220, 440, 880, 1760, 3520, 7040, 14080]); b.set_yticklabels(['55', '110', '220', '440', '880', '1.8k', '3.5k', '7k', '14k'])
        tl, l = loud(x); t3, l3 = loud(x, 3, 0.2); c.plot(tl, l, lw=.6, color='#999'); c.plot(t3, l3, color='#c03'); c.set_ylim(-45, -5); c.set_xlim(0, t[-1]); c.grid(alpha=.3)
        if score:
            for k, y in enumerate(score['bars']):
                for z in (a, c): z.axvline(y, color='#06a', lw=.4 if k % 4 else 1.2, alpha=.6)
    plt.tight_layout(); plt.savefig(out, dpi=70); print('wrote', out)

def melody(f, js, part, limit=400):
    x = load(f).mean(0); P = json.load(open(js))['parts'][part]; cents = []; ons = []
    for n in P[:limit]:
        f0 = 440 * 2 ** ((n['m'] - 69) / 12); a = int((n['t'] + min(0.06, n['d'] * .2)) * SR); L = int(min(n['d'], 1.2) * SR * .85); seg = x[a:a + L]
        if len(seg) < 4000: continue
        N = 1 << 17; w = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), N)); c = f0 * N / SR; r = c * (2 ** (45 / 1200) - 1); lo, hi = int(c - r), int(c + r) + 2; k = lo + np.argmax(w[lo:hi]); u, v, z = np.log(w[k - 1:k + 2] + 1e-12); d = 0.5 * (u - z) / (u - 2 * v + z); cents.append(1200 * np.log2((k + d) * SR / N / f0))
        # onset: steepest rise of the band around the 2nd harmonic near the nominal time
        s0 = int((n['t'] - 0.08) * SR)
        if s0 > 0:
            y = x[s0:s0 + int(.2 * SR)]; sos = signal.butter(2, [f0 * 1.8, min(f0 * 4.4, 20000)], 'bp', fs=SR, output='sos'); e = np.convolve(np.abs(signal.sosfilt(sos, y)), np.ones(240) / 240, 'same'); g = np.diff(e[::48]); ons.append(np.argmax(g) - 80)
    c = np.array(cents); o = np.array(ons); print(f"{os.path.basename(f)} {part}: {len(c)} notes | pitch median {np.median(c):+.1f}c, |err| p50 {np.median(abs(c)):.1f} p95 {np.percentile(abs(c), 95):.1f} max {abs(c).max():.1f} | onset median {np.median(o):+.0f} ms, IQR {np.percentile(o,25):+.0f}..{np.percentile(o,75):+.0f} ms")

def loops(d):
    M = json.load(open(os.path.join(d, 'manifest.json')))
    for k, m in M.items():
        if 'length' not in m: continue
        x = load(os.path.join(d, k + '.m4a')); s, L = int(round(m['start'] * SR)), int(round(m['length'] * SR)); xf = int(0.03 * SR); w = np.linspace(0, 1, xf)
        y = x[:, s:s + L].copy(); y[:, L - xf:] = y[:, L - xf:] * (1 - w) + x[:, s - xf:s] * w  # same operation as the runtime
        err = x[:, s + L:s + L + 2400] - x[:, s:s + 2400]; ref = np.sqrt((x[:, s:s + 2400] ** 2).mean()) + 1e-9
        z = np.concatenate([y[:, -SR:], y[:, :SR]], 1).mean(0); hp = signal.sosfilt(signal.butter(4, 5000, 'hp', fs=SR, output='sos'), z); e = np.abs(hp); near = e[SR - 480:SR + 480].max(); typ = np.percentile(e[4800:], 99.9); step = abs(z[SR] - z[SR - 1])
        # reference: the same musical instant as it plays continuously inside the decoded file (no seam there)
        ref_z = x[:, s + L - SR:s + L + SR].mean(0); rh = np.abs(signal.sosfilt(signal.butter(4, 5000, 'hp', fs=SR, output='sos'), ref_z)); typ = max(typ, rh[SR - 480:SR + 480].max()); st = max(np.percentile(np.abs(np.diff(z)), 99.9), abs(ref_z[SR] - ref_z[SR - 1]))
        t, l = loud(np.concatenate([y[:, -3 * SR:], y[:, :3 * SR]], 1)); print(f"{k:14} len {m['length']:8.3f}s file {x.shape[1]/SR:8.3f}s period error {20*np.log10(np.sqrt((err**2).mean())/ref):6.1f} dB | seam step {step:.4f} (p99.9 {st:.4f}) | seam HF {near:.5f} vs p99.9 {typ:.5f} {'OK' if near <= typ * 1.6 + 1e-4 and step <= st * 1.6 + 1e-4 else 'CHECK'} | loudness jump {abs(l[len(l)//2+2]-l[len(l)//2-2]):.1f} LU")

if __name__ == '__main__':
    c, a = sys.argv[1], sys.argv[2:]
    if c == 'plot':
        sc = None
        if '--score' in a: i = a.index('--score'); sc = json.load(open(a[i + 1])); a = a[:i]
        plot(a[0], a[1:], sc)
    elif c == 'stats': [stats(f) for f in a]
    elif c == 'melody': melody(a[0], a[1], a[2])
    elif c == 'loops': loops(a[0])
