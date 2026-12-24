# Trains the small second layer of the word recognition (viewer/ear/models/words.bin and words.json).
# The idea: the same moment of speech, once alone and once with other sound behind it, must give the same numbers. Moments next to it must give other numbers.
#   python model/ear/words.py pairs <folder> <part>     makes training pairs, 15 minutes of sound for each part (we used 24 parts)
#   python model/ear/words.py train <folder> [seconds]  trains and writes the two files
# <folder> holds encoder.onnx (the 8-bit file, viewer/ear/models/words.onnx) and three folders with 16 kHz WAV files, mono:
#   speech/ (we used LibriSpeech dev-clean-2), words/ (single words of 1 s: Multilingual Spoken Words Corpus, English and German), noise/ (ESC-50 and free music). All of them CC BY or CC BY-NC.
import sys, glob, json, os
import numpy as np
job, root = sys.argv[1], sys.argv[2]; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../viewer/ear/models')
RATE, N, HOP, SEE = 16000, 160000, 16, 29

def bands(n=80, size=512, lo=20., hi=7600.):
    m = lambda f: 1127 * np.log(1 + f / 700); a, d = m(lo), (m(hi) - m(lo)) / (n + 1); F = m(np.arange(size // 2) * RATE / size); W = np.zeros((n, size // 2 + 1), 'f4')
    for i in range(n): l, c, r = a + i * d, a + (i + 1) * d, a + (i + 2) * d; W[i, :size // 2] = np.maximum(0, np.minimum((F - l) / (c - l), (r - F) / (r - c)))
    return W
B, WIN = bands(), (.5 - .5 * np.cos(2 * np.pi * np.arange(400) / 399)) ** .85
def picture(x): # the same as Bands in viewer/ear/people.js
    n = (len(x) - 400) // 160 + 1; f = x[np.arange(400)[None] + 160 * np.arange(n)[:, None]].astype('f8'); f -= f.mean(1, keepdims=True); f = np.concatenate([f[:, :1] * .03, f[:, 1:] - .97 * f[:, :-1]], 1) * WIN
    return np.log(np.maximum((np.abs(np.fft.rfft(f, 512)) ** 2) @ B.T, 1.19e-7)).astype('f4')

if job == 'pairs':
    import onnxruntime as ort, soundfile as sf
    part = int(sys.argv[3]); r = np.random.default_rng(700 + part); o = ort.SessionOptions(); o.intra_op_num_threads = 1; o.log_severity_level = 3; net = ort.InferenceSession(f'{root}/encoder.onnx', o, providers=['CPUExecutionProvider']); names = [i.name for i in net.get_inputs()][1:]
    def encode(X):
        s = {i.name: np.zeros([len(X) if isinstance(d, str) else d for d in i.shape], 'i8' if 'int64' in i.type else 'f4') for i in net.get_inputs()[1:]}; y = []
        for a in range(0, X.shape[1] - SEE + 1, HOP): q = net.run(None, {'x': X[:, a:a + SEE], **s}); y.append(q[0]); s = dict(zip(names, q[1:]))
        return np.concatenate(y, 1)
    files = {k: sorted(glob.glob(f'{root}/{k}/**/*.wav', recursive=True)) for k in ('speech', 'words', 'noise')}; read = lambda k: sf.read(files[k][r.integers(len(files[k]))], dtype='float32')[0]; even = lambda x: x * (.08 / np.sqrt((x ** 2).mean() + 1e-9))
    def cut(k): x = read(k); x = np.tile(x, 1 + N // len(x)); a = r.integers(0, len(x) - N + 1); return even(x[a:a + N])
    def one(i):
        if i % 2: return cut('speech')
        y, p = np.zeros(N, 'f4'), int(r.uniform(.2, 1) * RATE)
        while p < N - RATE: x = read('words')[2000:14000]; w = np.hanning(len(x)).clip(0, .1) / .1; y[p:p + len(x)] += even(x) * w; p += int(r.choice([9000, 14000, 24000]))
        return y
    P, Q, L = [], [], []; quiet = lambda: r.normal(size=N).astype('f4') * .0015
    for i in range(90): x = one(i); b = cut('speech' if r.random() < .65 else 'noise'); P.append(np.clip(x + quiet(), -1, 1)); Q.append(np.clip((x + b * 10 ** (-r.uniform(0, 24) / 20)) * 10 ** (r.uniform(-4, 4) / 20) + quiet(), -1, 1)); L.append([10 * np.log10((P[-1][t * 640:t * 640 + 1600] ** 2).mean() + 1e-9) for t in range(N // 640 - 2)])
    p, q, L = encode(np.stack([picture(x) for x in P])), encode(np.stack([picture(x) for x in Q])), np.array(L); n = min(p.shape[1], L.shape[1]); np.savez(f'{root}/pairs-{part}.npz', P=p[:, :n].astype('f2'), Q=q[:, :n].astype('f2'), L=L[:, :n].astype('f2'))
else:
    import time, torch, torch.nn as nn, torch.nn.functional as F
    torch.set_num_threads(1); torch.manual_seed(0); r = np.random.default_rng(0); limit = float(sys.argv[3]) if len(sys.argv) > 3 else 60; Z = [np.load(f) for f in sorted(glob.glob(f'{root}/pairs-*.npz'))]; P, Q, L = (np.concatenate([z[k] for z in Z]).astype('f4') for k in 'PQL')
    speech = P[L > -42]; mean, sd = speech.mean(0), speech.std(0) + 1e-3; P, Q = torch.tensor((P - mean) / sd), torch.tensor((Q - mean) / sd); U, T = np.where(L > -42); k = (T > 8) & (T < P.shape[1] - 2); U, T = U[k], T[k]
    net = nn.Sequential(nn.Linear(320, 256), nn.ReLU(), nn.Dropout(.1), nn.Linear(256, 96)); g = lambda x: F.normalize(net(x), dim=-1); opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=.01); t0, it = time.time(), 0
    while time.time() - t0 < limit:
        for q in opt.param_groups: q['lr'] = 2e-3 * min(1, it / 200) * (1 - .95 * min(1, (time.time() - t0) / limit))
        i = r.integers(0, len(U), 96); u = np.repeat(U[i], 8); t = np.clip(np.repeat(T[i], 8) + np.tile(np.arange(8) * 2 - 8, 96), 4, P.shape[1] - 1); same = u[:, None] == u[None]; near = torch.tensor(same & (np.abs(t[:, None] - t[None]) == 1) | same & (t[:, None] == t[None]) & ~np.eye(len(u), dtype=bool))
        a = P[u, t]; S = (g(a + torch.randn_like(a) * .1) @ g(Q[u, t]).T / .1).masked_fill(near, -1e4); n = torch.arange(len(S)); l = (F.cross_entropy(S, n) + F.cross_entropy(S.T, n)) / 2; opt.zero_grad(); l.backward(); opt.step(); it += 1
        if it % 400 == 0: print(it, round(l.item(), 3), flush=True)
    A, a, C, c = (net[i].__getattr__(k).detach().numpy() for i, k in ((0, 'weight'), (0, 'bias'), (3, 'weight'), (3, 'bias'))); q = lambda M: (np.round(M / np.abs(M).max(1, keepdims=True) * 127).astype('i1'), np.abs(M).max(1) / 127); A, sa = q(A); C, sc = q(C); v = lambda x: [float('%.4g' % y) for y in x]
    open(f'{out}/words.bin', 'wb').write(A.tobytes() + C.tobytes()); json.dump({'mean': v(mean), 'scale': v(1 / sd), 'size': [320, 256, 96], 'a': v(sa), 'aa': v(a), 'b': v(sc), 'bb': v(c)}, open(f'{out}/words.json', 'w'), separators=(',', ':'))
