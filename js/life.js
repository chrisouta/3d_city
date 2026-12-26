// Things that move: cars and buses, trains, boats and, above all, kites.
import * as THREE from 'three';
import { Mesher, S, lin, hash } from './mesher.js';
import { scooter } from './detail.js';
import { U } from './facade.js';
import { WATER_Y } from './ground.js';
import { car, bus, trike, truck, schoolbus } from './cars.js';

const M = new THREE.Matrix4(), BM = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YZX'), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

export class Track {                 // polyline with height, sampled by distance
  constructor(p) { this.p = p; this.d = [0]; for (let i = 1; i < p.length; i++) this.d.push(this.d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); this.L = this.d[this.d.length - 1]; }
  at(s, o) { const d = this.d; let a = 0, b = d.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (d[m] <= s) a = m; else b = m; } const p = this.p[a], q = this.p[a + 1], l = d[a + 1] - d[a] || 1, f = (s - d[a]) / l; o.x = p[0] + (q[0] - p[0]) * f; o.z = p[1] + (q[1] - p[1]) * f; o.y = (p[2] || 0) + ((q[2] || 0) - (p[2] || 0)) * f; o.dx = (q[0] - p[0]) / l; o.dz = (q[1] - p[1]) / l; o.dy = ((q[2] || 0) - (p[2] || 0)) / l; return o; }
}

const VC = { rim: lin('#a9adb0'), tyre: lin('#121212'), glass: lin('#10171d'), white: lin('#ffffff'), dark: lin('#1b1d1f') };
function wheel(m, x, z, r, w = .2, n = 9) { const sg = Math.sign(z); m.tube([x, r, z - sg * w / 2], [x, r, z + sg * w / 2], r, VC.tyre, S.matte, n); { const o = m.n, q = z + sg * w / 2; m.v(x, r, q, 0, 0, sg, VC.tyre, 0, 0, S.matte, .5, 1); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; m.v(x + Math.cos(a) * r, r + Math.sin(a) * r, q, 0, 0, sg, VC.tyre, 0, 0, S.matte, .5, 1); if (i) sg > 0 ? m.t(o, o + i, o + i + 1) : m.t(o, o + i + 1, o + i); } } const o = m.n, q = z + sg * (w / 2 + .004); m.v(x, r, q, 0, 0, sg, VC.rim, 0, 0, S.paint, .5, 1); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; m.v(x + Math.cos(a) * r * .62, r + Math.sin(a) * r * .62, q, 0, 0, sg, i % 2 ? VC.rim : VC.dark, 0, 0, S.paint, .5, 1); } for (let i = 1; i <= n; i++) sg > 0 ? m.t(o, o + i, o + i + 1) : m.t(o, o + i + 1, o + i); }
function hull(m, P, w, col, s = S.paint, taper = 0) { const sd = s === S.gloss ? -1 : .5;      // side profile [x, y] going up the back, over and down the front, extruded across the car
  const y0 = P[0][1], H = Math.max(...P.map(p => p[1])) - y0, Z = p => w - taper * (p[1] - y0) / H; for (let i = 0; i + 1 < P.length; i++) { const p = P[i], q = P[i + 1]; m.quad([p[0], p[1], Z(p)], [q[0], q[1], Z(q)], [q[0], q[1], -Z(q)], [p[0], p[1], -Z(p)], col, s, sd); }
  for (const e of [1, -1]) for (let i = 1; i + 1 < P.length; i++) { const v = k => [P[k][0], P[k][1], e * Z(P[k])]; e > 0 ? m.tri3(v(0), v(i + 1), v(i), col, s, sd) : m.tri3(v(0), v(i), v(i + 1), col, s, sd); }
}
// 0 saloon, 2 van, 3 SUV, 4 scooter with rider, 5 and 6 plain saloons for the far distance; the near ones are in cars.js
function carGeo(kind) {
  const m = new Mesher(600), g = VC.glass, w = VC.tyre, W = VC.white, body = (L, H0, H, D, c, s) => m.box(0, H0, 0, L, H, D, 0, s ?? S.paint, c), lamp = (x, y, z, h, d, c) => m.box(x, y, z, .06, h, d, 0, S.glow, lin(c));
  if (kind === 6) { m.box(0, .3, 0, 4.4, .64, 1.78, 0, S.paint, W); m.box(-.25, .94, 0, 2.3, .5, 1.5, 0, S.gloss, g, { seed: -1, roofCol: W, roof: S.paint }); return m.geometry(); }
  if (kind === 5) { body(4.4, .32, .62, 1.78, W); const y = .94, t = 1.45; for (const sg of [1, -1]) { m.quad([sg > 0 ? -1.75 : 1.35, y, sg * .82], [sg > 0 ? 1.35 : -1.75, y, sg * .82], [sg > 0 ? .55 : -1.2, t, sg * .66], [sg > 0 ? -1.2 : .55, t, sg * .66], g, S.gloss, -1); } m.quad([1.35, y, .82], [1.35, y, -.82], [.55, t, -.66], [.55, t, .66], g, S.gloss, -1); m.quad([-1.75, y, -.82], [-1.75, y, .82], [-1.2, t, .66], [-1.2, t, -.66], g, S.gloss, -1); m.quad([-1.2, t, .66], [.55, t, .66], [.55, t, -.66], [-1.2, t, -.66], W, S.paint); for (const x of [1.35, -1.35]) for (const z of [-1, 1]) m.box(x, 0, z * .84, .66, .62, .2, 0, S.matte, w); return m.geometry(); }
  if (kind === 0 || kind === 3) {
    const k = kind === 3, L = k ? 2.35 : 2.3, y = k ? 1.05 : .93, t = k ? 1.68 : 1.44; hull(m, k ? [[-L, .34], [-L - .04, .8], [-L + .06, y], [1.05, y + .02], [2.1, .92], [L, .7], [L, .34]] : [[-L, .3], [-L - .03, .66], [-L + .12, .9], [-1.65, y], [1.0, y], [2.0, .76], [L, .56], [L - .03, .3]], .9, W, S.paint, .05);
    const G = k ? [[-2.22, y], [-2.0, t], [.35, t], [1.12, y]] : [[-1.72, y], [-1.05, t], [.3, t], [1.12, y]]; hull(m, G, .845, g, S.gloss, .17); m.quad([G[1][0] - .02, t + .015, .69], [G[2][0] + .03, t + .015, .69], [G[2][0] + .03, t + .015, -.69], [G[1][0] - .02, t + .015, -.69], W, S.paint);
    for (const e of [1, -1]) { for (const x of k ? [-1.25, -.2] : [-.25]) m.tube([x, y, e * .862], [x, t, e * .69], .035, W, S.paint, 4); m.tube([G[2][0], t, e * .69], [G[3][0], y, e * .85], .04, W, S.paint, 4); m.tube([G[1][0], t, e * .69], [G[0][0], y, e * .85], k ? .09 : .06, W, S.paint, 4); m.box(.78, y + .02, e * .98, .2, .14, .2, 0, S.paint, W); lamp(L - .02, k ? .72 : .6, e * .64, .13, .4, '#f4f1e6'); lamp(-L, k ? .78 : .68, e * .66, .15, .36, '#8e120c'); wheel(m, 1.42, e * .84, k ? .37 : .33); wheel(m, -1.38, e * .84, k ? .37 : .33); m.box(0, .26, e * .86, 2.1, .1, .08, 0, S.matte, VC.dark); }
    m.box(L + .01, .42, 0, .03, .12, .44, 0, S.paint, lin('#1f4fa0')); m.box(-L - .02, .5, 0, .03, .12, .44, 0, S.paint, lin('#1f4fa0')); m.box(L, .32, 0, .05, .16, 1.5, 0, S.matte, VC.dark);
  } else if (kind === 2) {
    hull(m, [[-3.1, .5], [-3.1, 2.75], [.9, 2.75], [.9, .5]], 1.12, lin('#d9dbd9'), S.metal); hull(m, [[1, .42], [1, 2.2], [2.05, 2.2], [2.55, 1.35], [2.65, .9], [2.65, .42]], 1.02, W, S.paint, .06); m.quad([2.1, 2.1, .9], [2.52, 1.42, .92], [2.52, 1.42, -.92], [2.1, 2.1, -.9], g, S.gloss, -1); for (const e of [-1, 1]) { m.box(1.72, 1.35, e * .99, .75, .62, .04, 0, S.gloss, g, { seed: -1 }); lamp(2.65, .72, e * .74, .18, .34, '#f4f1e6'); lamp(-3.1, .62, e * .9, .2, .2, '#8e120c'); wheel(m, 1.8, e * .92, .4, .24); wheel(m, -2, e * .92, .4, .3); }
  } else {
    scooter(m, 0, 0, 0, W); const sk = lin('#c99b78'), j = W, tr = lin('#2a2d36'); m.box(-.22, .78, 0, .24, .62, .4, 0, S.matte, j); for (const e of [-1, 1]) { m.tube([-.16, .82, e * .12], [.18, .76, e * .13], .075, tr, S.matte, 5); m.tube([.18, .76, e * .13], [.12, .34, e * .12], .06, tr, S.matte, 5); m.tube([-.18, 1.32, e * .22], [.3, 1.05, e * .26], .05, j, S.matte, 5); } m.ball(-.18, 1.56, 0, .13, sk, S.matte, 8, 6, 1.1); m.ball(-.2, 1.62, 0, .15, lin('#e9e6dc'), S.paint, 8, 5, .8); lamp(.56, .74, 0, .1, .12, '#f4f1e6');
  }
  return m.geometry();
}

// Traffic follows the mapped streets, keeps right, queues at red lights and thins out away from the viewer
function vehicleCounts(count) {
    const nBus = Math.round(count * .035), nVan = Math.round(count * .06), nSuv = Math.round(count * .3), nEb = Math.round(count * .22), kinds = [[0, count - nBus - nVan - nSuv], [1, Math.ceil(nBus * .4)], [10, Math.ceil(nBus * .35)], [11, Math.ceil(nBus * .15)], [12, Math.ceil(nBus * .1)], [13, Math.round(count * .035)], [14, Math.round(count * .025)], [15, Math.round(count * .03)], [16, Math.round(count * .008)], [2, nVan], [3, nSuv], [4, nEb], [7, Math.round(count * .035)], [8, Math.round(count * .035)], [9, Math.round(count * .06)]];
    return kinds;
}

export class Traffic {
  constructor(group, net, facade, count, focus, stops = []) {
    this.paths = net.filter(r => r[0] === 'path').map(r => { const p = []; for (let i = 5; i + 2 < r.length; i += 3) p.push([r[i] / 10, r[i + 1] / 10, r[i + 2] / 10]); return { cls: r[2], one: r[3] & 1, nw: r[3] & 4, w: r[4] / 10, t: new Track(p), f: [], b: [] }; });
    const W8 = { primary: 2.1, trunk: 2, motorway: 1.4, secondary: 1.6 }; this.pieces = []; const G = new Map(), o = this.o = {};
    this.paths.forEach((p, i) => { for (let s = 20; s < p.t.L - 15; s += 60) { p.t.at(s, o); this.pieces.push({ i, s, x: o.x, z: o.z, w: (W8[p.cls] || .75) * (p.one ? .6 : 1) }); } for (let k = 0; k + 1 < p.t.p.length; k++) { const a = p.t.p[k], b = p.t.p[k + 1]; for (let x = Math.floor(Math.min(a[0], b[0]) / 100); x <= Math.floor(Math.max(a[0], b[0]) / 100); x++) for (let z = Math.floor(Math.min(a[1], b[1]) / 100); z <= Math.floor(Math.max(a[1], b[1]) / 100); z++) { const q = x * 4096 + z; (G.get(q) || G.set(q, []).get(q)).push([i, k]); } } });
    this.G = G; this.paths.forEach((p, i) => { p.i = i; const P = p.t.p, n = P.length, h = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]); p.ends = [[P[0], h(P[0], P[1])], [P[n - 1], h(P[n - 1], P[n - 2])]]; });
    const E = new Map(), cell = (x, z) => Math.floor(x / 20) * 65536 + Math.floor(z / 20); this.paths.forEach((p, i) => p.ends.forEach(([q, a], e) => { const k = cell(q[0], q[1]); (E.get(k) || E.set(k, []).get(k)).push([i, e, q, a]); })); this.E = E; this.cell = cell;
    // stop lines from the street layer, projected onto the paths they belong to
    for (const r of stops) { const x = r[1] / 10, z = r[2] / 10, dx = Math.cos(r[3]), dz = Math.sin(r[3]); for (const [i, k] of G.get(Math.floor(x / 100) * 4096 + Math.floor(z / 100)) || []) { const p = this.paths[i], a = p.t.p[k], b = p.t.p[k + 1], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1, u = ((x - a[0]) * ex + (z - a[1]) * ez) / L, off = Math.abs((x - a[0]) * -ez + (z - a[1]) * ex) / L, c = (ex * dx + ez * dz) / L; if (off < 4 && u >= 0 && u <= L && Math.abs(c) > .85) (c > 0 ? p.f : p.b).push([c > 0 ? p.t.d[k] + u : p.t.L - p.t.d[k] - u, Math.abs(dx) > Math.abs(dz)]); } }
    const Z = this.Z = new Map(); for (const r of stops) { const x = r[1] / 10, z = r[2] / 10, k = Math.floor(x / 40) * 65536 + Math.floor(z / 40); (Z.get(k) || Z.set(k, []).get(k)).push([x, z, Math.cos(r[3]), Math.sin(r[3])]); }
    for (const p of this.paths) { p.f.sort((a, b) => a[0] - b[0]); p.b.sort((a, b) => a[0] - b[0]); }
    this.lanes = new Map(); this.F = new THREE.Vector3(focus[0], 0, focus[1]); this.R = 5000; this.near = []; this.pool(this.F, this.R); this.rr = 0;
    const kinds = vehicleCounts(count), near = { 0: 150, 3: 90, 7: 24 }, pal = ['#e9eaea', '#f4f4f2', '#1f2124', '#8d9296', '#b9bec2', '#9b1c1f', '#23456f', '#d9d9d6', '#5b4a3c', '#e8e8e8', '#33413a', '#70757a'], tk = ['#1f7f5c', '#e9eaea', '#c0392b', '#2f6fa8', '#1f7f5c'], ek = ['#d8351f', '#f2f2f0', '#e98fa6', '#67b7c9', '#f0c93a'], jk = ['#d9a53a', '#b3221b', '#2f4f7d', '#e4e2dc', '#2b2e31', '#5f8f6a', '#e2701d'];
    let id = 0; this.all = []; this.sets = kinds.map(([k, n]) => {
      const m = new THREE.InstancedMesh(k === 1 ? bus() : k === 16 ? schoolbus() : k > 12 ? truck(k - 13) : k > 9 ? bus(k - 9) : k === 7 ? car(7) : k === 8 ? trike() : k === 9 ? car(9) : carGeo(k), facade, n), a = [], hi = near[k] && k !== 7 ? new THREE.InstancedMesh(car(k), facade, near[k]) : null, c = new THREE.Color(); m.frustumCulled = false; m.castShadow = true;
      for (let i = 0; i < n; i++) { const q = { k, id: id++, s: 0, v: 0, len: k === 12 ? 18.6 : k === 14 || k === 16 ? 10 : k > 12 ? 16.8 : k === 1 || k > 9 ? 12.4 : k === 2 ? 6.5 : k === 4 ? 2.4 : k === 7 || k === 8 ? 3.2 : 5.2, age: 9 }; a.push(q); this.all.push(q); this.place(q, null); const L = k > 12 && k < 16 ? ['#b8251c', '#1d4a94', '#e9e8e2', '#b8251c', '#2b7a55', '#d9a41c'] : k === 10 ? ['#1f86e0', '#2a55bd', '#7d1f22', '#1f86e0', '#2f9fc9'] : k === 4 ? jk : k === 7 ? ek : k === 8 ? tk : pal; c.set(k === 1 || k === 9 || k === 11 || k === 12 || k === 16 ? '#ffffff' : L[Math.floor(hash(i, 13 + k) * L.length)]); m.setColorAt(i, c); if (hi && i < hi.count) hi.setColorAt(i, c); q.col = c.clone(); }
      if (hi) { hi.frustumCulled = false; hi.castShadow = true; group.add(hi); }
      group.add(m); return { m, a, k, hi, pool:a };
    });
    const N = this.all.length * 4; this.lp = new Float32Array(N * 3); const lc = new Float32Array(N * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < N / 4; i++) for (const e of [0, 3]) { lc.set([.68, .65, .56], i * 12 + e); lc.set([.7, .063, .035], i * 12 + 6 + e); }      // a pair of head lamps, a pair of tail lamps
    g.setAttribute('position', new THREE.BufferAttribute(this.lp, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(lc, 3)); this.lights = new THREE.Points(g, glowPoints(4.3)); this.lights.frustumCulled = false; group.add(this.lights);
    { const v = [], c = [], f = [], A = 7, B = 6; for (let i = 0; i <= A; i++) for (let k = 0; k <= B; k++) { const u = i / A, t = k / B * 2 - 1, q = Math.min(1, u * 5) * (1 - u) ** 1.4 * (1 - t * t) ** 1.5 * .21; v.push(u * 15, 0, t * (1.2 + 2.1 * u)); c.push(q, q * .92, q * .76); if (i < A && k < B) { const a = i * (B + 1) + k; f.push(a, a + 1, a + B + 1, a + 1, a + B + 2, a + B + 1); } }      // the light of the head lamps on the road
      const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); e.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); e.setIndex(f); this.beam = new THREE.InstancedMesh(e, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, fog: false }), 260); this.beam.frustumCulled = false; this.beam.count = 0; group.add(this.beam); }
  }
  // Keep the first buses in service so that changing quality mid-ride
  // never detaches the rider. Inactive vehicles must also leave their lanes.
  setCount(count) {
    if (count === this.count) return;
    this.count = count;
    const sizes = new Map(vehicleCounts(count));
    this.all = [];
    for (const set of this.sets) {
      const n = sizes.get(set.k);
      for (let i=n; i<set.a.length; i++) {
        const c = set.a[i];
        if (c.lane) {
          const index = c.lane.indexOf(c);
          if (index >= 0) c.lane.splice(index,1);
        }
        c.lane = c.p = null;
        c.x = c.z = null;
      }
      const previous = set.a.length;
      set.a = set.pool.slice(0,n);
      set.m.count = n;
      for (let i=previous; i<n; i++) this.place(set.a[i],null);
      this.all.push(...set.a);
    }
    this.rr = 0;
    this.lights.geometry.setDrawRange(0, this.all.length*4);
  }
  pool(F, R) { this.F.copy(F); this.R = R; this.near.length = 0; this.cum = []; let T = 0; const s2 = R * R * .3; for (const p of this.pieces) { const d2 = (p.x - F.x) ** 2 + (p.z - F.z) ** 2; if (d2 > R * R) continue; this.near.push(p); this.cum.push(T += p.w * Math.exp(-d2 / s2)); } this.sum = T; }
  place(c, cam) {                // put a car on a street near the viewer, clear of others and never right in front of the camera
    if (!this.near.length) return false; for (let n = 0; n < 5; n++) {
      const u = Math.random() * this.sum; let lo = 0, hi = this.cum.length - 1; while (lo < hi) { const q = (lo + hi) >> 1; this.cum[q] < u ? lo = q + 1 : hi = q; } const g = this.near[lo], p = this.paths[g.i]; if (cam && Math.hypot(g.x - cam.x, g.z - cam.z, cam.y) < (this.fresh > 0 ? 26 : 190)) continue; if ((c.k === 4 || c.k === 7 || c.k === 8 || c.k === 1 || c.k > 9 && c.k < 13 || c.k === 16) && p.cls === 'motorway') continue; if (c.k > 12 && c.k < 16 && p.cls !== 'motorway' && !(Math.hypot(g.x + 700, g.z) > 6500 && (p.cls === 'trunk' || p.cls === 'primary'))) continue;      // lorries stay out of the centre
      const nl = Math.max(1, Math.floor((p.w - 1.2) / 3.5 / (p.one ? 1 : 2))), rev = !p.one && Math.random() < .5, ln = c.k === 4 || c.k === 8 ? 9 : c.k > 12 ? Math.max(0, nl - 1 - (nl > 2 && Math.random() < .4 ? 1 : 0)) : c.k === 1 || c.k > 9 ? nl - 1 : Math.floor(Math.random() * nl), lw = (p.w - 1.2) / (p.one ? nl : nl * 2), off = c.k === 4 ? p.w / 2 - .75 : c.k === 8 ? p.w / 2 - 1.1 : p.one ? -(p.w - 1.2) / 2 + (ln + .5) * lw : (ln + .5) * lw, s = Math.min(p.t.L - 1, (rev ? p.t.L - g.s : g.s) + Math.random() * 60), key = g.i * 32 + ln * 2 + (rev ? 1 : 0), A = this.lanes.get(key) || this.lanes.set(key, []).get(key);
      if (A.some(q => Math.abs(q.s - s) < (q.len + c.len) / 2 + 5)) continue; if (c.lane) c.lane.splice(c.lane.indexOf(c), 1); c.lane = A; A.push(c); Object.assign(c, { p, s, rev, off, st: rev ? p.b : p.f, v0: (c.k === 4 || c.k === 8 ? 5.5 : { motorway: 27, trunk: 17, primary: 14 }[p.cls] || 11) * (.82 + .36 * Math.random()) * (c.k === 1 || c.k === 2 || c.k > 12 ? .85 : 1), age: cam ? 0 : 9, a: undefined, h: 0, nx: undefined, cut: 0 }); c.v = c.v0; return true;
    } return false;
  }
  // is a point on (or within m metres of) a carriageway running the same way as (dx, dz)?
  along(x, z, dx, dz, m, not) { for (const [i, k] of this.G.get(Math.floor(x / 100) * 4096 + Math.floor(z / 100)) || []) { const p = this.paths[i]; if (p === not) continue; const a = p.t.p[k], b = p.t.p[k + 1], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1; if (Math.abs(ex * dx + ez * dz) / L < .9) continue; const u = ((x - a[0]) * ex + (z - a[1]) * ez) / L; if (u > -2 && u < L + 2 && Math.abs((x - a[0]) * -ez + (z - a[1]) * ex) / L < p.w / 2 + m) return true; } return false; }
  // in a carriageway; and there away from the zebra crossings, which lie just beyond the stop lines
  road(x, z) { for (const [i, k] of this.G.get(Math.floor(x / 100) * 4096 + Math.floor(z / 100)) || []) { const p = this.paths[i], a = p.t.p[k], b = p.t.p[k + 1], ex = b[0] - a[0], ez = b[1] - a[1], L = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / L)), m = p.w / 2 - .3; if (((a[2] || 0) < 1) && (x - a[0] - ex * u) ** 2 + (z - a[1] - ez * u) ** 2 < m * m) return true; } return false; }
  jay(x, z) { if (!this.road(x, z)) return false; const X = Math.floor(x / 40), Y = Math.floor(z / 40); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of this.Z.get((X + i) * 65536 + Y + j) || []) { const f = (x - q[0]) * q[2] + (z - q[1]) * q[3], g = Math.abs((x - q[0]) * q[3] - (z - q[1]) * q[2]); if (f > 0 && f < 7 && g < 24) return false; } return true; }
  // where a car can go on when its street ends: streets that start there, or the one it runs into; [path, against its direction, metres along, turn: 0 on, 1 right, -1 left]
  next(p, rev) {
    const key = rev ? 'nb' : 'nf'; if (p[key]) return p[key]; const [q, a] = p.ends[rev ? 0 : 1], out = a + Math.PI, on = [], tr = [], y = q[2] || 0, turn = b => { const c = Math.cos(b - out); return c > .8 ? 0 : c < -.55 ? null : Math.sin(b - out) > 0 ? 1 : -1; };
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [k, e, w, b] of this.E.get(this.cell(q[0] + i * 20, q[1] + j * 20)) || []) { const n = this.paths[k], t = turn(b); if (n === p || n.one && e || t === null || Math.hypot(w[0] - q[0], w[1] - q[1]) > 14 || Math.abs((w[2] || 0) - y) > 1) continue; (t ? tr : on).push([n, !!e, 0, t]); }
    if (!on.length) for (const [k, g] of this.G.get(Math.floor(q[0] / 100) * 4096 + Math.floor(q[1] / 100)) || []) { const n = this.paths[k]; if (n === p) continue; const A = n.t.p[g], B = n.t.p[g + 1], ex = B[0] - A[0], ez = B[1] - A[1], L = Math.hypot(ex, ez) || 1, u = ((q[0] - A[0]) * ex + (q[1] - A[1]) * ez) / L; if (u < 0 || u > L || Math.abs((q[0] - A[0]) * -ez + (q[1] - A[1]) * ex) / L > n.w / 2 + 4 || Math.abs((A[2] || 0) - y) > 1) continue;
      const d = n.t.d[g] + u, h = Math.atan2(ez, ex); for (const r of n.one ? [false] : [false, true]) { const t = turn(r ? h + Math.PI : h), at = r ? n.t.L - d : d; if (t !== null && n.t.L - at > 25) tr.push([n, r, at, t]); } }
    return p[key] = (on.length ? on : tr).filter(o => p.cls === 'motorway' || o[0].cls !== 'motorway');
  }
  plan(c) { const O = this.next(c.p, c.rev).filter(o => c.k < 13 || c.k > 15 || /motorway|trunk|primary/.test(o[0].cls)); if (!O.length) { c.nx = null; c.cut = 0; return; }       // chosen on the way to the end of the street, with the lane and the point where the turn begins
    const [p, rev, at, turn] = c.nx = O[Math.floor(Math.random() * O.length)], w = p.w - 1.2, nl = Math.max(1, Math.floor(w / 3.5 / (p.one ? 1 : 2))), lw = w / (p.one ? nl : nl * 2), b = p.one ? -w / 2 : 0; let ln = 9, off = c.k === 4 ? p.w / 2 - .75 : p.w / 2 - 1.1;
    if (c.k !== 4 && c.k !== 8) { ln = turn > 0 ? nl - 1 : 0; if (!turn) { let m = 1e9; for (let i = 0; i < nl; i++) { const d = Math.abs(b + (i + .5) * lw - c.off); if (d < m) { m = d; ln = i; } } } off = b + (ln + .5) * lw; }
    c.to = [p.i * 32 + ln * 2 + (rev ? 1 : 0), off, Math.max(0, at + turn * c.off + (turn ? 5 : 0))]; c.cut = turn ? Math.max(0, turn * off + 5) : 0;
  }
  hop(c) {                       // take the car over to the next street; false when there is no room
    const [p, rev] = c.nx, [key, off, at] = c.to, A = this.lanes.get(key) || this.lanes.set(key, []).get(key), s = at + Math.max(0, c.s - c.p.t.L + c.cut); if (A.some(q => Math.abs(q.s - s) < (q.len + c.len) / 2 + 1)) return false;
    c.lane = A; A.push(c); c.h = c.a === undefined ? 0 : 1; c.hx = c.x; c.hz = c.z; c.ha = c.a; Object.assign(c, { p, s, rev, off, st: rev ? p.b : p.f, nx: undefined, cut: 0 }); return true;
  }
  board(p, c) { if (c.lane) c.lane.splice(c.lane.indexOf(c), 1); const nl = Math.max(1, Math.floor((p.w - 1.2) / 3.5 / (p.one ? 1 : 2))), lw = (p.w - 1.2) / (p.one ? nl : nl * 2), k = this.paths.indexOf(p) * 32 + (nl - 1) * 2, A = this.lanes.get(k) || this.lanes.set(k, []).get(k); for (const q of A) if (q.s < 60) q.s += 60; c.lane = A; A.push(c); Object.assign(c, { p, s: 24, rev: false, off: p.one ? -(p.w - 1.2) / 2 + (nl - .5) * lw : (nl - .5) * lw, st: p.f, v0: 12.5, v: 6, age: 9, x: null, a: undefined, h: 0, nx: undefined, cut: 0 }); }
  update(dt, cam, night, on, focus, time) {
    for (const s of this.sets) { s.m.visible = on; if (s.hi) s.hi.visible = on; } this.lights.visible = on && night > .05; this.lights.material.opacity = night; this.beam.visible = on && night > .05; this.beam.material.opacity = night * Math.min(1, Math.max(.35, 1 - (cam.y - 6) / 45));      // seen from above the beams of a queue would add up to bright stripes
    let nb = 0; if (!on) return; const o = this.o, R = Math.min(6000, Math.max(1700, cam.y * 5));
    if (focus) { const f = this.pf ||= focus.clone(); this.fresh = Math.hypot(focus.x - f.x, focus.z - f.z) > Math.max(12, 260 * dt) ? 1.2 : Math.max(0, (this.fresh || 0) - dt); f.copy(focus); }      // after a jump the streets round the viewer fill at once
    if (focus && (Math.hypot(focus.x - this.F.x, focus.z - this.F.z) > R * .16 || R > this.R * 1.35 || R < this.R * .6)) this.pool(focus, R);
    for (let n = 0; n < 90; n++) { const c = this.all[this.rr = (this.rr + 1) % this.all.length]; if (!c.p || c.x != null && Math.hypot(c.x - this.F.x, c.z - this.F.z) > this.R * 1.12) this.place(c, cam); }
    const ph = time / 44 - Math.floor(time / 44), red = [!(ph < .46), !(ph > .5 && ph < .96)];         // [east-west, north-south], as the lamps in facade.js
    for (const A of this.lanes.values()) { for (let i = 1; i < A.length; i++) { const c = A[i]; let j = i - 1; while (j >= 0 && A[j].s < c.s) { A[j + 1] = A[j]; j--; } A[j + 1] = c; }     // leaders first
      for (let i = 0; i < A.length; i++) { const c = A[i]; let gap = i ? A[i - 1].s - c.s - (A[i - 1].len + c.len) / 2 - 1.6 : 1e3; for (const q of c.st) { const d = q[0] - c.s - c.len / 2; if (d > 55) break; if (d > -.6 && red[q[1] ? 0 : 1] && d > c.v * c.v / 14 - 1) { gap = Math.min(gap, Math.max(0, d - .8)); break; } } const left = c.p.t.L - c.s; if (left < 70 && c.nx === undefined) this.plan(c); const vs = Math.min(Math.sqrt(6 * Math.max(0, gap)), left < 70 && c.nx && c.nx[3] ? Math.sqrt(34 + 5 * Math.max(0, left - c.cut)) : 99); c.v = Math.max(0, Math.min(c.v + 2.4 * dt, c.v0, vs)); c.s += c.v * dt; c.age += dt; }
      while (A.length && A[0].s >= A[0].p.t.L - (A[0].cut || 0)) { const c = A.shift(), L = c.p.t.L; if (c.nx === undefined) this.plan(c); if (c.nx && c.s < L - c.cut) { A.unshift(c); break; }
        if (c.nx && (c.x == null || Math.hypot(c.x - cam.x, c.z - cam.z) < 900)) { if (this.hop(c)) continue; if ((c.wait = (c.wait || 0) + dt) < 5) { c.s = L - c.cut; c.v = 0; A.unshift(c); break; } }      // waits for a gap
        c.wait = 0; c.lane = null; c.h = 0; if (!c.ride && this.place(c, cam)) continue; c.lane = A; c.s = 0; c.nx = undefined; c.cut = 0; c.a = undefined; c.age = 0; A.push(c); } }
    let j = 0; const p = this.lp;
    for (const { m, a, k, hi } of this.sets) { let nh = 0;
      for (let i = 0; i < a.length; i++) {
        const c = a[i]; if (!c.p) { M.makeScale(0, 0, 0); m.setMatrixAt(i, M); for (let q = 0; q < 12; q++) p[j++] = -9e4; continue; } const L = c.p.t.L; c.p.t.at(c.rev ? L - c.s : c.s, o); const d = c.rev ? -1 : 1, dx = o.dx * d, dz = o.dz * d, x = o.x - dz * c.off, z = o.z + dx * c.off, y = o.y + (o.y > 0 ? .06 : 0); c.x = x; c.z = z;
        let ang = Math.atan2(-dz, dx), X = x, Z = z; if (c.h > 0) { c.h = Math.max(0, c.h - dt * 1.1); const f = c.h * c.h * (3 - 2 * c.h), t = Math.atan2(Math.sin(c.ha - ang), Math.cos(c.ha - ang)); c.hx += Math.cos(c.ha) * c.v * dt; c.hz -= Math.sin(c.ha) * c.v * dt; X += (c.hx - x) * f; Z += (c.hz - z) * f; ang += t * f; } c.x = X; c.z = Z; c.a = ang;
        const go = c.nx === null, sc = Math.min(go && L - c.s < 2.5 ? Math.max(.01, (L - c.s) / 2.5) : 1, Math.min(1, c.age * 2.5 + .01)); E.set(0, ang, Math.atan(o.dy * d)); Q.setFromEuler(E); P.set(X, y, Z); ONE.setScalar(sc); M.compose(P, Q, ONE); if (hi && nh < hi.instanceMatrix.count && (X - cam.x) ** 2 + (Z - cam.z) ** 2 + (y - cam.y) ** 2 < 26000) { if (night > .05 && nb < 260 && sc > .9 && k !== 4) { P.set(X + Math.cos(ang) * 2.5, y + .05, Z - Math.sin(ang) * 2.5); this.beam.setMatrixAt(nb++, BM.compose(P, Q, ONE)); } hi.setMatrixAt(nh, M); hi.setColorAt(nh++, c.col); M.makeScale(0, 0, 0); } m.setMatrixAt(i, M);
        const h = k === 12 ? 8.9 : k === 14 || k === 16 ? 4.9 : k > 12 ? 8.3 : k === 1 || k > 9 ? 5.9 : k === 2 ? 2.9 : k === 4 ? .7 : k === 7 || k === 8 ? 1.4 : 2.35; const cx = Math.cos(ang), cz = -Math.sin(ang), b = k === 4 ? 0 : k === 7 || k === 8 ? .45 : k === 1 || k > 9 ? .98 : k === 2 ? .85 : .66; for (const [f, t] of [[h, b], [h, -b], [-h, b], [-h, -b]]) { p[j++] = X + cx * f - cz * t; p[j++] = y + .72; p[j++] = Z + cz * f + cx * t; }
      } m.instanceMatrix.needsUpdate = true; if (hi) { hi.count = nh; hi.instanceMatrix.needsUpdate = hi.instanceColor.needsUpdate = true; }
    } ONE.setScalar(1); this.beam.count = nb; if (nb) this.beam.instanceMatrix.needsUpdate = true; if (night > .05) this.lights.geometry.attributes.position.needsUpdate = true;
  }
}

// rows of cars in yards and forecourts (tools/build_parking.py): first car, direction, number of places, how full in percent; the sixth value marks a row along the kerb
export const parkedRows = rows => { const o = []; for (const [x, z, a, n, f, along] of rows || []) { const t = a / 1000, c = Math.cos(t), s = Math.sin(t), p = along ? 59 : 26.5; for (let i = 0; i < n; i++) if (hash(x + i * 17, z - i * 5) * 100 < f) o.push(['pcar', x + c * p * i, z + s * p * i, t + (along ? 0 : Math.PI * (hash(z + i, x) < .72 ? .5 : 1.5)), along]); } return o; };
// parked cars: one simple shape per tile; round the camera the four real models take over
const CS = 300, PAL = ['#e9eaea', '#f4f4f2', '#ecedec', '#e4e5e3', '#f1f1ee', '#e9eaea', '#1f2124', '#17191b', '#2a2d31', '#1f2124', '#8d9296', '#6d7276', '#b9bec2', '#a7acb0', '#d9d9d6', '#7e1a1d', '#23456f', '#5b4a3c'], EV = ['#d8351f', '#f2f2f0', '#e98fa6', '#67b7c9', '#f0c93a'];
export function parked(group, net, facade) {
  const R = net.filter(r => r[0] === 'car' || r[0] === 'pcar'), T = new Map(), lo = carGeo(5), far = carGeo(6), out = [], c = new THREE.Color();
  for (const r of R) { const k = Math.floor(r[1] / CS / 10) + ',' + Math.floor(r[2] / CS / 10); (T.get(k) || T.set(k, []).get(k)).push(r); }
  for (const [k, l] of T) {
    const [a, b] = k.split(',').map(Number), m = new THREE.InstancedMesh(lo, facade, l.length), kind = new Uint8Array(l.length); m.userData = { lo, far, kind, cx: (a + .5) * CS, cz: (b + .5) * CS };
    l.forEach((r, i) => { const h = hash(r[1] + 3, r[2] - 7), t = kind[i] = h < .53 ? 0 : h < .9 ? 1 : h < (r[4] ? .945 : .98) ? 2 : r[4] ? 3 : 0, p = t === 2 ? EV : t === 3 ? ['#1f7f5c', '#1f7f5c', '#2f6fa8', '#c0392b'] : PAL;
      E.set(0, (r[0] === 'pcar' ? -r[3] : (r[3] ? 1 : -1) * Math.PI / 2) + (hash(i, 4) - .5) * .06, 0); Q.setFromEuler(E); P.set(r[1] / 10 + (hash(i, 2) - .5) * .2, r[5] || 0, r[2] / 10 + (hash(i, 3) - .5) * (r[4] ? .2 : .5)); m.setMatrixAt(i, M.compose(P, Q, ONE)); m.setColorAt(i, c.set(p[Math.floor(hash(r[1], r[2]) * p.length)])); });
    m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; group.add(m); out.push(m);
  }
  const mk = (g, n) => { const m = new THREE.InstancedMesh(g, facade, n); m.setColorAt(0, c); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; group.add(m); return m; };
  out.near = { hi: [mk(car(0), 300), mk(car(3), 220), mk(car(7), 50), mk(trike(), 50)], lo: mk(lo, 5000), x: 1e9, z: 0, R: 0 }; return out;
}
export function parkedNear(tiles, cam, on, R) {
  const N = tiles.near, r = on && cam.y < R ? R : 0; if (r === N.R && (!r || Math.hypot(cam.x - N.x, cam.z - N.z) < 6)) return; N.x = cam.x; N.z = cam.z; N.R = r; const all = [...N.hi, N.lo], c = new THREE.Color(), k = [0, 0, 0, 0]; let nl = 0;
  for (const t of tiles) {
    const u = t.userData, near = r > 0 && Math.hypot(u.cx - cam.x, u.cz - cam.z) < CS * .71 + r; if (!near) { if (u.near) { u.near = false; t.visible = on; } continue; } u.near = true; t.visible = false; const a = t.instanceMatrix.array;
    for (let i = 0; i < t.count; i++) { t.getMatrixAt(i, M); t.getColorAt(i, c); const q = u.kind[i], h = N.hi[q]; if (Math.hypot(a[i * 16 + 12] - cam.x, a[i * 16 + 14] - cam.z) < r && k[q] < h.instanceMatrix.count) { h.setMatrixAt(k[q], M); h.setColorAt(k[q]++, c); } else if (nl < N.lo.instanceMatrix.count) { N.lo.setMatrixAt(nl, M); N.lo.setColorAt(nl++, c); } }
  }
  N.hi.forEach((m, i) => { m.count = k[i]; }); N.lo.count = nl; for (const m of all) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
}

// globe lamps on squares and lanes; returns [x, z, angle] for the light pools
export function squareLamps(group, sites, facade, blocked) {
  const L = []; for (const [x, z, w, d] of sites) { const nx = Math.max(1, Math.round(w / 15)), nz = Math.max(1, Math.round(d / 15)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const X = x - w + 2 * w * i / nx, Z = z - d + 2 * d * j / nz; if (!blocked(X, Z)) L.push([X, Z, 0]); } }
  const m = new Mesher(300), p = lin('#3c4346'); m.tube([0, 0, 0], [0, 3.9, 0], .07, p, S.paint, 5, .05); m.ball(0, 4.15, 0, .26, lin('#fff0cf'), S.glow, 8, 6); m.cyl(0, 0, 0, .16, .1, .5, 6, S.paint, p); const o = new THREE.InstancedMesh(m.geometry(), facade, L.length); L.forEach(([x, z], i) => o.setMatrixAt(i, M.makeTranslation(x, 0, z))); o.frustumCulled = false; o.castShadow = true; group.add(o); return L.map(([x, z]) => [x - 3, z, 0]);
}

// ---------------------------------------------------------------- people
// colour marks: white takes the coat colour, pure green the trousers, pure blue the hair, blue 254 long hair, red 254 a bag
function personGeo() {              // limbs carry their swing in aH: +1 / -1 legs, +2 / -2 arms
  const m = new Mesher(1200), W = [255, 255, 255], sk = lin('#d3a686'), tr = [0, 255, 0], hr = [0, 0, 255], hl = [0, 0, 254], bg = [254, 0, 0], sh = lin('#2e2a29'), so = lin('#d9d7d2'), mark = (v, f) => { const a = m.n; f(); for (let i = a; i < m.n; i++) m.h[i] = v; };
  for (const e of [-1, 1]) {
    mark(e * 101, () => { m.tube([0, .90, e * .085], [.012, .50, e * .088], .088, tr, S.matte, 7, .062); m.tube([.012, .50, e * .088], [-.005, .09, e * .09], .062, tr, S.matte, 7, .048); m.ball(.05, .055, e * .09, .062, sh, S.matte, 7, 4, .8); m.box(.045, 0, e * .09, .25, .035, .092, 0, S.matte, so); m.ball(.12, .045, e * .09, .05, sh, S.matte, 6, 4, .7); });
    mark(-e * 102, () => { m.tube([-.01, 1.375, e * .185], [-.02, 1.12, e * .215], .056, W, S.matte, 6, .045); m.tube([-.02, 1.12, e * .215], [.05, .89, e * .215], .045, W, S.matte, 6, .034); m.ball(.065, .85, e * .213, .038, sk, S.matte, 6, 4, 1.2); }); }
  m.lathe(0, 0, [[.150, .82, S.matte, W], [.158, .92, S.matte, W], [.140, 1.08, S.matte, W], [.168, 1.27, S.matte, W], [.176, 1.36, S.matte, W], [.120, 1.42, S.matte, W], [.056, 1.455, S.matte, W], [.054, 1.47, S.matte, W]], 12, .5, .68, 1.12);
  m.tube([0, 1.43, 0], [.012, 1.54, 0], .048, sk, S.matte, 7); m.ball(.018, 1.615, 0, .094, sk, S.matte, 10, 8, 1.24); m.ball(-.012, 1.65, 0, .104, hr, S.matte, 10, 7, 1.06); m.ball(-.045, 1.53, 0, .085, hl, S.matte, 8, 6, 1.7); m.box(-.17, 1.0, 0, .13, .36, .26, 0, S.matte, bg); return m.geometry();
}
export function gaitMaterial(facade) {
  const m = facade.clone(); m.onBeforeCompile = s => { facade.onBeforeCompile(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#define GAIT\n#include <common>\nattribute float aG;').replace('#include <color_vertex>', `#include <color_vertex>
    #ifdef USE_INSTANCING_COLOR
    { vec3 k=color.rgb; float q=fract(instanceMatrix[3].w*0.+instanceColor.x*37.7+instanceColor.z*91.3+aG*13.1), r=fract(q*17.3); vColor.rgb=k;
      if(k.g>.99&&k.r>.99) vColor.rgb=instanceColor; else if(k.g>.99) vColor.rgb=q<.34?vec3(.018,.02,.026):q<.6?vec3(.035,.055,.10):q<.74?vec3(.10,.098,.095):q<.86?vec3(.24,.19,.13):vec3(.012); else if(k.b>.99&&k.g<.01) vColor.rgb=r<.72?vec3(.012,.010,.009):r<.9?vec3(.05,.03,.02):vec3(.30,.29,.28); else if(k.r>.99&&k.g<.01) vColor.rgb=r<.5?vec3(.03,.035,.05):vec3(.22,.05,.04); }
    #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING_COLOR
    { vec3 k=color.rgb; float r=fract(fract(instanceColor.x*37.7+instanceColor.z*91.3+aG*13.1)*29.1); if(k.b>.99&&k.b<.9985&&k.g<.01&&r<.55) transformed=vec3(0.,1.6,0.); if(k.r>.99&&k.r<.9985&&k.g<.01&&r>.3) transformed=vec3(0.,1.2,0.); }
    #endif
    { float k=abs(aH); if(k>100.){ float leg=step(k,101.5), top=mix(1.37,.90,leg); vec3 ip=instanceMatrix[3].xyz; float an=sin((ip.x*instanceMatrix[0].x+ip.z*instanceMatrix[0].z)*4.6+aG*9.)*sign(aH)*.40*step(.01,aG)*mix(.75,1.,leg); float y=transformed.y-top, c=cos(an), q=sin(an); transformed.x+=y*-q; transformed.y=top+y*c; } }`); s.fragmentShader = s.fragmentShader.replace('totalEmissiveRadiance+=gEm;', 'totalEmissiveRadiance+=gEm+diffuseColor.rgb*vec3(1.,.74,.48)*uNight*.17*(1.-uLate*.35);'); };
  m.customProgramCacheKey = () => 'gait'; return m;
}
const SHIRT = ['#23262c', '#e9e7e1', '#2b3a55', '#3b3f45', '#8f9296', '#1c1e22', '#5f6a4c', '#c9bda6', '#7a2b2b', '#b98c96', '#8fa6b8', '#5a4032', '#d8d5cd', '#30343b', '#a8823a', '#47605f'];
function crowd(group, mat, n) { const g = personGeo(), aG = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('aG', aG); const m = new THREE.InstancedMesh(g, mat, n), c = new THREE.Color(); m.frustumCulled = false; m.castShadow = true; for (let i = 0; i < n; i++) m.setColorAt(i, c.set(SHIRT[Math.floor(hash(i, 9) * SHIRT.length)])); group.add(m); return { m, aG }; }

// strollers on squares and lanes: sites = [x, z, half-width, half-depth, count]
export class People {
  constructor(group, sites, mat, shut = () => false) {
    const n = sites.reduce((s, a) => s + a[4], 0), { m, aG } = crowd(group, mat, n); this.m = m; this.a = []; let i = 0;
    for (const [x, z, w, d, k, y = 0] of sites) for (let j = 0; j < k; j++) { const a = hash(i, 1) * 6.2832, L = y ? 5 + hash(i, 2) * 9 : 6 + hash(i, 2) * 26, still = hash(i, 6) < .34; let X = x, Z = z, len = still ? 0 : L; for (let q = 0; q < 12; q++) { X = x + (hash(i, 3 + q * 11) * 2 - 1) * w; Z = z + (hash(i, 4 + q * 11) * 2 - 1) * d; if (y ? Math.hypot(X - x, Z - z) > 6 : !shut(X, Z)) break; } if (len) { const cx = Math.cos(a), cz = Math.sin(a), bad = [-.5, -.25, .25, .5].some(u => y ? Math.hypot(X + cx * len * u - x, Z + cz * len * u - z) < 6 : shut(X + cx * len * u, Z + cz * len * u)); if (bad) len = 0; } this.a.push({ x: X, y, z: Z, a, L: len, v: .9 + hash(i, 5) * .6, p: hash(i, 7) * 100, s: .92 + .16 * hash(i, 8) }); aG.array[i] = len ? .1 + hash(i, 12) : 0; i++; }
    this.t = 0; this.aG = aG; this.g0 = aG.array.slice(); this.c0 = m.instanceColor.array.slice(); this.id = new Int32Array(n).fill(-1);
  }
  update(dt, cam, on) {
    this.m.visible = on && cam.y < 700; if (!this.m.visible) return; this.t += dt; const t = this.t;
    let k = 0, fresh = false; const R2 = 620 * 620, col = this.m.instanceColor;       // only people near the camera are sent to the graphics card
    this.a.forEach((p, i) => { if ((p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 > R2) return; let u = 0, d = 1; if (p.L) { const q = (t * p.v + p.p) % (2 * p.L); d = q < p.L ? 1 : -1; u = (d > 0 ? q : 2 * p.L - q) - p.L / 2; } const c = Math.cos(p.a), s = Math.sin(p.a); E.set(0, -p.a + (d < 0 ? Math.PI : 0), 0); Q.setFromEuler(E); P.set(p.x + c * u, p.y + (p.L ? .02 * Math.abs(Math.sin(t * 7 * p.v + p.p)) : 0), p.z + s * u); ONE.setScalar(p.s); this.m.setMatrixAt(k, M.compose(P, Q, ONE)); if (this.id[k] !== i) { this.id[k] = i; this.aG.array[k] = this.g0[i]; for (let j = 0; j < 3; j++) col.array[k * 3 + j] = this.c0[i * 3 + j]; fresh = true; } k++; }); ONE.setScalar(1); this.m.count = k; this.m.instanceMatrix.needsUpdate = true; if (fresh) this.aG.needsUpdate = col.needsUpdate = true;
  }
}
// people on the pavements of whichever streets the viewer is near
export class Walkers {
  constructor(group, traffic, mat, n, shut) { this.t = traffic; const c = crowd(group, mat, n); this.m = c.m; this.shut = shut; this.a = []; for (let i = 0; i < n; i++) { this.a.push({ off: 0, s: 0, v: 1 + .55 * hash(i, 5), d: hash(i, 2) < .5 ? 1 : -1, k: .92 + .16 * hash(i, 8), x: null }); c.aG.array[i] = .1 + hash(i, 12); } this.i = 0; this.list = []; this.at = 0; this.o = {}; }
  setCount(n) {
    this.pool ??= this.a;
    this.a = this.pool.slice(0, n);
    this.m.count = n;
    this.i = 0;
    this.at = 0;
  }
  place(p) { const g = this.list[Math.floor(Math.random() * this.list.length)], q = this.t.paths[g.i], sw = { primary: 5, secondary: 4.5, trunk: 4 }[q.cls] || 3.5; if (q.cls === 'motorway' || q.nw) return; const side = q.one || Math.random() < .5 ? 1 : -1; p.p = q; p.s = Math.min(q.t.L - 1, g.s + Math.random() * 60); p.off = side * (q.w / 2 + sw * (.62 + .3 * Math.random())); const e = r => { const n = this.t.next(q, r)[0]; return n && n[3] ? n[0].w / 2 + 3 : 0; }; p.lo = Math.max(e(true), p.s - 90); p.hi = Math.max(p.lo + 1, Math.min(q.t.L - e(false), p.s + 90)); p.s = Math.max(p.lo, Math.min(p.hi, p.s)); }
  lane(q, x, z, o, off) { const e = Math.sign(off), nx = -o.dz * e, nz = o.dx * e; return this.t.along(x, z, o.dx, o.dz, .4) || this.t.along(x + nx * 5, z + nz * 5, o.dx, o.dz, 1.5, q) || this.t.along(x + nx * 10, z + nz * 10, o.dx, o.dz, 1.5, q); }
  update(dt, cam, on, range) {
    this.m.visible = on && range > 0 && cam.y < 260; if (!this.m.visible) return; if ((this.at -= dt) < 0) { this.at = .7; this.list = this.t.pieces.filter(g => Math.hypot(g.x - cam.x, g.z - cam.z) < range && this.t.paths[g.i].cls !== 'motorway'); }
    if (this.list.length) for (let n = 0; n < 30; n++) { const p = this.a[this.i = (this.i + 1) % this.a.length]; if (!p.p || Math.hypot(p.x - cam.x, p.z - cam.z) > range * 1.25) this.place(p); }
    const o = this.o; this.a.forEach((p, i) => { if (!p.p) { M.makeScale(0, 0, 0); this.m.setMatrixAt(i, M); return; } p.s += p.v * p.d * dt; if (p.s > p.hi || p.s < p.lo) { p.d = -p.d; p.s = Math.max(p.lo, Math.min(p.hi, p.s)); } p.p.t.at(p.s, o); const x = o.x - o.dz * p.off, z = o.z + o.dx * p.off; const m = Math.floor(p.s * .8); if (p.m !== m || p.q !== p.p) p.m = m, p.q = p.p, p.hid = o.y > .5 || this.shut(x, z) || this.lane(p.p, x, z, o, p.off) || this.t.jay(x, z); p.x = x; p.z = z; E.set(0, Math.atan2(-o.dz * p.d, o.dx * p.d), 0); Q.setFromEuler(E); P.set(x, 0, z); ONE.setScalar(p.hid ? .001 : p.k); this.m.setMatrixAt(i, M.compose(P, Q, ONE)); }); ONE.setScalar(1); this.m.instanceMatrix.needsUpdate = true;
  }
}

export function glowPoints(size) {
  const m = new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize=clamp(gl_PointSize,1.6,44.);\n#include <logdepthbuf_vertex>'); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float r=length(gl_PointCoord-.5)*2.; diffuseColor.a*=pow(max(0.,1.-r),2.2); }'); };
  m.customProgramCacheKey = () => 'glow'; return m;
}

export class Trains {
  constructor(group, net, facade) {
    this.list = []; const R = net.filter(r => r[0] === 'railpath').map(r => { const p = []; for (let i = 2; i + 1 < r.length; i += 2) p.push([r[i] / 10, r[i + 1] / 10, .35]); return { hs: /客专/.test(r[1]), t: new Track(p) }; }).filter(r => r.t.L > 3000);
    const mk = (hs, head) => { const m = new Mesher(500), w = lin(hs ? '#eef0f1' : '#2f5d43'), g = lin('#151b22'), b = lin(hs ? '#1f5fa8' : '#d9b430'), L = 24.6; m.box(0, .5, 0, L, 1.5, 3.2, 0, S.paint, w); m.box(0, 2, 0, L, .95, 3.18, 0, S.gloss, g, { seed: .1 }); m.box(0, 2.95, 0, L, .85, 3, 0, S.paint, w); m.box(0, 1.55, 0, L + .02, .18, 3.24, 0, S.paint, b); if (head && hs) m.grid(8, 6, (u, v) => { const a = u * Math.PI, t = v; return [L / 2 + t * 6.5, .5 + Math.sin(a) * 3.3 * (1 - t * t * .72), Math.cos(a) * 1.6 * (1 - t * t * .55)]; }, w, S.paint); return m.geometry(); };
    R.forEach((r, i) => { for (let j = 0; j < (r.t.L > 9000 ? 2 : 1); j++) { const n = r.hs ? 8 : 14, cars = []; for (let k = 0; k < n; k++) { const o = new THREE.Mesh(mk(r.hs, k === 0 || k === n - 1), facade); o.castShadow = true; group.add(o); cars.push(o); } this.list.push({ t: r.t, s: r.t.L * (.25 + .5 * j) , v: r.hs ? 44 : 22, cars, dir: i % 2 ? 1 : -1 }); } });
    this.o = {};
  }
  update(dt) { for (const T of this.list) { T.s = (T.s + T.v * dt) % (T.t.L + 500); T.cars.forEach((c, k) => { let s = T.s - k * 25.2; const n = T.cars.length; if (s < 0 || s > T.t.L) { c.visible = false; return; } c.visible = true; const o = T.t.at(T.dir > 0 ? s : T.t.L - s, this.o); c.position.set(o.x, o.y, o.z); c.rotation.y = Math.atan2(-o.dz * T.dir, o.dx * T.dir) + (k === n - 1 ? Math.PI : 0); }); } }
}

// ---------------------------------------------------------------- kites
const COL = { r: '#d62a22', y: '#f3bd1d', g: '#1f8f58', b: '#1d63b8', w: '#f6f0df', k: '#1a1613', p: '#d9508c', o: '#ee7a1c', c: '#27a5b8' };
function kiteMat(o = {}) { return new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .75, emissive: '#ffffff', emissiveIntensity: 0, ...o }); }
class Sheet {                    // flat painted shapes with outline order preserved
  constructor() { this.p = []; this.c = []; this.i = []; }
  poly(pts, col, z = 0) { const c = new THREE.Color(COL[col] || col), b = this.p.length / 3, V = pts.map(p => new THREE.Vector2(p[0], p[1])); for (const p of pts) { this.p.push(p[0], p[1], (p[2] || 0) + z); this.c.push(c.r, c.g, c.b); } for (const f of THREE.ShapeUtils.triangulateShape(V, [])) this.i.push(b + f[0], b + f[1], b + f[2]); return this; }
  disc(x, y, r, col, z = 0, n = 18, sy = 1) { const o = []; for (let i = 0; i < n; i++) o.push([x + Math.cos(i / n * 6.2832) * r, y + Math.sin(i / n * 6.2832) * r * sy]); return this.poly(o, col, z); }
  both(pts, col, z) { this.poly(pts, col, z); return this.poly(pts.map(p => [-p[0], p[1], p[2] || 0]), col, z); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
function swallow(a, b) {       // Beijing-style sand swallow
  const s = new Sheet(); s.both([[0, .55], [.5, .8], [1.15, .82], [1.75, .5], [1.6, .28], [1, .3], [.45, .1], [0, -.1]], a); s.both([[.55, .72], [1.1, .74], [1.55, .5], [1.05, .42], [.55, .4]], b, .02); s.both([[1.2, .68], [1.62, .5], [1.45, .4], [1.15, .46]], 'w', .04);
  s.poly([[-.3, .5], [-.22, -.7], [.22, -.7], [.3, .5]], a, .02); s.disc(0, .78, .3, a, .03); s.disc(-.11, .84, .08, 'w', .05); s.disc(.11, .84, .08, 'w', .05); s.disc(-.11, .84, .04, 'k', .06); s.disc(.11, .84, .04, 'k', .06); s.disc(0, .1, .2, 'w', .05); s.disc(0, .1, .12, b, .06); s.both([[.02, -.6], [.24, -.65], [.85, -1.75], [.55, -1.7]], a); s.both([[.14, -.8], [.24, -.8], [.68, -1.6], [.56, -1.58]], b, .02); return s.geo();
}
function butterfly(a, b) { const s = new Sheet(); s.both([[.05, .1], [.35, 1], [1.1, 1.35], [1.75, 1.1], [1.6, .4], [.9, -.05]], a); s.both([[.05, 0], [.8, -.1], [1.3, -.6], [1, -1.2], [.55, -1.1], [.12, -.4]], b); s.both([[.4, .85], [1.05, 1.18], [1.5, .98], [1.35, .5], [.7, .3]], b, .02); s.disc(1.15, .82, .2, 'w', .04); s.disc(-1.15, .82, .2, 'w', .04); s.disc(.82, -.62, .17, a, .04); s.disc(-.82, -.62, .17, a, .04); s.poly([[-.08, .7], [.08, .7], [.06, -.8], [-.06, -.8]], 'k', .05); s.both([[.04, .7], [.35, 1.35], [.39, 1.33], [.09, .68]], 'k', .05); return s.geo(); }
function eagle() { const s = new Sheet(); s.both([[0, .35], [.7, .6], [1.6, .55], [2.4, .1], [2.2, 0], [1.9, .05], [1.6, -.12], [1.2, -.08], [.8, -.25], [0, -.3]], '#4a3222'); s.both([[.3, .3], [.9, .45], [1.5, .4], [1.1, .15], [.4, .05]], '#8a6238', .02); s.poly([[-.2, .4], [.2, .4], [.16, -.6], [-.16, -.6]], '#6b4a2c', .02); s.poly([[-.15, -.5], [.15, -.5], [.5, -1.15], [0, -1.02], [-.5, -1.15]], '#4a3222'); s.disc(0, .5, .18, '#d9c9a8', .03); return s.geo(); }
function goldfish() { const s = new Sheet(); s.disc(0, .5, .55, 'o', 0, 20, 1.2); s.disc(0, .4, .35, 'y', .02, 18, 1.2); s.disc(-.34, 1, .2, 'w', .03); s.disc(.34, 1, .2, 'w', .03); s.disc(-.34, 1, .1, 'k', .04); s.disc(.34, 1, .1, 'k', .04); s.both([[.35, .4], [1.1, .7], [1, .1], [.45, 0]], 'r'); s.both([[0, -.1], [.3, -.15], [.95, -1.6], [.45, -1.45], [.1, -1.8]], 'r'); s.both([[.05, -.2], [.2, -.25], [.6, -1.3], [.35, -1.2]], 'y', .02); return s.geo(); }

const WIND = -1.92, WC = Math.cos(WIND), WS = Math.sin(WIND);      // a southerly breeze

export class Kites {
  constructor(group, sites, n) {
    this.k = []; this.mat = kiteMat(); this.glow = { value: 0 }; this.mat.onBeforeCompile = s => { s.uniforms.uGlow = this.glow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*uGlow;'); }; this.t = 0; const G = [swallow('b', 'y'), swallow('r', 'y'), swallow('g', 'o'), butterfly('b', 'o'), butterfly('p', 'y'), butterfly('c', 'r'), eagle(), goldfish()], line = [], disc = this.disc();
    const place = i => sites[i % sites.length]; this.group = group;
    for (let i = 0; i < n; i++) {
      const [x, z, r] = place(i), a = hash(i, 1) * 6.28, d = Math.sqrt(hash(i, 2)) * r, gx = x + Math.cos(a) * d, gz = z + Math.sin(a) * d, L = 60 + hash(i, 4) * 150, w = WIND - .22 + hash(i, 5) * .44, big = Math.pow(hash(i, 6), 3);
      const o = new THREE.Mesh(G[i % G.length], this.mat); o.scale.setScalar(1.5 + big * 3.6); group.add(o); this.k.push({ o, gx, gz, L, w, ph: hash(i, 7) * 20, line: line.length / 3 }); for (let j = 0; j < 12; j++) line.push(0, 0, 0);
    }
    // dragon-headed centipede kites: head, then a train of painted discs with feathered cross-bars
    this.dragons = sites.filter(s => s[3]).map(([x, z], i) => { const N = 46, head = this.head(), chain = new THREE.InstancedMesh(disc, this.mat, N); chain.frustumCulled = false; const c = new THREE.Color(), pc = i % 2 ? ['#f3bd1d', '#1d63b8', '#1f8f58'] : ['#d62a22', '#f3bd1d', '#1f8f58']; for (let j = 0; j < N; j++) chain.setColorAt(j, c.set(pc[j % 3])); group.add(head, chain); const l = line.length / 3; for (let j = 0; j < 12; j++) line.push(0, 0, 0); return { x: x + 20 - i * 18, z: z + 30, head, chain, N, ph: i * 7, line: l, h: 95 + i * 22 }; });
    const g = new THREE.BufferGeometry(); this.lp = new Float32Array(line); g.setAttribute('position', new THREE.BufferAttribute(this.lp, 3).setUsage(THREE.DynamicDrawUsage)); this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#f2ede0', transparent: true, opacity: .42 })); this.lines.frustumCulled = false; group.add(this.lines);
  }
  disc() { const s = new Sheet(); s.disc(0, 0, 1, '#ffffff', 0, 20); s.disc(0, 0, .72, '#fbf3df', .03, 18); s.disc(0, 0, .42, '#e9e3d6', .05, 14); s.poly([[-2.6, .06], [2.6, .06], [2.6, -.06], [-2.6, -.06]], '#8a6a3a', -.02); for (const e of [-1, 1]) s.poly([[e * 2.4, 0], [e * 3.1, .28], [e * 3, 0], [e * 3.1, -.28]], '#ffffff', 0); return s.geo(); }
  head() { const m = new Mesher(3000), r = lin('#d62a22'), y = lin('#f3bd1d'), g = lin('#1f8f58'), w = lin('#f8f3e6'), k = lin('#14110f'), o = new THREE.Group(); m.ball(0, 0, 0, 1.35, r, S.paint, 14, 10, .9); m.ball(1.1, -.15, 0, .85, r, S.paint, 12, 8, .7); m.box(1.5, -.85, 0, 1.4, .25, 1.1, 0, S.paint, r); m.box(1.5, -.55, 0, 1.3, .22, 1.2, 0, S.paint, w); for (const s of [-1, 1]) { m.ball(.75, .75, s * .62, .42, w, S.paint, 10, 8); m.ball(1.05, .8, s * .7, .2, k, S.paint, 8, 6); m.ball(1.85, .1, s * .35, .22, y, S.paint, 8, 6); m.path([[-.1, 1, s * .55], [-.7, 1.9, s * .8], [-1.4, 2.2, s * 1.25], [-1.7, 2.9, s * 1.3]], t => .19 - .13 * t, y, S.paint, 6); m.path([[1.8, 0, s * .5], [2.5, .2, s * 1.2], [2.3, -.4, s * 2]], .05, y, S.paint, 4); m.quad([0, .5, s * 1.1], [-.2, -.6, s * 1.1], [-1.4, -.5, s * 2.1], [-1.3, .8, s * 2.1], g, S.paint); } m.ball(-.5, .1, 0, 1.15, g, S.paint, 12, 8, .95); for (let i = 0; i < 7; i++) m.tube([1.2, -.9, (i - 3) * .15], [1.1, -1.9 - .2 * Math.sin(i), (i - 3) * .24], .04, w, S.paint, 3); const me = new THREE.Mesh(m.geometry(), Kites.facade); o.add(me); o.scale.setScalar(2.2); return o; }
  string(i, a, b) { let j = i * 3; const sag = t => -Math.sin(t * Math.PI) * 5; for (let k = 0; k < 6; k++) for (const f of [k / 6, (k + 1) / 6]) { this.lp[j++] = a[0] + (b[0] - a[0]) * f; this.lp[j++] = a[1] + (b[1] - a[1]) * f + sag(f); this.lp[j++] = a[2] + (b[2] - a[2]) * f; } }
  update(dt, on, night) {
    this.group.visible = on; if (!on) return; this.t += dt; const t = this.t; this.glow.value = .12 + night * .75; this.lines.material.opacity = .24 * (1 - night * .8);
    for (const k of this.k) { const e = .92 + .1 * Math.sin(t * .31 + k.ph), a = k.w + .13 * Math.sin(t * .23 + k.ph * 2), x = k.gx + Math.cos(a) * Math.cos(e) * k.L, z = k.gz + Math.sin(a) * Math.cos(e) * k.L, y = Math.sin(e) * k.L + 2 * Math.sin(t * .7 + k.ph); k.o.position.set(x, y, z); k.o.rotation.set(-.55 + .08 * Math.sin(t * .9 + k.ph), -Math.PI / 2 - a, .16 * Math.sin(t * .8 + k.ph), 'YXZ'); this.string(k.line, [k.gx, 1.5, k.gz], [x, y, z]); }
    for (const d of this.dragons) {
      const f = s => { const u = s * .055; const a = 46 + s * 1.9, b = 9 * Math.sin(u * 1.35 - t * .55 + d.ph) * Math.min(1, s / 10); return [d.x + a * WC - b * WS, d.h - 4 + s * .62 + 5.5 * Math.sin(u * 1.9 - t * .9 + d.ph) * Math.min(1, s / 12), d.z + a * WS + b * WC]; };
      const h = f(0), h2 = f(1); d.head.position.set(...h); d.head.rotation.set(0, Math.atan2(h2[2] - h[2], h[0] - h2[0]) , .1, 'YZX'); const v = new THREE.Vector3(), w = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      for (let j = 0; j < d.N; j++) { const p = f(1.4 + j * 1.25), q = f(2.4 + j * 1.25); P.set(...p); v.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(); M.lookAt(w.set(0, 0, 0), v, up); Q.setFromRotationMatrix(M); ONE.setScalar(1.75 - j * .011); d.chain.setMatrixAt(j, M.compose(P, Q, ONE)); } d.chain.instanceMatrix.needsUpdate = true; ONE.setScalar(1); this.string(d.line, [d.x, 1.5, d.z], [h[0], h[1] - 2, h[2]]);
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}

export class Boats {
  constructor(group, routes, facade) {
    const m = new Mesher(900), r = lin('#a3271f'), y = lin('#d9a52c'), w = lin('#6b2a1c'); m.grid(12, 4, (u, v) => { const x = (u - .5) * 13, k = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u - .5) * 2, 3))), a = v * Math.PI; return [x, .9 - Math.sin(a) * .95 * k + Math.pow(Math.abs(u - .5) * 2, 4) * .5, Math.cos(a) * 1.9 * k]; }, w, S.wood); m.box(0, .75, 0, 10, .12, 3.2, 0, S.wood, lin('#9c7347')); for (const x of [-3, 0, 3]) for (const z of [-1.3, 1.3]) m.tube([x, .8, z], [x, 3, z], .08, r, S.paint, 5); m.roofCN(0, 0, 6.4, 2.8, 3, 1, { over: .5, curl: .5, c: y, ridge: y, n: 6, m: 4 }); for (const x of [-3.4, 3.4]) m.ball(x, 2.5, 1.5, .24, lin('#e8301f'), S.lantern, 7, 5);
    const g = m.geometry(); this.b = routes.map((r, i) => { const o = new THREE.Mesh(g, facade); o.castShadow = true; group.add(o); return { o, t: new Track(r), s: i * 137 }; }); this.o = {};
  }
  update(dt, t) { for (const b of this.b) { b.s = (b.s + dt * 2.2) % (b.t.L * 2); const f = b.s < b.t.L, o = b.t.at(f ? b.s : 2 * b.t.L - b.s, this.o); b.o.position.set(o.x, WATER_Y + .05 * Math.sin(t * 1.2 + b.t.L), o.z); b.o.rotation.y = Math.atan2(-o.dz, o.dx) + (f ? 0 : Math.PI); b.o.rotation.x = .02 * Math.sin(t); } }
}
