// City fabric: footprints from OpenStreetMap, outlines traced from satellite photographs, and guessed infill,
// merged per square kilometre. A traced record carries its roof colour as seen from space: b[7] on boxes, b[5] on outlines.
import * as THREE from 'three';
import { Mesher, S, lin, wind, rectRing, hash } from './mesher.js';
import { U } from './facade.js';

const C = a => a.map(lin);
const WALL = [
  C(['#e4decf', '#e9e4d9', '#dccfb6', '#e0d4c2', '#d9d2c5', '#e6dcc6', '#d3cabb', '#e6e2d8', '#c4957f', '#e3ded3', '#ded5bf', '#d6d2c9', '#e8e1d0', '#cfc9be']),  // walkup
  C(['#dcd4c5', '#d3c3a8', '#b08f70', '#e0dace', '#d1c8ba', '#e6e1d6', '#8a6857', '#cdc5b9', '#ddd3bf', '#c4a680', '#dfdad0', '#9b9084', '#e3dccb', '#c0b9ae']),  // tower
  C(['#d3cfc6', '#b8a793', '#dedacf', '#a9adae', '#d3c8b2', '#c0ab8c', '#8f7f73', '#d9d6d0', '#a8866b', '#9ea3a4']),  // office
  C(['#a0a9ac', '#8c989d', '#b4babb', '#84929a', '#a0a9a7']),  // glass
  C(['#ddd6c8', '#cdbda6', '#d5d1c9', '#bfae9a', '#dccdb1']),  // retail
  C(['#c9ced1', '#b8c3cb', '#9fb2c2', '#d5d3cc', '#c4c0b5']),  // shed
  C(['#e6ddcb', '#c98c6e', '#d9cdb4', '#b5654a', '#dfe0dc', '#cfa98a']),  // school
  C(['#cdbfa8', '#b98d72', '#d8cfc0', '#a9927a', '#c9a78c']),  // village
  C(['#8c8f8e', '#7f8483', '#999a95']),  // historic
  C(['#c9c2b4', '#b7b0a4', '#d3c8b2']),  // plain
  C(['#a9a69f', '#9c9890']),  // site
  C(['#e2d6bd', '#d7bf9f', '#c99f80'])];  // villa
// seen from the wheel or the river the real city is mostly off-white and grey, so the wall colours are pulled that way
for (const k of [0, 1, 2, 4, 6, 7, 9]) WALL[k] = WALL[k].map(v => { const g = v[0] * .3 + v[1] * .59 + v[2] * .11, s = Math.min(1, (Math.max(...v) - Math.min(...v)) / Math.max(...v)), f = s > .62 ? .1 : .27; return v.map((x, i) => Math.min(228, Math.round((x + (g - x) * f) * [1, 1.015, 1.04][i]))); });
const TILE = C(['#a5695a', '#9c6254', '#5f7890', '#94665a', '#74797b', '#ae7866']), VTILE = C(['#a87566', '#b08373', '#9a6c5f', '#8a837d', '#b58a7a', '#a37a6c']);
const FLAT = C(['#8d8a84', '#9a958c', '#7f7d79', '#a39b8d', '#87908f']), METAL = C(['#5f83a6', '#c5cacd', '#8d99a1', '#a5574a', '#7f9db5', '#d8d8d4', '#4d7698']);
// roof colour from the satellite photograph, 4 bits a channel, as linear bytes; small roofs are mixed with their yards, so tiles lean towards a real tile
const sat = (v, k = 1) => { const c = [v >> 8, v >> 4 & 15, v & 15].map(x => (x + .5) / 16), g = (c[0] + c[1] + c[2]) / 3; return c.map(x => Math.max(8, Math.min(200, 255 * .46 * (g + (x - g) * k)))); };
const TREDS = C(['#b0634a', '#a8604a', '#b8735a', '#9c5644', '#bd8068']), TGREYS = C(['#7b7772', '#87827b', '#6f6d6b', '#928b82']);
const tiled = (v, r) => { const red = Math.max(0, Math.min(1, ((v >> 8) - (v & 15) - .5) / 3)), a = sat(v, 1.2), b = pick(red > .4 + .3 * r ? TREDS : TGREYS, r * 7.3 % 1); return a.map((x, i) => x * .4 + b[i] * .6); };
const metal = v => { const a = sat(v, 1.3), k = Math.max(0, Math.min(1, ((v & 15) - (v >> 8) - .6) / 3)), g = ((v >> 8) + (v >> 4 & 15) + (v & 15)) / 28; return a.map((x, i) => x * (1 - .75 * k) + BLUE[i] * g * .75 * k); }, BLUE = lin('#4a7fc0');      // painted steel, blue more often than not
const wall = v => lin('#' + [...v.toString(16).padStart(3, '0')].map(q => q + q).join(''));      // wall colour read from a photograph
const pick = (a, r) => a[Math.floor(r * a.length) % a.length];

// pitched roof on an oriented rectangle; the ridge follows the longer side
export function gable(m, cx, cz, w, d, a, y, rise, over, col, wall, style = S.tile, hip = 0) {
  if (d > w) { [w, d] = [d, w]; a += Math.PI / 2; }
  const c = Math.cos(a), s = Math.sin(a), W = w / 2 + over, D = d / 2 + over, put = (x, yy, z) => [cx + x * c - z * s, yy, cz + x * s + z * c], R = W - hip * D, lo = y - over * rise / D * .6;
  const A = put(-W, lo, -D), B = put(W, lo, -D), E = put(W, lo, D), F = put(-W, lo, D), G = put(-R, y + rise, 0), H = put(R, y + rise, 0);
  m.quad(F, E, H, G, col, style); m.quad(B, A, G, H, col, style);
  if (hip) { m.tri3(E, B, H, col, style); m.tri3(A, F, G, col, style); }
  else { const g = w / 2; m.tri3(put(g, y, d / 2), put(g, y, -d / 2), put(g, y + rise * .96, 0), wall, S.matte); m.tri3(put(-g, y, -d / 2), put(-g, y, d / 2), put(-g, y + rise * .96, 0), wall, S.matte); }
}

function solar(m, cx, cz, w, d, a, y, seed) {      // rows of rooftop solar water heaters, everywhere on Shandong walk-ups
  const c = Math.cos(a), s = Math.sin(a), n = Math.floor(w / 3.4), glass = lin('#1a2436'), tank = lin('#c9ced2');
  for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) {
    if (hash(seed * 91 + i, r) < .34) continue; const x = -w / 2 + (i + .5) * w / n, z = -d * .22 + r * d * .42, p = (u, yy, v) => [cx + (x + u) * c - (z + v) * s, y + yy, cz + (x + u) * s + (z + v) * c];
    m.quad(p(-.9, .25, .8), p(.9, .25, .8), p(.9, 1.35, -.6), p(-.9, 1.35, -.6), glass, S.gloss, .1); m.tube(p(-1, 1.5, -.7), p(1, 1.5, -.7), .23, tank, S.paint, 5);
  }
}

export function towerRing(cx, cz, w, d, a) {
  const n = Math.max(1, Math.round(w / 15)), u = w / n, o = [], x0 = -w / 2;
  for (let i = 0; i < n; i++) { const x = x0 + i * u; o.push([x, -d / 2 + 1.1], [x + u * .32, -d / 2 + 1.1], [x + u * .32, -d / 2], [x + u * .68, -d / 2], [x + u * .68, -d / 2 + 1.1], [x + u, -d / 2 + 1.1]); }
  for (let i = n - 1; i >= 0; i--) { const x = x0 + i * u; o.push([x + u, d / 2 - 1.4], [x + u * .86, d / 2 - 1.4], [x + u * .86, d / 2], [x + u * .56, d / 2], [x + u * .56, d / 2 - 1.4], [x + u * .44, d / 2 - 1.4], [x + u * .44, d / 2], [x + u * .14, d / 2], [x + u * .14, d / 2 - 1.4], [x, d / 2 - 1.4]); }
  const c = Math.cos(a), s = Math.sin(a), r = []; for (const [x, z] of o) { const p = [cx + x * c - z * s, cz + x * s + z * c], q = r[r.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > .05) r.push(p); } return r;
}

export function rectOf(ring) {       // is this ring close to a rectangle?
  if (ring.length < 4 || ring.length > 7) return null; let b = 0, k = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > b) { b = l; k = i; } }
  const p = ring[k], q = ring[(k + 1) % ring.length], a = Math.atan2(q[1] - p[1], q[0] - p[0]), c = Math.cos(a), s = Math.sin(a); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, ar = 0;
  for (let i = 0; i < ring.length; i++) { const [x, z] = ring[i], [X, Z] = ring[(i + 1) % ring.length], u = x * c + z * s, v = -x * s + z * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v); ar += x * Z - X * z; }
  if (Math.abs(ar) / 2 < (x1 - x0) * (z1 - z0) * .9) return null; const u = (x0 + x1) / 2, v = (z0 + z1) / 2; return { cx: u * c - v * s, cz: u * s + v * c, w: x1 - x0, d: z1 - z0, a };
}

export function buildFabric(group, blds, infill, facade, facadeI = facade, facadeA = facade) {
  const T = new Map(), at = (x, z, kind) => { const k = kind + ',' + Math.floor(x / 1000) + ',' + Math.floor(z / 1000); let m = T.get(k); if (!m) T.set(k, m = new Mesher(4096)); return m; };
  const beacons = [];
  blds.forEach((b, i) => {
    const [st, h10, , name, rings] = b, h = h10 / 10, R = rings.map(r => { const o = []; for (let j = 0; j < r.length; j += 2) o.push([r[j] / 10, r[j + 1] / 10]); return o; }), ring = wind(R[0]), holes = R.slice(1), [x, z] = ring[0], m = at(x, z, b[2] === 2 ? 'a' : 'm'), D = at(x, z, 'd'), sc = b[5];
    const seed = hash(x, z), r2 = hash(z, x), col = b[6] != null ? wall(b[6]) : pick(WALL[st], seed), rc = rectOf(ring);
    if (st === S.historic) {
      const y = Math.max(3.6, h * .62); m.extrude(ring, 0, y, S.historic, col, { seed: seed * .93, holes, roofCol: lin('#4b5052') });
      if (rc) { const two = h > 9; m.roofCN(rc.cx, rc.cz, rc.w, rc.d, two ? y * .55 : y, Math.min(4.2, Math.min(rc.w, rc.d) * .3), { ang: rc.a, tg: r2 < .5 ? 0 : .55, over: 1.1, n: 6, m: 4 }); if (two) { m.box(rc.cx, y, rc.cz, rc.w * .7, 2.4, rc.d * .66, rc.a, S.historic, lin('#7a2d1c'), { seed: .8 }); m.roofCN(rc.cx, rc.cz, rc.w * .7, rc.d * .66, y + 2.4, 2.6, { ang: rc.a, n: 6, m: 4 }); } }
      else gableEdges(m, ring, y);
      return;
    }
    if (rc && st === S.shed && rc.w < 160) { m.extrude(ring, 0, h, S.shed, col, { seed, roof: null }); gable(m, rc.cx, rc.cz, rc.w, rc.d, rc.a, h, Math.min(3, Math.min(rc.w, rc.d) * .06), .5, sc == null ? pick(METAL, r2) : metal(sc), col, S.metal); return; }
    if (rc && (st === S.village || (st === S.walkup && (sc != null ? (sc >> 8) - (sc & 15) >= 4 : r2 < .3) && Math.min(rc.w, rc.d) < 17))) { m.extrude(ring, 0, h, st, col, { shops: b[7], seed, roof: null }); gable(m, rc.cx, rc.cz, rc.w, rc.d, rc.a, h, Math.min(rc.w, rc.d) * .26, .6, sc == null ? pick(TILE, r2 * 2.2) : tiled(sc, r2), col, S.tile, st === S.walkup ? .6 : 0); return; }
    if (st === S.plain && h < 9 && ring.length > 7) { let A = 0, L = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; A += p[0] * q[1] - q[0] * p[1]; L += Math.hypot(q[0] - p[0], q[1] - p[1]); }); if (Math.abs(A) / 2 < .034 * L * L) { const wh = lin('#d9d9d4'); m.extrude(ring, 0, h - .9, S.curtain, lin('#46565e'), { seed, holes, roof: null }); m.extrude(ring, h - .9, h, S.paint, wh, { seed, holes, parapet: .9, roofCol: lin('#a9a59b'), roof: S.stone });      // a raised walk on columns with glass under it
      ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.round(l / 6.5); for (let j = 0; j < k; j++) m.cyl(p[0] + (q[0] - p[0]) * j / k, 0, p[1] + (q[1] - p[1]) * j / k, .34, .34, h - .9, 8, S.paint, wh, { cap: false }); }); return; } }
    if (rc && st === S.tower && h > 26 && Math.min(rc.w, rc.d) > 9 && Math.min(rc.w, rc.d) < 34) {      // flats in long slabs: bays and lift houses every stair
      const { cx, cz, a, w, d } = rc, c = Math.cos(a), s = Math.sin(a), n = Math.max(1, Math.round(w / 15)); m.extrude(towerRing(cx, cz, w, d, a), 0, h, st, col, { seed, parapet: 1.3, roofCol: sc != null ? sat(sc) : pick(FLAT, r2) });
      for (let k = 0; k < n; k++) { const u = -w / 2 + (k + .5) * w / n; m.box(cx + u * c, h, cz + u * s, 5.6, 4.6, Math.min(6.4, d * .5), a, S.matte, col); }
      if (h > 80) beacons.push(cx, h + 6, cz); return;
    }
    m.extrude(ring, 0, h, st, col, { shops: b[7], seed, holes, parapet: h > 6 ? 1 : .25, roofCol: sc != null ? (st === S.shed ? metal(sc) : sat(sc)) : st === S.shed ? pick(METAL, r2) : pick(FLAT, r2), roof: st === S.shed ? S.metal : S.flat });
    if (h > 26 && rc) {
      m.box(rc.cx, h, rc.cz, rc.w * .42, 4.4, rc.d * .5, rc.a, S.matte, col);
      if (h > 55 && (st === S.glass || st === S.office)) { m.extrude(rectRing(rc.cx, rc.cz, rc.w * .8, rc.d * .8, rc.a), h, h + 7, st, col, { seed, parapet: 1.2 }); m.tube([rc.cx, h + 7, rc.cz], [rc.cx, h + 19, rc.cz], .3, lin('#d5d8da'), S.paint, 5, .08); }
    } else if (rc && h > 8) for (let k = 0; k < 4; k++) { const u = hash(seed * 9, k) - .5, v = hash(seed * 7, k + 5) - .5, c = Math.cos(rc.a), s = Math.sin(rc.a), X = u * rc.w * .7, Z = v * rc.d * .6; D.box(rc.cx + X * c - Z * s, h, rc.cz + X * s + Z * c, 2 + 3 * hash(k, seed), 1.6, 2, rc.a, S.metal, pick(FLAT, .25)); }
    if (st === S.walkup && rc && Math.min(rc.w, rc.d) < 18) solar(D, rc.cx, rc.cz, Math.max(rc.w, rc.d) - 3, Math.min(rc.w, rc.d) - 2, rc.w >= rc.d ? rc.a : rc.a + Math.PI / 2, h, seed);
    if (h > 80) beacons.push(ring[0][0], h + 5, ring[0][1]);
  });
  infill.forEach((b, i) => {
    const [st, X, Z, W, D_, a, H, sc, wc] = b, x = X / 10, z = Z / 10, w = W / 10, d = D_ / 10, h = H / 10, m = at(x, z, sc != null ? 'a' : 'i'), flat = sc != null ? sat(sc) : pick(FLAT, hash(z + 3, x)), seed = hash(x, z), r2 = hash(z + 3, x), est = hash(Math.round(x / 260), Math.round(z / 260)), col = wc != null ? wall(wc) : pick(WALL[st], (est * .8 + seed * .2)), ring = rectRing(x, z, w, d, a);
    if (st === S.walkup) {
      const rd = sc != null ? (sc >> 8) - (sc & 15) : est < .3 ? 5 : 1;      // most roofs are flat; the pitched ones show their tiles red or blue from space
      if (rd >= 4 || rd <= -4 || (rd === 3 && est < .3)) { m.extrude(ring, 0, h, st, col, { shops: b[9], seed, roof: null }); gable(m, x, z, w, d, a, h, d * .24, .6, sc != null ? tiled(sc, est * 2) : pick(TILE, hash(est, 2)), col, S.tile, .6); }
      else { m.extrude(ring, 0, h, st, col, { shops: b[9], seed, parapet: .9, roofCol: flat }); solar(at(x, z, 'd'), x, z, w - 3, d - 2, a, h, seed); }
    } else if (st === S.tower) {
      const R = towerRing(x, z, w, d, a); m.extrude(R, 0, h, st, col, { seed: est, parapet: 1.3, roofCol: flat });
      const n = Math.max(1, Math.round(w / 15)), c = Math.cos(a), s = Math.sin(a); for (let k = 0; k < n; k++) { const u = -w / 2 + (k + .5) * w / n; m.box(x + u * c, h, z + u * s, 5.6, 4.6, 6.4, a, S.matte, col); if (est > .55) m.box(x + u * c, h + 4.6, z + u * s, 8, .5, 8.8, a, S.matte, lin('#9a8f83')); }
      if (h > 80) beacons.push(x, h + 6, z);
    } else if (st === S.village) {
      m.extrude(ring, 0, h, st, col, { shops: b[9], seed, roof: null }); gable(m, x, z, w, d, a, h, 1.75, .45, sc != null ? tiled(sc, seed) : pick(VTILE, est * .7 + seed * .3), col);
      const c = Math.cos(a), s = Math.sin(a), y = (u, v) => [x + u * c - v * s, z + u * s + v * c], D2 = at(x, z, 'd'); // courtyard wall to the south
      const p = [y(-w / 2, d / 2), y(-w / 2, d / 2 + 6), y(w / 2, d / 2 + 6), y(w / 2, d / 2)]; for (let k = 0; k < 3; k++) D2.wall(...p[k + 1], ...p[k], 0, 2.1, 0, S.matte, col);
    } else if (st === S.historic) { m.box(x, 0, z, w + .8, .35, d + .8, a, S.stone, lin('#b9b1a3')); m.extrude(ring, .35, h - .6, st, col, { seed: seed * .93, roof: null }); m.roofCN(x, z, w, d, h - .6, 2.1, { ang: a, tg: 0, over: .75, curl: .2, n: 4, m: 3 }); const c = Math.cos(a), s = Math.sin(a), y = (u, v) => [x + u * c - v * s, z + u * s + v * c], D2 = at(x, z, 'd'), e = r2 < .5 ? 1 : -1; D2.wall(...y(e * w / 2, d / 2 + 6.2), ...y(e * w / 2, d / 2), 0, 2.5, 0, S.brick, col); if (seed > .72) for (const q of [-2.2, 2.2]) D2.ball(...(p => [p[0], 2.6, p[1]])(y(q, d / 2 + .6)), .3, lin('#d8301f'), S.lantern, 6, 5, .85);
    } else if (st === S.villa) { m.extrude(ring, 0, h - 1.5, st, col, { seed, roof: null }); gable(m, x, z, w, d, a, h - 1.5, 3.2, .8, pick(TILE, est), col, S.tile, .8); }
    else if (st === S.shed) { m.extrude(ring, 0, h, st, col, { shops: b[9], seed, roof: null }); gable(m, x, z, w, d, a, h, Math.min(3, Math.min(w, d) * .07), .4, sc != null ? metal(sc) : pick(METAL, est * .6 + seed * .4), col, S.metal); }
    else {
      m.extrude(ring, 0, h, st, col, { shops: b[9], seed, parapet: h > 6 ? 1 : .25, roofCol: flat });
      if (h > 24) m.box(x, h, z, w * .4, 4, d * .5, a, S.matte, col);
      if ((st === S.glass || st === S.office) && h > 30 && sc == null) m.extrude(rectRing(x, z, w + 14, d + 12, a), 0, 9.5, S.retail, pick(WALL[4], r2), { seed, parapet: .9 });
      if (h > 80) beacons.push(x, h + 5, z);
    }
  });
  const out = { m: [], i: [], a: [], d: [] };
  for (const [k, m] of T) { const [t, cx, cz] = k.split(','), g = m.geometry(); g.computeBoundingSphere(); if (!m.ni) continue; const o = new THREE.Mesh(g, t === 'i' ? facadeI : t === 'a' ? facadeA : facade); for (const a of [...Object.values(g.attributes), g.index]) a.onUpload(free); o.castShadow = t !== 'd'; o.receiveShadow = true; o.userData = { cx: cx * 1000 + 500, cz: cz * 1000 + 500 }; group.add(o); out[t].push(o); }
  return { ...out, beacons };
}

// a paved apron and soft contact shade painted on the ground round every building
export const skirtMat = (mask = false) => {
  const m = new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .45, depthFunc: THREE.AlwaysDepth, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); m.transparent = false;
  m.onBeforeCompile = s => {
    s.uniforms.uNight = U.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aS; varying vec3 vS; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=aS*25.5; vW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vS; varying vec3 vW; uniform float uNight; float e_=0.; float ln(float x,float per,float wd){ float q=x/per,w=fwidth(q); float f=abs(fract(q-.5)-.5); float k=wd/per*.5; return mix(clamp((k-f)/max(w,1e-4)+.5,0.,1.),k*2.,smoothstep(.3,.9,w)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float d=vS.x, e=clamp((vS.y-d)/max(fwidth(d),1e-3)+.5,0.,1.), ao=pow(max(0.,1.-d/max(vS.z,.1)),2.2)*.62; float jt=max(ln(vW.x,.6,.03),ln(vW.z,.6,.03));
      diffuseColor.rgb=vec3(.30,.285,.26)*(1.-.18*jt)*(1.-ao)*e; diffuseColor.a=mix(ao,1.,e);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.72,.46)*uNight*.12;').replace('#include <opaque_fragment>', 'gl_FragColor=vec4(outgoingLight,diffuseColor.a);');
  };
  if (mask) { const f = m.onBeforeCompile; m.blending = THREE.NoBlending; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('gl_FragColor=vec4(outgoingLight,diffuseColor.a);', 'if(e_<.5) discard; gl_FragColor=vec4(diffuseColor.rgb,0.);').replace('float d=vS.x, e=', 'float d=vS.x, e=e_='); }; }
  m.customProgramCacheKey = () => mask ? 'skirtmask' : 'skirt'; return m;
};
export function skirts(group, blds, infill) {
  const T = new Map(), put = (ring, h, wA) => {
    const n = ring.length, [x0, z0] = ring[0], k = Math.floor(x0 / 1000) + ',' + Math.floor(z0 / 1000); let t = T.get(k); if (!t) T.set(k, t = { p: [], s: [], i: [] }); const b = t.p.length / 3, D = Math.min(7.5, Math.max(wA + .6, 1.6 + h * .2)), ao = D;
    for (let i = 0; i < n; i++) {
      const a = ring[(i + n - 1) % n], p = ring[i], c = ring[(i + 1) % n], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1, n1 = [(p[1] - a[1]) / l1, -(p[0] - a[0]) / l1], n2 = [(c[1] - p[1]) / l2, -(c[0] - p[0]) / l2], q = Math.max(.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]), mx = (n1[0] + n2[0]) / q, mz = (n1[1] + n2[1]) / q;
      t.p.push(p[0], 0, p[1], p[0] + mx * D, 0, p[1] + mz * D); t.s.push(0, wA * 10, ao * 10, D * 10, wA * 10, ao * 10); const j = (i + 1) % n; t.i.push(b + i * 2, b + j * 2 + 1, b + i * 2 + 1, b + i * 2, b + j * 2, b + j * 2 + 1);
    }
  };
  const apron = st => ({ 4: 3.2, 2: 2.4, 3: 2.4, 0: 1.5, 1: 1.8, 6: 1.6, 9: 1, 5: 1, 11: 1.2, 8: .9, 10: 0 }[st] ?? 0);
  for (const b of blds) { const r = b[4][0], o = []; for (let j = 0; j < r.length; j += 2) o.push([r[j] / 10, r[j + 1] / 10]); put(wind(o), b[1] / 10, apron(b[0])); }
  for (const b of infill) put(rectRing(b[1] / 10, b[2] / 10, b[3] / 10, b[4] / 10, b[5]), b[6] / 10, apron(b[0]));
  const mat = skirtMat(), out = [];
  for (const [k, t] of T) { const g = new THREE.BufferGeometry(), n = t.p.length / 3, nor = new Int8Array(n * 4); for (let i = 0; i < n; i++) nor[i * 4 + 1] = 127; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(t.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aS', new THREE.BufferAttribute(new Uint8Array(t.s), 3, true)); g.setIndex(t.i); g.computeBoundingSphere(); for (const a of [...Object.values(g.attributes), g.index]) a.onUpload(free); const m = new THREE.Mesh(g, mat), [cx, cz] = k.split(',').map(Number); m.renderOrder = -4.5; m.receiveShadow = true; m.userData = { cx: cx * 1000 + 500, cz: cz * 1000 + 500 }; group.add(m); out.push(m); }
  return out;
}

function free() { this.array = null; }   // release the CPU copy once it is on the GPU

// irregular old buildings: a narrow tiled roof along each long wing
function gableEdges(m, ring, y) {
  const n = ring.length; for (let i = 0; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 9) continue; const nx = -(q[1] - p[1]) / L, nz = (q[0] - p[0]) / L, D = 5.5; gable(m, (p[0] + q[0]) / 2 + nx * D / 2, (p[1] + q[1]) / 2 + nz * D / 2, L, D, Math.atan2(q[1] - p[1], q[0] - p[0]), y + .02 * i, 1.9, .5, lin('#4b5052'), lin('#8c8f8e')); }
}
