// Mesher: collects triangles for everything built from walls, roofs, tubes and shells.
// Every vertex carries facade data so one material can draw brick, glass, tiles and steel.
import * as THREE from '../vendor/three.module.min.js';

// surface styles understood by the shader in facade.js
export const S = {
  walkup: 0, tower: 1, office: 2, glass: 3, retail: 4, shed: 5, school: 6, village: 7, historic: 8, plain: 9, site: 10, villa: 11,
  flat: 20, tile: 21, metal: 22, matte: 30, gloss: 31, paint: 32, glow: 33, brick: 34, lattice: 35, rail: 36, asphalt: 37, relief: 38, lantern: 39, diag: 40, stone: 41, wood: 42, curtain: 43, balcony: 44, fan: 45, shutter: 46, signal: 47, hedge: 48, rock: 49, led: 51, pane: 52, rafter: 53, eave: 54, beam: 55, plaza: 56
};

export const SHOPS = { on: null, all: [] };      // while on: every wall with painted shop fronts is noted here, so that detail.js can hang real boards on it
const cache = new Map(), tmp = new THREE.Color();
export function lin(c) {           // sRGB hex -> linear bytes
  let v = cache.get(c);
  if (!v) { tmp.set(c); v = [Math.round(tmp.r * 255), Math.round(tmp.g * 255), Math.round(tmp.b * 255)]; cache.set(c, v); }
  return v;
}

export class Mesher {
  constructor(cap = 4096) { this.n = 0; this.ni = 0; this.alloc(cap); this.idx = new Uint32Array(cap * 2); }
  alloc(c) {
    const g = (T, k, o) => { const a = new T(c * k); if (o) a.set(o); return a; };
    this.cap = c;
    this.pos = g(Float32Array, 3, this.pos); this.nor = g(Int8Array, 4, this.nor); this.col = g(Uint8Array, 4, this.col);
    this.f = g(Float32Array, 4, this.f); this.h = g(Float32Array, 1, this.h);
  }
  v(x, y, z, nx, ny, nz, c, u, v, s, seed, H) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const i = this.n++, a = i * 3, b = i * 4;
    this.pos[a] = x; this.pos[a + 1] = y; this.pos[a + 2] = z;
    this.nor[b] = nx * 127; this.nor[b + 1] = ny * 127; this.nor[b + 2] = nz * 127;
    this.col[b] = c[0]; this.col[b + 1] = c[1]; this.col[b + 2] = c[2]; this.col[b + 3] = 255;
    this.f[b] = u; this.f[b + 1] = v; this.f[b + 2] = s; this.f[b + 3] = seed; this.h[i] = H;
    return i;
  }
  t(a, b, c) {
    if (this.ni + 3 > this.idx.length) { const o = this.idx; this.idx = new Uint32Array(o.length * 2); this.idx.set(o); }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  scaleY(k, from = 0) { for (let i = from; i < this.n; i++) this.pos[i * 3 + 1] *= k; }      // corrects a finished building to its measured height
  turn(from, cx, cz, a) { const C = Math.cos(a), Q = Math.sin(a); for (let i = from; i < this.n; i++) { const k = i * 3, j = i * 4, x = this.pos[k] - cx, z = this.pos[k + 2] - cz, u = this.nor[j], w = this.nor[j + 2]; this.pos[k] = cx + x * C - z * Q; this.pos[k + 2] = cz + x * Q + z * C; this.nor[j] = u * C - w * Q; this.nor[j + 2] = u * Q + w * C; } }      // turns what was added since vertex `from` about a point
  // vertical wall from p0 to p1 of a positively wound ring
  wall(x0, z0, x1, z1, y0, y1, u0, s, c, seed = .5, H = y1 - y0, y1b = y1, v0 = 0) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < 1e-4) return u0;
    const nx = dz / L, nz = -dx / L;
    const a = this.v(x0, y0, z0, nx, 0, nz, c, u0, v0, s, seed, H), b = this.v(x1, y0, z1, nx, 0, nz, c, u0 + L, v0, s, seed, H);
    const d = this.v(x1, y1b, z1, nx, 0, nz, c, u0 + L, v0 + y1b - y0, s, seed, H), e = this.v(x0, y1, z0, nx, 0, nz, c, u0, v0 + y1 - y0, s, seed, H);
    this.t(b, a, e); this.t(b, e, d); return u0 + L;
  }
  // free quad, counter-clockwise from the outside
  quad(p, q, r, w, c, s = S.matte, seed = .5, uv = null, H = 10) {
    const ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = w[0] - p[0], by = w[1] - p[1], bz = w[2] - p[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const U = Math.hypot(ax, ay, az), V = Math.hypot(bx, by, bz); uv = uv || [0, 0, U, 0, U, V, 0, V];
    const i = this.v(...p, nx, ny, nz, c, uv[0], uv[1], s, seed, H); this.v(...q, nx, ny, nz, c, uv[2], uv[3], s, seed, H);
    this.v(...r, nx, ny, nz, c, uv[4], uv[5], s, seed, H); this.v(...w, nx, ny, nz, c, uv[6], uv[7], s, seed, H);
    this.t(i, i + 1, i + 2); this.t(i, i + 2, i + 3);
  }
  tri3(p, q, r, c, s = S.matte, seed = .5) {
    const ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = r[0] - p[0], by = r[1] - p[1], bz = r[2] - p[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.v(...p, nx, ny, nz, c, 0, 0, s, seed, 10); this.v(...q, nx, ny, nz, c, 3, 0, s, seed, 10); this.v(...r, nx, ny, nz, c, 1.5, 3, s, seed, 10); this.t(i, i + 1, i + 2);
  }
  // horizontal cap over ring [[x,z]...], y number or function(x,z)
  cap_(ring, holes, y, c, s = S.flat, seed = .5, down = false) {
    const V = r => r.map(p => new THREE.Vector2(p[0], p[1])), con = V(ring), hs = holes.map(V);
    const faces = THREE.ShapeUtils.triangulateShape(con, hs), all = con.concat(...hs), b = this.n, fy = typeof y === 'function' ? y : () => y;
    for (const p of all) this.v(p.x, fy(p.x, p.y), p.y, 0, down ? -1 : 1, 0, c, p.x, p.y, s, seed, 1);
    for (const [i, j, k] of faces) {
      const A = all[i], B = all[j], D = all[k], cr = (B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x);
      if ((cr > 0) !== down) this.t(b + i, b + k, b + j); else this.t(b + i, b + j, b + k);
    }
  }
  // ring: positively wound [[x,z],...]
  extrude(ring, y0, y1, s, c, o = {}) {
    ring = wind(ring); const { seed = .5, holes = [], roof = S.flat, roofCol = lin('#8d8a84'), parapet = 0, H = y1 - y0, v0 = 0 } = o;
    if (SHOPS.on && s === S.retail && y0 < .5 && (typeof y1 === 'function' || y1 > 4.3)) SHOPS.on.push([ring, seed, o.shops]); if (SHOPS.on && y0 < .5 && (typeof y1 === 'function' || y1 > 4.2) && s < 60) SHOPS.all.push(ring);
    const f = typeof y1 === 'function' ? y1 : () => y1; const HH = typeof y1 === 'function' ? o.H || 20 : H;
    for (const [r, sgn] of [[ring, 1], ...holes.map(h => [wind(h).slice().reverse(), 1])]) {
      let u = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; u = this.wall(p[0], p[1], q[0], q[1], y0, f(...p) + parapet, u, o.shops != null && r === ring ? s + (i < 30 && o.shops >> i & 1 ? .125 : .25) : s, c, seed, HH, f(...q) + parapet, v0); }      // .125 a wall with shops, .25 without: tools/build_fronts.py
    }
    if (roof !== null) this.cap_(ring, holes, y1, roofCol, roof, seed);
  }
  box(cx, y0, cz, w, h, d, ang, s, c, o = {}) { this.extrude(rectRing(cx, cz, w, d, ang), y0, y0 + h, s, c, { roofCol: c, roof: S.matte, ...o }); }
  // cone / cylinder along y
  cyl(cx, y0, cz, r0, r1, h, seg, s, c, o = {}) {
    const { cap = true, seed = .5, capCol = c, capS = S.matte, H = h, a0 = 0, a1 = Math.PI * 2, sx = 1, sz = 1, rot = 0 } = o, b = this.n, sl = (r0 - r1) / h, nl = Math.hypot(1, sl);
    const cr = Math.cos(rot), sr = Math.sin(rot);
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (a1 - a0) * i / seg, ca = Math.cos(a) * sx, sa = Math.sin(a) * sz, X = ca * cr - sa * sr, Z = ca * sr + sa * cr, u = a * Math.max(r0, r1);
      this.v(cx + X * r0, y0, cz + Z * r0, X / nl, sl / nl, Z / nl, c, u, 0, s, seed, H); this.v(cx + X * r1, y0 + h, cz + Z * r1, X / nl, sl / nl, Z / nl, c, u, h, s, seed, H);
    }
    for (let i = 0; i < seg; i++) { const k = b + i * 2; this.t(k, k + 1, k + 3); this.t(k, k + 3, k + 2); }
    if (cap && r1 > 0.01) {
      const ring = []; for (let i = 0; i < seg; i++) { const a = a0 + (a1 - a0) * i / seg, ca = Math.cos(a) * sx, sa = Math.sin(a) * sz; ring.push([cx + (ca * cr - sa * sr) * r1, cz + (ca * sr + sa * cr) * r1]); }
      this.cap_(ring, [], y0 + h, capCol, capS, seed);
    }
  }
  // surface of revolution; prof = [[r, y, style, colour], ...]
  lathe(cx, cz, prof, seg, seed = .5, sx = 1, sz = 1, rot = 0) {
    for (let k = 0; k + 1 < prof.length; k++) { const [r0, y0, s, c] = prof[k], [r1, y1] = prof[k + 1]; this.cylV(cx, y0, cz, r0, r1, y1 - y0, seg, s, c, seed, prof[prof.length - 1][1], sx, sz, rot, y0); }
  }
  cylV(cx, y0, cz, r0, r1, h, seg, s, c, seed, H, sx, sz, rot, v0) {
    const b = this.n, hh = Math.abs(h) < 1e-3 ? 1e-3 : h, sl = (r0 - r1) / hh, nl = Math.hypot(1, sl), cr = Math.cos(rot), sr = Math.sin(rot);
    for (let i = 0; i <= seg; i++) {
      const a = Math.PI * 2 * i / seg, ca = Math.cos(a) * sx, sa = Math.sin(a) * sz, X = ca * cr - sa * sr, Z = ca * sr + sa * cr, u = a * Math.max(r0, r1);
      this.v(cx + X * r0, y0, cz + Z * r0, X / nl, sl / nl, Z / nl, c, u, v0, s, seed, H); this.v(cx + X * r1, y0 + h, cz + Z * r1, X / nl, sl / nl, Z / nl, c, u, v0 + h, s, seed, H);
    }
    for (let i = 0; i < seg; i++) { const k = b + i * 2; this.t(k, k + 1, k + 3); this.t(k, k + 3, k + 2); }
  }
  tube(p, q, r, c, s = S.paint, seg = 5, r2 = r) {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d); if (L < 1e-4) return; const w = d.map(k => k / L);
    const a = Math.abs(w[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let u = [w[1] * a[2] - w[2] * a[1], w[2] * a[0] - w[0] * a[2], w[0] * a[1] - w[1] * a[0]]; const lu = Math.hypot(...u); u = u.map(k => k / lu);
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], b = this.n;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg * Math.PI * 2, C = Math.cos(t), D = Math.sin(t), n = [u[0] * C + v[0] * D, u[1] * C + v[1] * D, u[2] * C + v[2] * D];
      this.v(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, ...n, c, t * r, 0, s, .5, L); this.v(q[0] + n[0] * r2, q[1] + n[1] * r2, q[2] + n[2] * r2, ...n, c, t * r, L, s, .5, L);
    }
    for (let i = 0; i < seg; i++) { const k = b + i * 2; this.t(k, k + 2, k + 3); this.t(k, k + 3, k + 1); }
  }
  path(pts, r, c, s = S.paint, seg = 5) { for (let i = 0; i + 1 < pts.length; i++) this.tube(pts[i], pts[i + 1], typeof r === 'function' ? r(i / (pts.length - 1)) : r, c, s, seg, typeof r === 'function' ? r((i + 1) / (pts.length - 1)) : r); }
  // ribbon between two 3D polylines, optionally thickened downwards
  band(A, B, c, s = S.paint, thick = 0, seed = .5) {
    let u = 0;
    for (let i = 0; i + 1 < A.length; i++) {
      const p = A[i], q = A[i + 1], r = B[i + 1], w = B[i], L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), W = Math.hypot(w[0] - p[0], w[1] - p[1], w[2] - p[2]);
      this.quad(p, q, r, w, c, s, seed, [u, 0, u + L, 0, u + L, W, u, W]);
      if (thick) {
        const lo = k => [k[0], k[1] - thick, k[2]];
        this.quad(lo(w), lo(r), lo(q), lo(p), c, s, seed); this.quad(lo(p), lo(q), q, p, c, s, seed); this.quad(w, r, lo(r), lo(w), c, s, seed);
      } u += L;
    }
  }
  // smooth grid surface; f(i/n, j/m) -> [x,y,z]
  grid(n, m, f, c, s = S.paint, o = {}) {
    const { seed = .5, H = 20, us = 1, vs = 1, flip = false } = o, P = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) P.push(f(i / n, j / m));
    const at = (i, j) => P[Math.min(m, Math.max(0, j)) * (n + 1) + Math.min(n, Math.max(0, i))], b = this.n, cols = typeof c === 'function' ? c : () => c;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const p = at(i, j), a = at(i + 1, j), a2 = at(i - 1, j), d = at(i, j + 1), d2 = at(i, j - 1), ax = a[0] - a2[0], ay = a[1] - a2[1], az = a[2] - a2[2], bx = d[0] - d2[0], by = d[1] - d2[1], bz = d[2] - d2[2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = (Math.hypot(nx, ny, nz) || 1) * (flip ? -1 : 1); if (o.nf) { [nx, ny, nz] = o.nf(i / n, j / m); const q = Math.hypot(nx, ny, nz) * Math.sign(l); nx /= q / Math.abs(l); ny /= q / Math.abs(l); nz /= q / Math.abs(l); }
      this.v(p[0], p[1], p[2], nx / l, ny / l, nz / l, cols(i / n, j / m), i / n * us, j / m * vs, s, seed, H);
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = b + j * (n + 1) + i, l = k + n + 1; if (flip) { this.t(k, l, k + 1); this.t(k + 1, l, l + 1); } else { this.t(k, k + 1, l); this.t(k + 1, l + 1, l); } }
  }
  ball(cx, cy, cz, r, c, s = S.paint, n = 10, m = 7, sy = 1) { this.grid(n, m, (u, v) => { const a = u * Math.PI * 2, b = (v - .5) * Math.PI; return [cx + Math.cos(a) * Math.cos(b) * r, cy + Math.sin(b) * r * sy, cz + Math.sin(a) * Math.cos(b) * r]; }, c, s, { flip: true, nf: (u, v) => { const a = u * Math.PI * 2, b = (v - .5) * Math.PI; return [Math.cos(a) * Math.cos(b), Math.sin(b) / sy, Math.sin(a) * Math.cos(b)]; } }); }
  // traditional roof. tg = 1 full hip, .55 hip-and-gable, 0 plain gable
  roofCN(cx, cz, w, d, y, rise, o = {}) {
    const { ang = 0, over = 1.4, curl = .55, c = lin('#8b908e'), ridge = o.c ? o.c.map(v => v * .72) : lin('#777c7b'), tg = .55, under = lin('#53342b'), n = 10, m = 6, glow = false } = o;
    const W = w / 2 + over, D = d / 2 + over, C = Math.cos(ang), Z = Math.sin(ang), k = tg > 0 ? Math.min(W * .9, D * 1.15) : Math.min(W, D) * .7;
    const put = (x, yy, z) => [cx + x * C - z * Z, yy, cz + x * Z + z * C], Y = t => y + rise * (.42 * t + .58 * t * t);
    const lift = (x, z) => { const a = Math.max(0, 1 - (W - Math.abs(x)) / k), b = Math.max(0, 1 - (D - Math.abs(z)) / k); return curl * a * a * b * b; };
    const X = t => tg <= 0 ? W : W - Math.min(t, tg) * D;
    for (const sg of [1, -1]) {
      this.grid(n, m, (u, v) => { const x = (u * 2 - 1) * X(v) * sg, z = D * (1 - v) * sg; return put(x, Y(v) + (tg > 0 ? lift(x, z) : 0), z); }, c, S.tile, { us: 2 * W, vs: D, seed: .3 });
      if (tg > 0) {
        this.grid(n, m, (u, v) => { const t = v * tg, z = -(u * 2 - 1) * D * (1 - t) * sg, x = X(t) * sg; return put(x, Y(t) + lift(x, z), z); }, c, S.tile, { us: 2 * D, vs: D * tg, seed: .3 });
      }
      if (tg < 1) { const x = X(tg) * sg, z = D * (1 - tg); const a = put(x, Y(tg), z), b = put(x, Y(tg), -z), e = put(x, Y(1), 0); const gc = tg <= 0 ? lin('#8a8984') : under, gs = tg <= 0 ? S.brick : S.wood; sg > 0 ? this.tri3(a, b, e, gc, gs) : this.tri3(b, a, e, gc, gs); }
    }
    // eave underside and ridges
    const e = [put(-W, y - .12, -D), put(W, y - .12, -D), put(W, y - .12, D), put(-W, y - .12, D)], big = Math.min(w, d) > 2.4 && over > .55;
    if (!big) this.quad(e[0], e[1], e[2], e[3], under, S.wood);
    else { const q = Math.min(over + .25, D * .8), up = Math.min(q * .34, (Y(q / D) - y) * .55), eh = .2; { const a = put(-W + q, y + up - .16, -D + q), b = put(W - q, y + up - .16, -D + q), g = put(W - q, y + up - .16, D - q), h = put(-W + q, y + up - .16, D - q); this.quad(a, b, g, h, under, S.wood); }
      for (const sg of [1, -1]) for (const side of tg > 0 ? [0, 1] : [0]) { const A = side ? D : W, B = side ? W : D, at = (t, v) => { const a = (t * 2 - 1) * (A - q * v) * sg, b = (B - q * v) * sg; return side ? [b, -a] : [a, b]; }, h = (x, z) => tg > 0 ? lift(x, z) : 0;
        this.grid(n, 1, (u, v) => { const [x, z] = at(u, v), [x0, z0] = at(u, 0); return put(x, y - eh + (h(x0, z0) * (1 - v * .75)) + (up + .04) * v, z); }, under, S.rafter, { flip: true, us: 2 * A, vs: q, seed: .3 });
        this.grid(n, 1, (u, v) => { const [x, z] = at(u, 0); return put(x, y - eh + eh * v + h(x, z) + .02, z); }, c, S.eave, { us: 2 * A, vs: eh, seed: .3 }); } }
    if (o.brackets) { const bh = o.brackets, bw = w / 2 - .05, bd = d / 2 - .05, cs = [lin('#2d6f63'), lin('#2f5688')]; for (const side of [0, 1]) { const A = side ? bd : bw, B = side ? bw : bd, cnt = Math.max(2, Math.round(A * 2 / .95)); for (const sg of [1, -1]) for (let i = 0; i <= cnt; i++) for (let j = 0; j < 3; j++) { const a = (i / cnt * 2 - 1) * A, b = (B + .1 + j * .24) * sg, l = .34 + j * .2, [x, z] = side ? [b, a] : [a, b], [X0, , Z0] = put(x, 0, z); this.box(X0, y - bh + j * bh / 3, Z0, side ? .3 : l, bh / 3 * .72, side ? l : .3, ang, S.paint, cs[(i + j) % 2]); } } }
    const rx = X(1), r = Math.min(.32, rise * .1 + .08), top = Y(1) + r * .5;
    if (rx > .2 && big && !o.plain && tg > 0 && rise > 1.4) { const t = r * .9, [mx, , mz] = put(0, 0, 0); this.box(mx, top - r, mz, rx * 2, r * 2.9, t * 1.3, ang, S.matte, ridge); this.box(mx, top + r * 1.7, mz, rx * 2, r * .45, t * 2, ang, S.matte, ridge);
      for (const a of [-1, 1]) { const [ex, , ez] = put(a * (rx - r * .2), 0, 0); this.box(ex, top - r * .6, ez, r * 2.4, r * 3.4, r * 1.15, ang, S.matte, ridge); this.path([put(a * (rx + r * .8), top + r * 2.6, 0), put(a * (rx + r * 1.25), top + r * 3.6, 0), put(a * (rx + r * .75), top + r * 4.5, 0), put(a * (rx - r * .2), top + r * 4.5, 0), put(a * (rx - r * .4), top + r * 3.8, 0)], r * .36, ridge, S.matte, 5); }
      if (W > 5) for (const a of [-1, 1]) for (const b of [-1, 1]) for (let i = 0; i < 5; i++) { const t0 = (.05 + i * .055) * (D > 6 ? 1 : 1.3), x = X(t0) * a, z = D * (1 - t0) * b, [px, , pz] = put(x, 0, z), h0 = Y(t0) + lift(x, z) + r * .7; this.box(px, h0, pz, .13, .3, .13, ang, S.matte, ridge); this.ball(px, h0 + .34, pz, .1, ridge, S.matte, 5, 4); } }
    else
    if (rx > .2) { this.tube(put(-rx, top, 0), put(rx, top, 0), r, ridge, S.matte, 6); if (!o.plain) for (const q of [-1, 1]) { this.tube(put(q * rx, top, 0), put(q * (rx - .2), top + r * 4, 0), r * 1.1, ridge, S.matte, 5, r * .4); } }
    else this.ball(...put(0, Y(1) + r * 2, 0), r * 2.2, ridge, S.matte, 8, 6, 1.4);
    if (tg > 0) for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const P = []; for (let i = 0; i <= 5; i++) { const t = i / 5 * tg, x = X(t) * a, z = D * (1 - t) * b; P.push(put(x, Y(t) + lift(x, z) + r * .4, z)); } this.path(P, r * .75, ridge, S.matte, 5);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n, A = (a, k, norm) => new THREE.BufferAttribute(a.slice(0, n * k), k, norm);
    g.setAttribute('position', A(this.pos, 3)); g.setAttribute('normal', A(this.nor, 4, true)); g.setAttribute('color', A(this.col, 4, true));
    g.setAttribute('aF', A(this.f, 4)); g.setAttribute('aH', A(this.h, 1)); g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.ni), 1)); return g;
  }
}

export function wind(r) { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a > 0 ? r : r.slice().reverse(); }
export function rectRing(cx, cz, w, d, a = 0) { const c = Math.cos(a), s = Math.sin(a); return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]); }
export function circle(cx, cz, r, n = 24, a0 = 0, a1 = Math.PI * 2, close = false) { const o = []; for (let i = 0; i < n + (close ? 1 : 0); i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } return o; }
export function hash(a, b = 0) { let x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); }
