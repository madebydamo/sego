// Soft skin. The graphics card calculates each skin point one time per picture; the coat, its hair layers, the X-ray view and the shadow all use the result.
// point = blend of bone movements (rest point + corrections). The corrections come from a simulation of his soft body (model/soft/): they hold the volume at the joints, let the skin slide and make folds.
(function (root) {
'use strict';
// how much the bones around a body part are turned, compared with the resting dog: rotation vectors, weighted
function features(def, W, out) {
  let n = 0; for (const [a, b, s] of def) { const p = W[a], q = W[b]; let x = p[3] * q[0] - p[0] * q[3] - p[1] * q[2] + p[2] * q[1], y = p[3] * q[1] + p[0] * q[2] - p[1] * q[3] - p[2] * q[0], z = p[3] * q[2] - p[0] * q[1] + p[1] * q[0] - p[2] * q[3], w = p[3] * q[3] + p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const l = Math.hypot(x, y, z), k = l < 1e-6 ? 2 : 2 * Math.atan2(l, w) / l; out[n++] = x * k * s[0]; out[n++] = y * k * s[1]; out[n++] = z * k * s[2]; } return n;
}
const HEAD = 'uniform highp usampler2D uPos, uNrm; attribute float uid;\nvec3 oct(vec2 e) { vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-v.z, 0.); v.x += v.x >= 0. ? -t : t; v.y += v.y >= 0. ? -t : t; return normalize(v); }\n';
class Skin {
  // A: reads an array from the page data. groups: the learned body parts
  constructor(T, ren, D, A, rig) {
    this.ren = ren; this.rig = rig; const P = A('body_p'), n = this.n = P.length / 3, w = 512, h = Math.ceil(n / w), N = A('body_n'), C = A('body_c'), J = A('body_j'), Wt = A('body_w'), JW = new Uint32Array(n * 4), E = Int32Array.from(A('body_e'), (x, i) => x + (i >> 2)), G = D.soft ? D.soft.groups : [], K = this.K = D.soft ? Math.max(...D.soft.groups.map(g => g.s.length)) : 1, ns = this.ns = D.soft ? D.soft.n : 0, SL = 3; this.G = G; this.w = w;
    const dt = (a, f, t, i, W = w, H = h) => { const x = new T.DataTexture(a, W, H, f, t); if (i) x.internalFormat = i; x.needsUpdate = true; return x; }, F4 = (a, s, k) => { const o = new Float32Array(w * h * 4); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) o[4 * i + c] = a[s * i + c] * k; } return dt(o, T.RGBAFormat, T.FloatType); }, U4 = (a, Q) => { const o = new Q(w * h * 4); o.set(a); return dt(o, T.RGBAIntegerFormat, Q === Uint8Array ? T.UnsignedByteType : T.UnsignedIntType, Q === Uint8Array ? 'RGBA8UI' : 'RGBA32UI'); };
    for (let i = 0; i < n * 8; i++) { const o = 4 * (i >> 3) + (i >> 2 & 1), s = 8 * (i & 3); JW[o] |= J[i] << s; JW[o + 2] |= Wt[i] << s; } // eight bones and eight weights of a point: one pixel
    // corrections: small numbers for each point, in one stack of pictures
    const hb = Math.max(1, Math.ceil(ns / w)), B = new Uint16Array(w * hb * 4 * SL * K), gid = new Uint8Array(w * h * 4).fill(255), half = T.DataUtils.toHalfFloat;
    G.forEach((g, gi) => { const V = A(g.v), b = A(g.b), m = V.length;
      for (let i = 0; i < m; i++) { const v = V[i]; let s = 0; while (s < SL && gid[4 * v + s] !== 255) s++; if (s === SL) continue; gid[4 * v + s] = gi; for (let k = 0; k < K; k++) for (let c = 0; c < 3; c++) B[((s * K + k) * w * hb + v) * 4 + c] = k < g.s.length ? half(b[(k * 3 + c) * m + i] * g.s[k]) : 0; } g.C = A(g.c); g.L = A(g.l); g.phi = new Float32Array(g.d); });
    const bt = new T.DataArrayTexture(B, w, hb, SL * K); bt.format = T.RGBAFormat; bt.type = T.HalfFloatType; bt.needsUpdate = true;
    this.bone = new Float32Array(rig.length * 8); this.boneT = dt(this.bone, T.RGBAFormat, T.FloatType, null, 2, rig.length); this.cf = new Float32Array(Math.max(1, G.length) * K);
    const rt = () => new T.WebGLRenderTarget(w, h, { format: T.RGBAIntegerFormat, type: T.UnsignedIntType, internalFormat: 'RGBA32UI', minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false, generateMipmaps: false }); this.pos = rt(); this.nrm = rt();
    const U = { P: { value: F4(P, 3, 1) }, J: { value: U4(JW, Uint32Array) }, G: { value: U4(gid, Uint8Array) }, B: { value: bt }, Q: { value: this.boneT }, cf: { value: this.cf } }, vs = 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }', pre = 'precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; precision highp sampler2DArray; out uvec4 o; const int W = ' + w + ', N = ' + n + ';\n';
    const mat = (u, f) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, vertexShader: vs, fragmentShader: pre + f, depthTest: false, depthWrite: false, blending: T.NoBlending });
    this.m1 = mat(U, `uniform sampler2D P, Q; uniform usampler2D J, G; uniform sampler2DArray B; uniform float cf[${this.cf.length}];
void main() { ivec2 c = ivec2(gl_FragCoord.xy); int i = c.y * W + c.x; if (i >= N) discard; vec3 p = texelFetch(P, c, 0).xyz, x = vec3(0.);
  if (i < ${ns}) { uvec4 g = texelFetch(G, c, 0); for (int s = 0; s < ${SL}; s++) { if (g[s] == 255u) break; int b = int(g[s]) * ${K}; for (int k = 0; k < ${K}; k++) p += cf[b + k] * texelFetch(B, ivec3(c, s * ${K} + k), 0).xyz; } }
  uvec4 jw = texelFetch(J, c, 0); float t = 0.; for (int k = 0; k < 8; k++) { int h = 8 * (k & 3), e = k >> 2, j = int(jw[e] >> h & 255u); float a = float(jw[e + 2] >> h & 255u); if (a == 0.) continue; vec4 q = texelFetch(Q, ivec2(0, j), 0); x += a * (p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p) + texelFetch(Q, ivec2(1, j), 0).xyz); t += a; }
  o = uvec4(floatBitsToUint(x / t), 0u); }`);
    this.m2 = mat({ P: U.P, X: { value: this.pos.texture }, E: { value: U4(E, Uint32Array) }, Nr: { value: F4(N, 3, 1 / 32767) }, C: { value: F4(C, 4, 1 / 127) } }, `uniform sampler2D P, Nr, C; uniform usampler2D X, E;
ivec2 at(uint i) { return ivec2(int(i) % W, int(i) / W); } vec3 r(uint i) { return texelFetch(P, at(i), 0).xyz; } vec3 x(uint i) { return uintBitsToFloat(texelFetch(X, at(i), 0).xyz); }
mat3 fr(vec3 a, vec3 b) { vec3 n = cross(a, b); float l = length(n); n = l > 1e-12 ? n / l : vec3(0., 1., 0.); a = normalize(a); return mat3(a, cross(n, a), n); }
uint pk(vec3 v) { v /= abs(v.x) + abs(v.y) + abs(v.z); vec2 e = v.z >= 0. ? v.xy : (1. - abs(v.yx)) * vec2(v.x >= 0. ? 1. : -1., v.y >= 0. ? 1. : -1.); return packSnorm2x16(e); }
void main() { ivec2 c = ivec2(gl_FragCoord.xy); if (c.y * W + c.x >= N) discard; uvec4 e = texelFetch(E, c, 0); mat3 R = fr(x(e.x) - x(e.z), x(e.y) - x(e.w)) * transpose(fr(r(e.x) - r(e.z), r(e.y) - r(e.w))); vec3 k = texelFetch(C, c, 0).xyz; float l = length(k); o = uvec4(pk(normalize(R * texelFetch(Nr, c, 0).xyz)), pk(l > .01 ? R * k / l : vec3(0., 0., 1.)), floatBitsToUint(l), 0u); }`);
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.quad = new T.Mesh(q, this.m1); this.quad.frustumCulled = false; this.sc = new T.Scene(); this.sc.add(this.quad); this.cam = new T.Camera(); this.on = 1;
    this.U = { uPos: { value: this.pos.texture }, uNrm: { value: this.nrm.texture } }; this.depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); this.depth.onBeforeCompile = s => this.hook(s);
  }
  // puts the calculated points in a normal three.js material; add = more vertex code (p = point, n = normal, comb = direction of the hair)
  hook(s, add = '') { Object.assign(s.uniforms, this.U); s.vertexShader = HEAD + s.vertexShader.replace('#include <beginnormal_vertex>', '').replace('#include <begin_vertex>', 'vec3 transformed = skinP;').replace('void main() {', 'void main() {\nivec2 ic = ivec2(int(uid) % ' + this.w + ', int(uid) / ' + this.w + '); uvec4 nq = texelFetch(uNrm, ic, 0); vec3 skinP = uintBitsToFloat(texelFetch(uPos, ic, 0).xyz), objectNormal = oct(unpackSnorm2x16(nq.x)), comb = oct(unpackSnorm2x16(nq.y)) * uintBitsToFloat(nq.z);\n' + add); }
  update(W, P, F = W) { // F: bones for the learned corrections, if they are not the same
    const { rig, bone: b, cf, K } = this; for (let i = 0; i < rig.length; i++) { const q = W[i], h = rig[i].h, p = P[i], x = q[0], y = q[1], z = q[2], w = q[3], tx = 2 * (y * h[2] - z * h[1]), ty = 2 * (z * h[0] - x * h[2]), tz = 2 * (x * h[1] - y * h[0]), o = 8 * i; b[o] = x; b[o + 1] = y; b[o + 2] = z; b[o + 3] = w; b[o + 4] = p[0] - (h[0] + w * tx + y * tz - z * ty); b[o + 5] = p[1] - (h[1] + w * ty + z * tx - x * tz); b[o + 6] = p[2] - (h[2] + w * tz + x * ty - y * tx); } this.boneT.needsUpdate = true;
    this.G.forEach((g, gi) => { const d = features(g.f, F, g.phi), { phi, C, L } = g, m = C.length / d, R = g.s.length; cf.fill(0, gi * K, gi * K + K); for (let k = 0; k < R; k++) cf[gi * K + k] = L[k]; let r = 1; for (let i = 0; i < d; i++, r++) for (let k = 0; k < R; k++) cf[gi * K + k] += phi[i] * L[r * R + k]; for (let c = 0; c < m; c++, r++) { let s = 0; for (let i = 0; i < d; i++) { const e = phi[i] - C[c * d + i]; s += e * e; } s = Math.sqrt(s + 1e-4); for (let k = 0; k < R; k++) cf[gi * K + k] += s * L[r * R + k]; } if (!this.on) for (let k = 0; k < K; k++) cf[gi * K + k] = 0; });
    const { ren } = this, o = ren.getRenderTarget(), ac = ren.autoClear; ren.autoClear = false; this.quad.material = this.m1; ren.setRenderTarget(this.pos); ren.render(this.sc, this.cam); this.quad.material = this.m2; ren.setRenderTarget(this.nrm); ren.render(this.sc, this.cam); ren.setRenderTarget(o); ren.autoClear = ac;
  }
}
root.Soft = { Skin, features };
})(typeof window !== 'undefined' ? window : globalThis);
