// The living diagram: turns what the ear hears into signals of the body. Each value has its own signal:
//   people -> gait and speed        loudness -> head up, down   joy (laughing, lively voices, happy music) -> tail
//   somebody talks -> ears up       mood -> style of the walk   beat of the music -> steps and nodding
//   silence -> he sits, later he lies down                      a sudden loud noise -> he jumps
// With `moves` = 'ears' loudness moves the ears, and somebody who talks lifts his head.
// When music plays, the music leads the rhythm and the style, and the number of people leads how fast the gait may be.
const { G, M, util: { clamp, mix, wrap } } = window.Gait, PI = Math.PI;
// Strides per second of a gait at a part of its speed (0 slow, .5 usual, 1 fast), and the other way round. They follow from the speed and the stride of the gait (gait.js). A tired dog makes slower steps (k).
const rate = (g, q) => { const { v, S } = G[g], x = q < .5 ? mix(v[0], v[1], q * 2) : mix(v[1], v[2], q * 2 - 1); return x / (S * Math.pow(x / v[1], .42)); }, speedOf = (g, f) => { const { v, S } = G[g], x = v[1] * Math.pow(f * S / v[1], 1 / .58); return clamp(x < v[1] ? (x - v[0]) / (v[1] - v[0]) / 2 : .5 + (x - v[1]) / (v[2] - v[1]) / 2, -.15, 1.1); };
const BAND = Object.fromEntries(['walk', 'amble', 'trot', 'canter', 'gallop'].map(g => [g, [0, .5, 1].map(q => rate(g, q))])), SLACK = 1.12; // a stride may be 12 % shorter or longer than usual, to fit the beat
const FAMILY = [['walk', 'amble'], ['trot'], ['canter', 'gallop']]; // slow, middle, fast
const SPOT = { happy: [.72, .75], proud: [.85, .05], relaxed: [.35, .4], tired: [.12, -.55], sneaky: [.55, -.8] }; // where each style lies: [energy, bright]
export const STEPS = [['stand', .5], ['walk', .5], ['amble', .55], ['trot', .5], ['canter', .5], ['gallop', .45], ['gallop', .9]]; // for 0, 1, 2 ... people

export class Mind {
  constructor(dog) { this.dog = dog; this.t = 0; this.mix = { relaxed: 1 }; this.add = { ear: 0, neck: 0, head: 0, tail: 0, wag: 1, wagW: 0 }; this.joy = 0; this.up = 0; this.gait = 'stand'; this.speed = .5; this.set = -9; this.music = false; this.turn = 0; this.pose = null; this.told = -99; this.rest = 0; this.nod = 0; this.flick = 0; this.moves = 'head'; this.tune = 0; this.high = [.3, .3]; this.glad = 0; }
  stop() { this.dog.beat = null; this.dog.add = null; if (this.pose) { this.dog.do('go'); this.pose = null; } }
  // Somebody gave a command. The diagram leaves the pose alone for some time.
  command(name) { if (name === 'look') { this.dog.do(name); return; } this.told = this.t; this.pose = null; this.rest = /sit|lie|stand/.test(name) ? 20 : name === 'go' ? 0 : name === 'up' ? 12 : 6; // up: he sits down first, and he stays in the sit for some seconds
    this.dog.do(name); }
  bang(k) { this.flick = 1; if (!this.music && !this.pose && k > .8 && this.t - (this.hop || -99) > 10 && this.t - this.told > this.rest) { this.hop = this.t; this.dog.do('jump'); } }

  // s: state of the ear (ear.js), now: ms, dt: s. Call it before each picture.
  step(s, now, dt) {
    const d = this.dog, A = this.add, to = (k, v, w) => { A[k] += (v - A[k]) * (1 - Math.exp(-dt * w)); }; this.t += dt; const t = this.t;
    // ---- does music lead? Two proofs: the sound model hears music, and the sound repeats with a beat. The model misses music that is quiet or behind talk, so a sure beat needs less of it.
    // Talk has no beat, and a machine with a beat is no music. It must be clear for 3 s, and unclear for 3 s.
    this.tune += (s.music - this.tune) * (1 - Math.exp(-dt / 2)); const proof = this.tune + .25 * s.sure, clear = s.sure > .35 && this.tune > .1 && proof > .38, gone = s.sure < .15 || this.tune < .06 || proof < .19;
    if (this.music ? gone : clear) { this.turn += dt; if (this.turn > 3) { this.music = !this.music; this.turn = 0; } } else this.turn = 0;
    const x = s.x + s.f * ((now - s.at) / 1000 + .055), lively = clamp((s.lively - .35) * 1.6, 0, 1), P = Math.min(6, s.count); // .055 s: the way of the sound into the computer and of the picture onto the screen
    // ---- style
    const want = {}; if (this.music) { let sum = 0; for (const m in SPOT) sum += want[m] = Math.exp(-(((s.energy - SPOT[m][0]) / .3) ** 2 + ((s.bright - SPOT[m][1]) / .55) ** 2)); for (const m in want) want[m] /= sum; }
    else Object.assign(want, this.voices(s, dt));
    for (const m of new Set([...Object.keys(want), ...Object.keys(this.mix)])) { const v = mix(this.mix[m] || 0, want[m] || 0, 1 - Math.exp(-dt / (this.glad > 0 ? .3 : 1.8))); if (v < .004 && !want[m]) delete this.mix[m]; else this.mix[m] = v; }
    // ---- gait and speed
    let gait, speed; if (this.music) [gait, speed] = this.fit(s, P); else { this.per = 0; [gait, speed] = STEPS[P]; if (P) speed = clamp(speed - .25 + .5 * s.talk, 0, 1); }
    const other = gait !== this.gait, held = t - this.set; if (other ? held > (this.gait === 'stand' ? .5 : 4) : Math.abs(speed - this.speed) > (this.music ? .03 : .06) && held > (this.music ? .4 : 1.5)) { if (other) this.set = t; else if (!this.music) this.set = t; this.gait = gait; this.speed = speed; }
    // ---- silence: he sits, later he lies down. Any sound brings him back.
    const free = t - this.told > this.rest; if (free && this.rest) { if (this.rest > 6) d.do('go'); this.rest = 0; }
    if (free && d.do) { const calm = !this.music && !s.count && s.quiet > 1.5, need = calm && s.quiet > 45 ? 'lie' : calm && s.quiet > 15 ? 'sit' : null; if (need !== this.pose && (need !== 'sit' || !this.pose)) { this.pose = need; d.do(need || 'go'); } }
    d.want(this.gait, this.mix, this.speed);
    // ---- steps on the beat
    const k = this.music && this.next && this.next.gait === this.gait ? this.next.k : 0; // n: by how many parts of a stride may the steps move, so that a paw still lands on each beat?
    d.beat = k ? { f: s.f / k, x: x / k, n: k > 1 ? k : k === 1 && !/canter|gallop/.test(this.gait) ? 2 : 1, lead: 0 } : null;
    // ---- small signals
    const beat = this.music ? clamp((s.sure - .3) * 2, 0, 1) : 0, place = x - Math.floor(x), hit = Math.exp(-place * 5) - .19; this.nod += (beat * (.5 + s.energy) - this.nod) * (1 - Math.exp(-dt * 2)); this.flick *= Math.exp(-dt * 2.2);
    this.joy += (clamp(Math.max(s.laugh * 1.4, lively * .7, this.music ? .5 + .5 * s.bright : 0, s.song), 0, 1) - this.joy) * (1 - Math.exp(-dt / .8)); this.up += ((s.talk > .12 ? 1 : 0) - this.up) * (1 - Math.exp(-dt / .5));
    if (this.moves === 'ears') { to('ear', mix(-9, 26, Math.max(s.loud, this.flick)), 22); to('neck', -11 * this.up - 14 * this.flick, 6); A.head = -4 * this.up + 7 * this.nod * hit; }
    else { to('ear', mix(mix(-5, 15, this.up), 26, this.flick), 14); A.neck = this.carry(s.loud, dt) - 14 * this.flick + 3 * this.nod * hit; A.head = this.tip + 8 * this.nod * hit; } to('tail', 26 * this.joy, 3); to('wag', mix(.7, 1.9, this.joy), 3);
    // the tail swings once in two beats
    let w = 2.5 * this.joy; if (beat && d.wag !== undefined) { let f = s.f / 2; while (f < 1.2) f *= 2; while (f > 2.6) f /= 2; const own = (d.shown ? d.shown.wagW - (d.add ? d.add.wagW : 0) : 11), err = wrap(d.wag / (2 * PI) - x * f / s.f); w = 2 * PI * f * (1 - clamp(err, -.2, .2) * .6) - own; } to('wagW', w, 4); d.add = A;
    this.x = x; this.place = place; return this;
  }
  // Loudness: quiet = head low, loud = head high. It goes up in about half a second and comes down slowly, so it does not follow each syllable. Returns degrees for the neck (minus = up).
  carry(loud, dt) {
    const d = this.dog, h = this.high, go = (i, v) => { h[i] += (v - h[i]) * (1 - Math.exp(-dt / (v > h[i] ? .25 : .8))); }, a = d.P[d.neck[0]], b = d.P[d.ix.Head], now = Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])) * 180 / PI + .8 * (d.add ? d.add.neck : 0); go(0, loud); go(1, h[0]); const l = clamp(h[1] * 1.25 - .05, 0, 1);
    // `own`: how steep this style, this gait or this pose carries the neck without the sound. A neck that is low already has little way down, and a steep neck has little way up.
    this.own = this.own === undefined ? now : this.own + (now - this.own) * (1 - Math.exp(-dt * 2.5)); const down = clamp((this.own - 6) * .9, 0, 36 + clamp((this.own - 58) * .6, 0, 16)), up = clamp((78 - this.own) * 1.15, 8, 62); this.tip = mix(down * .25, -5, l); return mix(down, -up, l);
  }
  // Talk: from the voices to a style. The strongest style leads. A new leader must be clearly stronger for 1.5 s, and it stays for at least 5 s.
  // A laugh does not wait: he is happy at once and for 4 s after it.
  voices(s, dt) {
    const T = this.tone || (this.tone = { lead: 'relaxed', wait: 0, held: 9, at: {} }), go = s.count || s.laugh > .3 || this.glad > 0 ? 1 : 0, e = clamp((s.lively - .3) / .7, 0, 1), w = {};
    w.sneaky = go * s.hush; this.glad = s.laugh > .25 && !this.music ? 4 : Math.max(0, this.glad - dt); w.happy = go * clamp(Math.max(this.glad > 0 ? 1 : 0, 1.3 * Math.max(s.laugh, .7 * s.song), e * (1 - .7 * s.firm)), 0, 1) * (1 - w.sneaky); w.proud = go * clamp(Math.max(s.shout, e * (.3 + .7 * s.firm)), 0, 1) * (1 - w.sneaky); w.tired = go * clamp(Math.max(s.low, 1.2 * s.cry), 0, 1) * (1 - w.sneaky); w.relaxed = clamp(.8 - Math.max(w.sneaky, w.happy, w.proud, w.tired), .1, 1);
    for (const m in w) T.at[m] = mix(T.at[m] || 0, w[m], 1 - Math.exp(-dt / 1.2)); const top = Object.keys(w).reduce((a, b) => T.at[b] > T.at[a] ? b : a); T.held += dt; T.wait = T.at[top] > T.at[T.lead] + .08 ? T.wait + dt : 0; if (T.wait > 1.5 && T.held > 5) { T.lead = top; T.held = T.wait = 0; }
    if (this.glad > 0) { T.lead = 'happy'; T.at.happy = Math.max(T.at.happy, .7); T.wait = 0; T.held = 4; }
    let sum = 0; for (const m in w) sum += w[m] = T.at[m]; for (const m in w) w[m] = .4 * w[m] / sum + (m === T.lead ? .6 : 0); return w;
  }
  // Music: which gait, and how many beats does one stride take? The step rate must stay natural.
  fit(s, P) {
    const last = this.level === undefined ? 1 : this.level, e = s.energy + .06 * Math.min(4, Math.max(0, P - 1)), lift = e > (last < 2 ? .72 : .64) ? 2 : e > (last < 1 ? .42 : .34) ? 1 : 0, level = this.level = lift, own = Math.max(.6, (s.f || 2)); let best = null;
    let v = 0, S = 0; for (const m in this.mix) { v += this.mix[m] * (M[m].fV || 1); S += this.mix[m] * (M[m].fS || 1); } const slow = S ? v / S : 1;
    for (const gait of FAMILY[level]) for (const k of [.5, 1, 2, 4]) { const f = own / k, [a, b, c] = BAND[gait].map(x => x * slow), out = f < a / SLACK ? Math.log2(a / SLACK / f) : f > c * SLACK ? Math.log2(f / c / SLACK) : 0, last = this.next, cost = Math.abs(Math.log2(f / b)) + 6 * out + (k === 4 ? .8 : 0) /* four beats in one stride: the front paws land a little beside the beat */ + (last && last.gait === gait ? last.k === k ? -.18 : -.06 : 0); if (!best || cost < best.cost) best = { cost, gait, k, f }; }
    this.next = best; return [best.gait, Math.round(speedOf(best.gait, best.f / slow) * 50) / 50];
  }
}
