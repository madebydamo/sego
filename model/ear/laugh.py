# Trains the small second layer that hears laughter (viewer/ear/models/laugh.bin). It reads the 1024 inner values of the sound model (YAMNet).
#   python model/ear/laugh.py <folder>
# <folder> holds 16 kHz WAV files, mono. Next to each a.wav is a.json with the laughs in seconds: {"laugh": [[start, end], ...]}. The first part of a name (before "_") is the kind of sound: all kinds count about the same.
# We used, with and without echo and noise: laughs, coughs and sighs of VocalSound over talk (LibriSpeech), 13 meetings of AMI (one far microphone, laughs marked by hand), laughs of ESC-50, talk of Expresso and LibriSpeech without laughs.
import sys, glob, json, os
import numpy as np, onnxruntime as ort, soundfile as sf
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../viewer/ear/models'); H, N, HOP = 24, 15600, 7680
o = ort.SessionOptions(); o.intra_op_num_threads = 1; o.log_severity_level = 3; net = ort.InferenceSession(f'{out}/sounds.onnx', o, providers=['CPUExecutionProvider'])
X, Y, K = [], [], []
for f in sorted(glob.glob(f'{sys.argv[1]}/*.wav')):
    x = sf.read(f, dtype='float32')[0]; x *= np.clip(.08 / max(.004, np.quantile(np.sqrt((x[:len(x) // 320 * 320].reshape(-1, 320) ** 2).mean(1)), .93)), .5, 12); laughs = json.load(open(f[:-4] + '.json'))['laugh'] # the page uses the same gain
    for n in range(N, len(x), HOP):
        b, a = n / 16000, (n - N) / 16000; y = 0
        for s, e in laughs: # 1: at least .42 s of a laugh in this second. A shorter part says nothing.
            if e - s >= .6 and min(b, e) - max(a, s) >= .42: y = 1; break
            if min(b, e + .5) > max(a, s - .3): y = -1
        if y >= 0: X.append(net.run(None, {net.get_inputs()[0].name: np.clip(x[n - N:n], -1, 1)})[1].ravel()); Y.append(y); K.append(os.path.basename(f).split('_')[0])
X, Y, K = np.array(X), np.array(Y, 'f4'), np.array(K); w = np.ones(len(X)); mean, sd = X.mean(0), X.std(0) + .02; X = np.clip((X - mean) / sd, -6, 6)
for k in set(K):
    for y in (0, 1): i = (K == k) & (Y == y); w[i] = 1 / np.sqrt(max(1, i.sum()))
w[Y == 1] *= w[Y == 0].sum() / w[Y == 1].sum() * .4; w /= w.mean(); r = np.random.default_rng(0)
P = [r.normal(0, .03, (1024, H)), np.zeros(H), r.normal(0, .3, (H, 1)), np.zeros(1)]; m = [0 * p for p in P]; v = [0 * p for p in P]; k = 0
for ep in range(8):
    q = r.permutation(len(X))
    for i in (q[a:a + 512] for a in range(0, len(q), 512)):
        x = X[i] * (r.random((len(i), 1024)) > .2) / .8; z = np.maximum(0, x @ P[0] + P[1]); g = ((1 / (1 + np.exp(-(z @ P[2] + P[3])[:, 0])) - Y[i]) * w[i])[:, None] / len(i); d = g @ P[2].T * (z > 0); k += 1
        for j, gr in enumerate((x.T @ d + 3e-3 * P[0], d.sum(0), z.T @ g + 3e-3 * P[2], g.sum(0))): m[j] = .9 * m[j] + .1 * gr; v[j] = .999 * v[j] + .001 * gr ** 2; P[j] = P[j] - 1e-3 * (1 - .9 * ep / 8) * m[j] / (1 - .9 ** k) / (np.sqrt(v[j] / (1 - .999 ** k)) + 1e-8)
W, b, s, c = P; q = np.abs(W).max(0) / 127
with open(f'{out}/laugh.bin', 'wb') as f: f.write(np.concatenate([mean, 1 / sd, q * s[:, 0], b / q, c]).astype('<f4').tobytes()); f.write(np.round(W / q).astype('i1').T.tobytes())
z = np.maximum(0, X @ W + b) @ s[:, 0] + c[0]; print(f'{len(X)} moments, {int(Y.sum())} with laughter. {np.mean(z[Y == 1] > np.quantile(z[Y == 0], .99)) * 100:.0f} % of them are above 99 % of the others.')
