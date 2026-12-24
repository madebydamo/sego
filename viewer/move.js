// Changes between gaits, styles and speeds, for the engine in gait.js. No graphics here.
// Each leg has its own clock. A paw on the ground stays where it is, and the ground carries it back with the real speed. A paw in the air travels from where it left the ground to where the new gait needs it.
// So a change of gait is a change of the clocks: some legs stay a little longer on the ground, others leave a little sooner, as in a real dog.
(function (root) {
'use strict';
const { Dog, LEGS, G, params } = root.Gait, PI = Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, wrap = x => x - Math.round(x);
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], conj = q => [-q[0], -q[1], -q[2], q[3]];
const rot = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };

// Gaits between two gaits: a walking dog that wants to gallop trots and canters first.
const VIA = { stand: { pace: 'walk', trot: 'walk', canter: 'walk', gallop: 'walk' }, walk: { pace: 'amble', canter: 'trot', gallop: 'trot' }, amble: { canter: 'trot', gallop: 'trot' }, pace: { stand: 'walk', walk: 'amble', gallop: 'canter' }, trot: { stand: 'walk', gallop: 'canter' }, canter: { stand: 'trot', walk: 'trot', amble: 'trot' }, gallop: { stand: 'canter', walk: 'canter', amble: 'canter', pace: 'canter', trot: 'canter' } };
// speed (m/s) at which one gait turns into the other, and the place of a speed inside a gait (0 slow, 1 fast)
const meet = (a, b) => { const x = G[a].v, y = G[b].v, lo = Math.max(x[0], y[0]), hi = Math.min(x[2], y[2]); return lo <= hi ? (lo + hi) / 2 : x[1] < y[1] ? x[2] : x[0]; }, part = (a, v) => { const [s, m, f] = G[a].v; return clamp(v < m ? (v - s) / (m - s) / 2 : .5 + (v - m) / (f - m) / 2, 0, 1); };
const ROWS = ['yH', 'yF', 'fl', 'nk', 'hd', 'yP', 'yT', 'rP', 'rT'], ACC = 4.5, DEC = 6.5; // m/s2
// the same curve over the stride, d later
const later = (c, d) => { const o = c.slice(); for (let k = 1; 2 * k <= c.length - 1; k++) { const a = 2 * PI * k * d, C = Math.cos(a), S = Math.sin(a), x = c[2 * k - 1], y = c[2 * k]; o[2 * k - 1] = x * C - y * S; o[2 * k] = x * S + y * C; } return o; };

// A style is a name, or a mix of styles: { happy: .7, relaxed: .3 }
const style = (gait, mood, speed, lame) => {
  if (typeof mood === 'string') return params(gait, mood, speed, lame);
  let o, sum = 0; for (const m in mood) { const w = mood[m], p = w > .001 && params(gait, m, speed, lame); if (!p) continue; sum += w; if (!o) { o = p; for (const k in p) if (Array.isArray(p[k])) p[k] = p[k].map(x => x * w); else if (typeof p[k] === 'number') p[k] *= w; } else for (const k in p) if (Array.isArray(p[k])) p[k].forEach((x, i) => { o[k][i] += x * w; }); else if (typeof p[k] === 'number') o[k] += p[k] * w; }
  if (!o) return params(gait, 'relaxed', speed, lame); for (const k in o) if (Array.isArray(o[k])) o[k] = o[k].map(x => x / sum); else if (typeof o[k] === 'number') o[k] /= sum; o.freq = o.v / o.S; return o;
}, same = (a, b) => a === b || (typeof a === 'object' && typeof b === 'object' && !Object.keys({ ...a, ...b }).some(k => Math.abs((a[k] || 0) - (b[k] || 0)) > .02));

// Two lines a-b and c-d in the view from the side: [smallest distance, x of the first line there, x of the second line, height]
const near2 = (a, b, c, d) => {
  const at = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], uy = b[1] - a[1], uz = b[2] - a[2], vy = d[1] - c[1], vz = d[2] - c[2], wy = a[1] - c[1], wz = a[2] - c[2], A = uy * uy + uz * uz, B = uy * vy + uz * vz, C = vy * vy + vz * vz, E = uy * wy + uz * wz, F = vy * wy + vz * wz, k = A * C - B * B;
  let s = k > 1e-9 ? clamp((B * F - C * E) / k, 0, 1) : 0; const t = clamp((B * s + F) / C, 0, 1); s = clamp((B * t - E) / A, 0, 1); const p = at(a, b, s), q = at(c, d, t); return [Math.hypot(p[1] - q[1], p[2] - q[2]), p[0], q[0], (p[1] + q[1]) / 2];
};

class Mover extends Dog {
  constructor(rig) {
    super(rig); this.ph = 0; this.time = 0; this.dist = 0; this.w = 5; this.dk = 1; this.lock = this.pull = this.bend = 0; this.st = {}; for (const L of LEGS) this.st[L] = { n: 0, down: true, z: 0, x: 0, c: .3, c0: 0, f: null, r: null };
    this.now = 'walk'; this.path = []; this.jump = this.act = this.hold = null; this.want('walk', 'relaxed'); this.snap(.12);
  }
  // ---- goals
  make(gait, q = gait === this.goal.gait ? this.goal.speed : .5) {
    const { mood, lame } = this.goal, p = style(gait, mood, q, lame);
    if (gait === 'stand') { const w = style('walk', mood, .5, lame); for (const L of LEGS) p['t' + L] = w['t' + L]; p.lift = w.lift; p.dF = p.dH = .78; for (const L of LEGS) p['o' + L] = G.walk.off[L]; p.S = .5; }
    p.vref = p.v || .95; p.gait = gait; return p;
  }
  want(gait, mood, speed = .5, lame = 'LF') { const g = { gait, mood, speed, lame }, o = this.goal; if (o && o.gait === gait && o.lame === lame && Math.abs(o.speed - speed) < .004 && same(o.mood, mood)) return; this.goal = g; if (this.cur && !this.act && !this.jump) this.route(); }
  // He changes the gait at a speed that fits both gaits: first he gets faster or slower in the old gait, then the legs change.
  route() {
    let a = this.now; const path = [], b = this.hold ? 'stand' : this.goal.gait; if (a === b) path.push([b]);
    while (a !== b) { const c = (VIA[a] && VIA[a][b]) || b; if (c !== 'stand' && a !== 'stand') { const v = meet(a, c), q = part(a, v), w = this.cur ? style(a, this.goal.mood, q, this.goal.lame).v : 0; if (path.length) path[path.length - 1][1] = q; else if (Math.abs(this.v - w) > Math.max(.2, .15 * w)) path.push([a, q]); } path.push([a = c]); }
    this.path = path; this.next();
  }
  // turn the goal so that the legs must change their clocks as little as possible
  next() {
    const [g, q] = this.path.shift() || []; if (!g) return; const p = this.make(g, q), c = this.cur; this.now = g; let D = 0;
    if (this.still && g !== 'stand') D = this.start(p);
    else { let best = 9; for (let k = 0; k < 200; k++) { const d = k / 200; let m = 0, s = 0; for (const L of LEGS) { const e = Math.abs(wrap(p['o' + L] + d - c['o' + L])); m = Math.max(m, e); s += e; } if (m + .05 * s < best) { best = m + .05 * s; D = d; } } }
    for (const L of LEGS) p['o' + L] = c['o' + L] + wrap(p['o' + L] + D - c['o' + L]); for (const k of ROWS) p[k] = later(p[k], D); this.to = p;
  }
  // first step from the stand: the left hind leg lifts now, the others follow in the order of the gait
  start(p) {
    this.still = false; const off = L => p['o' + L] + (L[1] === 'F' ? p.dF : p.dH), a = off('LH'); for (const L of LEGS) { let lag = off(L) - a; lag -= Math.floor(lag + 1e-6); const s = this.st[L]; s.n = 0; this.cur['o' + L] = this.ph - ((L[1] === 'F' ? p.dF : p.dH) - lag); this.vel['o' + L] = 0; s.c = this.ph - this.cur['o' + L]; }
    return this.ph - a;
  }
  // no change over time: the pure gait at one moment of the stride
  snap(ph = this.ph) {
    this.path = []; this.now = this.goal.gait; const p = this.make(this.now); this.to = p; this.cur = {}; this.vel = {}; for (const k in p) if (Array.isArray(p[k])) { this.cur[k] = p[k].slice(); this.vel[k] = new Array(p[k].length).fill(0); } else { this.cur[k] = p[k]; if (typeof p[k] === 'number') this.vel[k] = 0; }
    this.ph = ph; this.jump = this.act = this.nums = this.hold = this.p = this.soft = null; this.dk = 1; this.lock = this.pull = this.bend = 0; this.held = false; this.still = this.now === 'stand'; this.v = p.v; this.f = p.v / p.S; this.acc = 0;
    for (const L of LEGS) { const s = this.st[L], f = super.foot(L, p, ph), x = ph - p['o' + L]; s.r = null; s.px = 0; s.fall = false; s.n = Math.floor(x); s.c = x - s.n; s.down = f.stance || this.still; s.c0 = f.duty; const D = p.S * f.duty * p.on; if (s.down) { s.z = f.base + (this.still ? 0 : D * (.5 - f.s)); s.x = f.x; } s.f = null; }
    return this;
  }
  get calm() { return !this.path.length && !this.jump && !this.act && LEGS.every(L => Math.abs(this.cur['o' + L] - this.to['o' + L]) < .01) && Math.abs(this.v - this.to.v) < .03; }

  // ---- one step in time
  tick(dt) {
    const c = this.cur, g = this.to, V = this.vel, w = this.w, e = Math.exp(-w * dt), sd = (x, v, y) => { const d = x - y, t = (v + w * d) * dt; return [y + (d + t) * e, (v - w * t) * e]; };
    for (const k in g) { const y = g[k]; if (Array.isArray(y)) { const x = c[k], v = V[k]; for (let i = 0; i < y.length; i++) { const r = sd(x[i], v[i], y[i]); x[i] = r[0]; v[i] = r[1]; } } else if (typeof y === 'number' && k !== 'v' && !/^o[LR]/.test(k)) [c[k], V[k]] = sd(c[k], V[k], y); }
    // speed: limited like the muscles of a dog, and without a jolt
    { const a = clamp(((g.v - this.v) * w * w * .8 - this.acc * w * 1.9), -120, 120); this.acc = clamp(this.acc + a * dt, -DEC, ACC); if (Math.abs(g.v - this.v) < 1e-4 && Math.abs(this.acc) < 1e-3) { this.v = g.v; this.acc = 0; } else this.v = Math.max(0, this.v + (this.now === 'stand' ? Math.min(this.acc, -1.7) : this.acc) * dt); if (!this.v) this.acc = 0; }
    const stop = this.now === 'stand', v = this.v, r = clamp(v / Math.max(.05, c.vref), .02, 2.5), J = this.jump; const dk = this.dk += ((stop || J ? 1 : 1 - .32 * (clamp(r, 0, 2) - 1)) - this.dk) * (1 - Math.exp(-dt * 12)), dF = clamp(c.dF * dk, .16, .82), dH = clamp(c.dH * dk, .16, .82); let S = c.S * clamp(Math.pow(r, .42), .3, 1.4), f = v / S; // faster than usual: longer steps, and less time on the ground
    const low = J ? 2 : stop ? 1.25 : .95 * (1 - clamp(v / Math.max(.2, .8 * g.v), 0, 1)); if (f < low) { f = low; S = v / f; }
    // Music: the step rate follows the beat only when this gait and this speed can do it with natural steps. In a big change he lets the beat go and takes it again after it. f never jumps, because the length of the step would jump too.
    if (!stop && !J) { const B = this.beat, e = B && !this.path.length && g.v > 0 ? Math.log(B.f / f) : 9, on = this.held = Math.abs(e) < (this.held ? .3 : .2); this.lock += ((on ? 1 : 0) - this.lock) * (1 - Math.exp(-dt * 2.5)); if (on) this.pull = e - clamp(this.off() * 1.6, -.14, .14); this.bend += (this.lock * this.pull - this.bend) * (1 - Math.exp(-dt * 10)); f *= Math.exp(this.bend); S = v / f; } else { this.lock = this.bend = 0; this.held = false; }
    { const most = .6 / Math.max(dF, dH); if (S > most) { S = most; f = v / S; } } // a leg reaches only so far: then he makes more steps
    if (this.still) f = 0; this.f = f; this.S = S; // the first and the last steps are short, but not slow
    const df = f * dt; this.ph += df; this.time += dt; this.dist += this.v * dt; c.v = v;
    if (!this.still) for (const L of LEGS) { const k = 'o' + L, [x, q] = sd(c[k], V[k], g[k]), d = x - c[k], m = clamp(d, -.7 * df, .6 * df); c[k] += m; V[k] = m === d ? q : m / dt; } // no clock stops or runs back
    this.busy = LEGS.some(L => Math.abs(c['o' + L] - g['o' + L]) > .01) || Math.abs(v - g.v) > .05 || Math.abs(c.S - g.S) > .02; this.p = { ...c, S, v, freq: f, dF, dH }; if (stop) this.p.lift = c.lift * .8; else this.p.lift = c.lift * clamp(.35 + S * .8 / .55, 0, 1);
    for (const L of LEGS) this.leg1(L, dt); if (!this.still && !J) this.pass(dt); if (stop && !this.still && v < .02 && LEGS.every(L => this.st[L].down && this.home(L))) { this.still = true; this.v = 0; this.acc = 0; }
    if (this.path.length && this.near()) this.next();
  }
  // how far the steps are ahead of the beat, in strides. beat: { f: strides per second, x: where the music is, in strides, n: footfalls of the stride that may take the beat }
  off() { const B = this.beat, n = B.n || 2; return wrap((this.ph - this.cur.oLH - (B.lead || 0) - B.x) * n) / n; }
  near() { const c = this.cur, g = this.to; return LEGS.every(L => Math.abs(c['o' + L] - g['o' + L]) < .07) && Math.abs(this.v - g.v) < Math.max(.25, .3 * g.v); }
  long(L, k = .982) { const f = this.F && this.F[L], g = this.leg[L]; return !!(f && f.a) && Math.hypot(f.a[0] - f.c[0], f.a[1] - f.c[1], f.a[2] - f.c[2]) > (g.l1 + g.l2) * k; } // the leg is stretched
  // how much too far forward a paw would land: the leg must reach the ground there
  far(L, f, x, z) { const g = this.leg[L], F = this.F && this.F[L]; if (!F || !F.a) return 0; const r = rot([Math.sin(f.dl / 2), 0, 0, Math.cos(f.dl / 2)], g.cm), dx = x + r[0] - F.a[0], dy = f.y + r[1] - F.a[1], dz = z + r[2] - F.a[2]; return Math.max(0, dz - Math.sqrt(Math.max(0, ((g.l1 + g.l2) * 1.06) ** 2 - dx * dx - dy * dy))); }
  home(L) { const g = this.leg[L], s = this.st[L]; return Math.abs(s.z - g.mp[2]) < .018 && Math.abs(s.x - g.mp[0]) < .012; }
  leg1(L, dt) {
    const p = this.p, s = this.st[L], o = p['o' + L], foot = x => super.foot(L, p, o + x), duty = foot(.001).duty, D = p.S * duty * p.on; s.c = this.ph - o - s.n; s.z -= this.v * dt; const stop = this.now === 'stand', J = this.jump;
    const stance = q => { const f = foot(clamp(q, 0, .9999) * duty); f.line = f.base + D * (.5 - clamp(q, 0, .9999)); return f; };
    if (s.down) {
      const base = foot(.001).base, q = D > .01 ? .5 - (s.z - base) / D : .5; let up = this.still || (J && J.hold) ? false : s.c >= duty ? (q > .35 || s.c > duty + .22 * (1 - duty)) && s.c < duty + .6 * (1 - duty) : ((q - 1) * D > .06 || q > (this.busy ? .82 : 1.02) && this.long(L) || q > .5 && this.long(L, .987)) && s.c > .2 * duty; if (up && stop && this.home(L) && this.v < .3) up = false; // too far back: it must leave now. When he stops, a paw that is in its place stays there
      if (s.c >= 1) { if (q > .8 && !this.still && !stop) up = true; s.n++; s.c -= 1; }
      const f = stance(q); f.z += s.z - f.line; f.x = s.x; f.stance = true; f.lift = 0; s.q = q; f.q = q;
      if (!up) { s.f = f; return; }
      s.down = false; s.px = 0; s.c0 = Math.min(s.c, .8); const a = foot(duty + 1e-4 * (1 - duty)); s.r = {}; for (const k of ['x', 'y', 'z', 'dl', 'gm', 'sc']) s.r[k] = f[k] - a[k];
    }
    if (s.c >= 1) { s.n++; s.c -= 1; s.down = true; s.fall = false; const f = stance(0); s.z = f.base + D * (.5 - Math.max(0, s.c) / duty); s.x = f.x + (s.px || 0); if (!J) s.z -= this.far(L, f, s.x, s.z); const q = D > .01 ? .5 - (s.z - f.base) / D : .5, h = stance(q); h.x = s.x; h.z += s.z - h.line; h.stance = true; h.lift = 0; h.q = q; s.f = h; s.r = null; return; }
    const u = clamp((s.c - s.c0) / (1 - s.c0), 0, .9999), f = foot(duty + (s.fall ? .9999 : u) * (1 - duty)); f.stance = false; f.u = u; if (s.r) { const k = 1 - ease(s.fall ? u : u / .85); // fall: a paw that comes down from a jump goes to its place on the ground, without a step of its own
      for (const i in s.r) f[i] += s.r[i] * k; } s.f = f;
  }
  // The hind paw comes down where the front paw of the same side leaves. A real dog brings the hind leg past on the outside, and the front leg a little on the inside. So: how near are the two legs in the view from the side, and how much room is between them?
  // Only a leg in the air moves to the side. It lands there, and then it stays on this line.
  pass(dt) {
    const soon = 1 - Math.exp(-dt * 140);
    const share = h => clamp((.5 - h) / .47, .1, 1), free = (L, p) => [p[0] - (this.st[L].f.stance ? 0 : (this.st[L].px || 0) * share(p[1])), p[1], p[2]]; // the last picture without the way to the side: else the leg would swing between two places
    for (const s of ['L', 'R']) {
      const A = this.st[s + 'F'], B = this.st[s + 'H'], a = A.f, b = B.f; if (a.stance && b.stance) continue; const side = s === 'L' ? 1 : -1, line = (L, f) => { const g = this.leg[L], r = rot([Math.sin(f.gm / 2), 0, 0, Math.cos(f.gm / 2)], g.tm); return [free(L, this.P[g.lo]), free(L, this.P[g.mt]), [f.x, f.y, f.z], [f.x, f.y + r[1], f.z + r[2]]]; }, u = line(s + 'F', a), v = line(s + 'H', b);
      let need = 0, arm = 1; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const [e, x, y, h] = near2(u[i], u[i + 1], v[j], v[j + 1]), k = Math.max(.3, share(h)), d = (1 - ease((e - .03) / .09)) * (.046 - (y - x) * side) / k; if (d > need) { need = d; arm = k; } }
      const soft = (d, m) => { d = d > 0 ? d * d / (d + .006) : 0; return m * Math.tanh(d / m); }, late = f => ease(f.u / .18); if (!b.stance) { const d = soft(need, .07) * late(b); B.px += (d * side - B.px) * soon; b.x += B.px; need -= B.px * side; } if (!a.stance) { A.px += (-soft(need, .028) * late(a) * side - A.px) * soon; a.x += A.px; }
    }
  }
  foot(L, p, ph) { const s = this.st && this.st[L]; return s && s.f ? s.f : super.foot(L, p, ph); }

  // one picture: time goes on by dt (0: the dog keeps still)
  go(dt) {
    if (dt > 0) { const n = Math.max(1, Math.ceil(dt * 125)); for (let i = 0; i < n; i++) if (this.act) this.play(dt / n); else this.tick(dt / n); } else if (!this.p) { this.p = { ...this.cur, v: this.v, freq: this.f }; for (const L of LEGS) this.leg1(L, 0); }
    let p = this.over ? this.over(this.p) : this.p; const a = this.add; if (a) { p = { ...p }; for (const k in a) if (typeof p[k] === 'number') p[k] = k === 'wag' ? p[k] * a[k] : p[k] + a[k]; } this.shown = p; return this.pose(p, this.ph, this.time, dt); // add: small signals on top, for example { ear: 5, head: -8, wag: 1.5 (a factor) }
  }
}
Object.assign(root.Gait, { Mover, VIA, util: { clamp, mix, ease, wrap, qm, conj, rot, style } });
})(typeof window !== 'undefined' ? window : globalThis);
