// Helpers built on the raw data: click lookup, road names, minimap drawing, lamp light.
import * as THREE from 'three';
import { U } from './facade.js';
import { Mesher, S, lin, wind } from './mesher.js';

const KIND = ['Walk-up apartments', 'Apartment tower', 'Offices', 'Glass tower', 'Shops', 'Industrial hall', 'School or public building', 'Village house', 'Traditional building', 'Building', 'Under construction', 'Villa'];
const inRing = (R, x, z) => { let c = false; for (let i = 0, j = R.length - 2; i < R.length; j = i, i += 2) { const zi = R[i + 1] / 10, zj = R[j + 1] / 10; if (zi > z !== zj > z && x < (R[j] / 10 - R[i] / 10) * (z - zi) / (zj - zi) + R[i] / 10) c = !c; } return c; };

export class BuildingIndex {       // finds the building under a ray by marching over a 100 m grid
  constructor(B, I) {
    this.B = B; this.I = I; this.g = new Map(); const put = (x0, z0, x1, z1, id) => { for (let a = Math.floor(x0 / 100); a <= Math.floor(x1 / 100); a++) for (let b = Math.floor(z0 / 100); b <= Math.floor(z1 / 100); b++) { const k = a * 4096 + b; (this.g.get(k) || this.g.set(k, []).get(k)).push(id); } };
    B.forEach((b, i) => { const r = b[4][0]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = 0; k < r.length; k += 2) { x0 = Math.min(x0, r[k]); x1 = Math.max(x1, r[k]); z0 = Math.min(z0, r[k + 1]); z1 = Math.max(z1, r[k + 1]); } put(x0 / 10, z0 / 10, x1 / 10, z1 / 10, i); });
    I.forEach((b, i) => { const r = Math.hypot(b[3], b[4]) / 20, x = b[1] / 10, z = b[2] / 10; put(x - r, z - r, x + r, z + r, -1 - i); });
  }
  at(x, z, inferred = true) {
    const c = this.g.get(Math.floor(x / 100) * 4096 + Math.floor(z / 100)); if (!c) return null; let best = null;
    for (const id of c) {
      if (id >= 0) { const b = this.B[id]; if ((!best || b[1] / 10 > best.h) && inRing(b[4][0], x, z)) best = { h: b[1] / 10, kind: KIND[b[0]], name: b[3] || '', mapped: b[2] !== 2, traced: b[2] === 2, doc: b[2] === 1 }; }
      else if (inferred || this.I[-1 - id][7] != null) { const b = this.I[-1 - id], dx = x - b[1] / 10, dz = z - b[2] / 10, c0 = Math.cos(b[5]), s = Math.sin(b[5]); if (Math.abs(dx * c0 + dz * s) < b[3] / 20 && Math.abs(-dx * s + dz * c0) < b[4] / 20 && (!best || b[6] / 10 > best.h)) best = { h: b[6] / 10, kind: KIND[b[0]], name: '', mapped: false, traced: b[7] != null }; }
    }
    return best;
  }
  ray(o, d, inferred, max = 9000) {
    const p = o.clone(); let t = 0; if (p.y > 180) { if (d.y >= 0) return null; t = (p.y - 180) / -d.y; }
    for (let i = 0; i < 6000 && t < max; i++) { t += Math.max(.6, Math.min(3, t * .002)); const y = o.y + d.y * t; if (y < 0) return null; const b = this.at(o.x + d.x * t, o.z + d.z * t, inferred); if (b && y < b.h + 1.5) return { ...b, x: o.x + d.x * t, y, z: o.z + d.z * t }; }
    return null;
  }
}

// white lettering shared by road names, street signs, bus stops and roof signs
export class TextAtlas {
  constructor({ w = 2048, h = 4096, cols = 6, row = 48, font = 21, gap = 30, weight = 700 } = {}) { const cv = this.cv = document.createElement('canvas'); cv.width = w; cv.height = h; this.x = cv.getContext('2d'); this.x.fillStyle = '#fff'; this.x.textBaseline = 'middle'; Object.assign(this, { w, h, cols, row, font, gap, weight, cap: cols * Math.floor(h / row), ids: new Map(), wid: [] }); this.tex = new THREE.CanvasTexture(cv); this.tex.anisotropy = 8; this.tex.colorSpace = THREE.NoColorSpace; }
  id(t) {
    let i = this.ids.get(t); if (i != null) return i; i = this.ids.size; if (i >= this.cap) return -1; this.ids.set(t, i); const cw = this.w / this.cols, n = [...t].length, k = Math.min(1, (cw - 10) / (n * this.gap)), x = this.x; x.font = `${this.weight} ${Math.floor(this.font * k)}px "Noto Sans SC","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif`;
    let X = (i % this.cols) * cw + 2; const y = (Math.floor(i / this.cols) + .5) * this.row; for (const ch of t) { x.fillText(ch, X, y); X += this.gap * k; } this.wid.push(X - (i % this.cols) * cw - 4 - (this.gap - this.font) * k * .8); this.tex.needsUpdate = true; return i;
  }
  uv(i) { const cw = this.w / this.cols, c = i % this.cols, r = Math.floor(i / this.cols), m = this.font * .62, y = (r + .5) * this.row; return [c * cw / this.w, 1 - (y + m) / this.h, (c * cw + this.wid[i]) / this.w, 1 - (y - m) / this.h, this.wid[i] / (2 * m)]; }
  quad(q, a, b, c, d, e, col) { q.add(a, b, c, d, e, col); }
  // material for lettering on boards, lit at night
  get mat() { if (!this._m) { this._m = new THREE.MeshStandardMaterial({ alphaMap: this.tex, vertexColors: true, transparent: true, depthWrite: false, roughness: .6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }); this._m.onBeforeCompile = s => { s.uniforms.uNight = U.uNight; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*(.10+uNight*1.5);'); }; } return this._m; }
}

// shops, restaurants and banks that the map knows by name, on a board over the door
const HOUSE = { 肯德基: ['#b3202a', '#fff'], 麦当劳: ['#2b2b2b', '#f6c02c'], 蜜雪冰城: ['#c8202c', '#fff'], 瑞幸咖啡: ['#1f3f9e', '#fff'], 星巴克: ['#17563f', '#fff'], 中国银行: ['#8f1a24', '#f0d9a0'], 中国建设银行: ['#1d4b96', '#fff'], 中国农业银行: ['#0f7a68', '#fff'], 中国工商银行: ['#b5222b', '#fff'], 交通银行: ['#1e3468', '#fff'], 潍坊银行: ['#b02a2a', '#f3d58a'], 佳乐家: ['#c62828', '#fff'], 必胜客: ['#b5222b', '#fff'], 汉堡王: ['#7a3a1c', '#f6c02c'], 德克士: ['#c05a1c', '#fff'], 小米之家: ['#d9641c', '#fff'], '7-Eleven': ['#1d6b45', '#fff'], 库迪咖啡: ['#8f1f2a', '#fff'], 中国石化: ['#c0262c', '#fff'], 中国石油: ['#c0262c', '#f6c02c'], 汉庭酒店: ['#1f5f9e', '#fff'] };
const BOARD = [['#7a1f18', '#ffe2a0'], ['#c2461f', '#fff'], ['#3a2c26', '#f0e3c8'], ['#1d4b86', '#fff'], ['#1f7a55', '#fff'], ['#3b2f4f', '#f3d9a0'], ['#24262c', '#ffcf6a'], ['#1d6a45', '#f3e08a'], ['#a82a2a', '#fff'], ['#b5262c', '#fff'], ['#39424a', '#fff']];
export function shopBoards(group, rec, atlas, Quads, facade) {
  const m = new Mesher(rec.length * 40), q = new Quads(), rgb = h => { const n = parseInt(h.length < 5 ? h.slice(1).replace(/./g, '$&$&') : h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(255 * Math.pow(v / 255, 2.2))); };
  for (const [, name, X, Z, a, Y, W, cat] of rec) {
    const x = X / 10, z = Z / 10, y = Y / 10, w = W / 10, nx = Math.cos(a), nz = Math.sin(a), tx = -nz, tz = nx, i = atlas.id(name), [bg, fg] = HOUSE[name] || BOARD[cat], P = (u, v, d) => [x + tx * u + nx * d, y + v, z + tz * u + nz * d]; if (i < 0) continue;
    const c = P(0, 0, .16); m.box(c[0], y, c[2], w, 1.1, .26, Math.atan2(tz, tx), S.paint, lin(bg)); for (const v of [-.06, 1.1]) { const e = P(0, v, .18); m.box(e[0], e[1], e[2], w + .12, .07, .32, Math.atan2(tz, tx), S.paint, lin('#c9ccce')); } for (const u of [-w * .3, 0, w * .3]) { m.tube(P(u, 1.14, .2), P(u, 1.36, .62), .025, lin('#54585c'), S.paint, 3); const l = P(u, 1.3, .66); m.box(l[0], l[1], l[2], .3, .08, .16, Math.atan2(tz, tx), S.glow, lin('#fff0cf')); }
    const e = atlas.uv(i), H = Math.min(.74, (w - .5) / e[4]), hw = H * e[4] / 2, y0 = .55 - H / 2; q.add(P(hw, y0, .305), P(-hw, y0, .305), P(-hw, y0 + H, .305), P(hw, y0 + H, .305), e, rgb(fg));
  }
  const o = new THREE.Mesh(q.geo(), atlas.mat), f = new THREE.Mesh(m.geometry(), facade); f.receiveShadow = true; o.frustumCulled = f.frustumCulled = false; o.renderOrder = 3; group.add(f, o); return [o, f];
}

// building names from the map, standing on the roof as Chinese offices and malls wear them
export function roofSigns(group, B, atlas, Quads, facade) {
  const L = [], ok = /大厦|酒店|广场|商城|百货|医院|中心|饭店|会展|银行|国际|佳乐家|泰华|大楼|书店|市场|红星|城$/, no = /车库|入口|门诊|宿舍|公寓|服务中心|副楼|配楼|\d号|号楼|病房|楼栋|停车/;
  for (const b of B) { let n = b[3].replace(/[(（].*?[)）]/g, '').split(/[;；·]/)[0].trim(); const h = b[1] / 10; if (n.length < 3 || n.length > 12 || h < 17 || !ok.test(n) || no.test(n)) continue; L.push([h, n, b]); }
  L.sort((a, b) => b[0] - a[0]); const q = new Quads(), m = new Mesher(3000), steel = lin('#8d9296'), seen = new Map(); let k = 0;
  for (const [h, n, b] of L) {
    if ((seen.get(n) || 0) > 1) continue; const i = atlas.id(n); if (i < 0) break; seen.set(n, (seen.get(n) || 0) + 1); const r = b[4][0]; let R = []; for (let j = 0; j < r.length; j += 2) R.push([r[j] / 10, r[j + 1] / 10]); R = wind(R);
    let best = null, s0 = 0; for (let j = 0; j < R.length; j++) { const p = R[j], t = R[(j + 1) % R.length], l = Math.hypot(t[0] - p[0], t[1] - p[1]), nz = -(t[0] - p[0]) / (l || 1), sc = Math.min(l, 60) * (1 + .35 * nz); if (sc > s0) { s0 = sc; best = [p, t, l]; } } if (!best || best[2] < 7) continue;
    const [p, t, l] = best, tx = (t[0] - p[0]) / l, tz = (t[1] - p[1]) / l, nx = tz, nz = -tx, e = atlas.uv(i), H = Math.min(h > 45 ? 4.6 : 3.4, l * .86 / e[4]), W = H * e[4], y = h + 1.7, cx = (p[0] + t[0]) / 2 - nx * .9, cz = (p[1] + t[1]) / 2 - nz * .9, P = (u, v, d = 0) => [cx + tx * u + nx * d, y + v, cz + tz * u + nz * d], col = [[225, 28, 18], [225, 28, 18], [235, 180, 60], [238, 236, 228], [225, 28, 18]][k++ % 5];
    q.add(P(W / 2, 0), P(-W / 2, 0), P(-W / 2, H), P(W / 2, H), e, col.map(v => Math.round(255 * Math.pow(v / 255, 2.2)))); for (const v of [.12, .88]) m.tube(P(-W / 2, v * H, -.12), P(W / 2, v * H, -.12), .05, steel, S.paint, 3); const c = Math.max(2, Math.round(W / 4)); for (let j = 0; j <= c; j++) { const u = -W / 2 + W * j / c; m.tube(P(u, -1.7, -.12), P(u, H * .95, -.12), .05, steel, S.paint, 3); m.tube(P(u, -1.7, -1.6), P(u, H * .7, -.12), .04, steel, S.paint, 3); }
  }
  const o = new THREE.Mesh(q.geo(), atlas.mat), f = new THREE.Mesh(m.geometry(), facade); o.frustumCulled = f.frustumCulled = false; o.renderOrder = 3; group.add(o, f); return { o, f, n: k };
}

// painted road names
export function roadNames(group, net, atlas) {
  const best = new Map(); for (const r of net) if (r[0] === 'path' && r[1] && /primary|secondary|tertiary|trunk/.test(r[2]) && !/辅路|桥|高架/.test(r[1])) { const P = []; for (let i = 5; i + 2 < r.length; i += 3) P.push([r[i] / 10, r[i + 1] / 10, r[i + 2]]); (best.get(r[1]) || best.set(r[1], []).get(r[1])).push({ P, w: r[4] / 10 }); }
  const names = [...best.keys()].map(n => [n, best.get(n).reduce((s, q) => s + q.P.length, 0)]).sort((a, b) => b[1] - a[1]).map(a => a[0]), p = [], uv = [], ix = [], used = [];
  for (const n of names) { const id = atlas.id(n); if (id < 0) break; const e = atlas.uv(id); for (const { P, w } of best.get(n)) { let acc = 300; for (let k = 0; k + 1 < P.length; k++) { const [a, b, h] = P[k], [d, z, h2] = P[k + 1], L = Math.hypot(d - a, z - b); acc += L; const H = Math.min(9, Math.max(4.2, w * .5)), len = H * e[4]; if (acc < 620 || L < len + 14 || h || h2) continue; const mx = (a + d) / 2, mz = (b + z) / 2; if (used.some(q => Math.hypot(q[0] - mx, q[1] - mz) < 90)) continue; used.push([mx, mz]); acc = 0;
    let ux = (d - a) / L, uz = (z - b) / L; if (ux < -.02 || (Math.abs(ux) <= .02 && uz > 0)) { ux = -ux; uz = -uz; } const vx = -uz, vz = ux, s = p.length / 3, q = (u, v) => p.push(mx + ux * u + vx * v, .03, mz + uz * u + vz * v); q(-len / 2, H / 2); q(len / 2, H / 2); q(len / 2, -H / 2); q(-len / 2, -H / 2);
    uv.push(e[0], e[1], e[2], e[1], e[2], e[3], e[0], e[3]); ix.push(s, s + 1, s + 2, s, s + 2, s + 3); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#f2efe4', alphaMap: atlas.tex, depthFunc: THREE.AlwaysDepth, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, opacity: .82 })); m.material.transparent = false;
  m.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor=vec4(outgoingLight,diffuseColor.a);'); }; m.renderOrder = -3; m.frustumCulled = false; group.add(m); return m;
}

// warm pools of light under street lamps, painted onto the ground before buildings are drawn
export function lampPools(group, lamps) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); const a = new Float32Array(lamps.length * 4); lamps.forEach(([x, z, r, R, k = 1], i) => { const d = R ? 0 : 3; a.set([x + Math.cos(r) * d, z + Math.sin(r) * d, (i % 7 === 0 ? .8 : 1) * k, R || 19], i * 4); }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uOn: { value: 0 } }, vertexShader: 'attribute vec4 aP; varying vec2 vQ; varying float vA; void main(){ vQ=position.xz; vec4 v=viewMatrix*vec4(aP.x+position.x*aP.w,.04,aP.y+position.z*aP.w,1.); vA=aP.z*exp(-pow(length(v.xyz)/9000.,2.)); gl_Position=projectionMatrix*v; }', fragmentShader: 'uniform float uOn; varying vec2 vQ; varying float vA; void main(){ float r=length(vQ); float k=pow(max(0.,1.-r),1.9); gl_FragColor=vec4(vec3(1.,.62,.27)*k*uOn*vA*.95,1.); }', blending: THREE.AdditiveBlending, depthFunc: THREE.AlwaysDepth, depthWrite: false })); m.material.transparent = false; m.renderOrder = -2; m.frustumCulled = false; group.add(m); return m;
}

export function drawMini(net, size, ext, dpr) {
  const cv = document.createElement('canvas'), k = size * dpr / Math.max(ext[2] - ext[0], ext[3] - ext[1]); cv.width = Math.round((ext[2] - ext[0]) * k); cv.height = Math.round((ext[3] - ext[1]) * k); const c = cv.getContext('2d'), X = v => (v / 10 - ext[0]) * k, Z = v => (v / 10 - ext[1]) * k; c.fillStyle = '#e9e1cb'; c.fillRect(0, 0, cv.width, cv.height); c.lineJoin = 'round';
  c.fillStyle = '#5d9aa0'; for (const r of net) if (r[0] === 'water') { const [, v, ix] = r; c.beginPath(); for (let i = 0; i < ix.length; i += 3) { c.moveTo(X(v[ix[i] * 2]), Z(v[ix[i] * 2 + 1])); c.lineTo(X(v[ix[i + 1] * 2]), Z(v[ix[i + 1] * 2 + 1])); c.lineTo(X(v[ix[i + 2] * 2]), Z(v[ix[i + 2] * 2 + 1])); } c.fill(); c.strokeStyle = '#5d9aa0'; c.lineWidth = .4 * dpr; c.stroke(); }
  const line = (r, i, st) => { c.beginPath(); for (let j = i; j + st - 1 < r.length; j += st) j === i ? c.moveTo(X(r[j]), Z(r[j + 1])) : c.lineTo(X(r[j]), Z(r[j + 1])); c.stroke(); };
  for (const [cls, col, w] of [['tertiary', '#cbbf9f', .5], ['secondary', '#bfae84', .7], ['primary', '#a98d55', .9], ['trunk', '#c0732f', 1.1], ['motorway', '#b23a24', 1.2]]) { c.strokeStyle = col; c.lineWidth = w * dpr; for (const r of net) if (r[0] === 'path' && r[2] === cls) line(r, 5, 3); }
  c.strokeStyle = '#4b4a46'; c.lineWidth = .8 * dpr; c.setLineDash([3 * dpr, 2 * dpr]); for (const r of net) if (r[0] === 'railpath') line(r, 2, 2); return cv;
}

// point test against the water surface, so lamps and people stay on land
export function waterTest(net) {
  const G = 80, cells = new Map(); for (const r of net) if (r[0] === 'water') { const [, v, ix] = r; for (let i = 0; i < ix.length; i += 3) { const t = [0, 1, 2].flatMap(k => [v[ix[i + k] * 2] / 10, v[ix[i + k] * 2 + 1] / 10]); const x0 = Math.floor(Math.min(t[0], t[2], t[4]) / G), x1 = Math.floor(Math.max(t[0], t[2], t[4]) / G), z0 = Math.floor(Math.min(t[1], t[3], t[5]) / G), z1 = Math.floor(Math.max(t[1], t[3], t[5]) / G); if ((x1 - x0) * (z1 - z0) > 4000) continue; for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) { const k = a * 4096 + b; let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(t); } } }
  const sd = (x, z, ax, az, bx, bz) => (x - bx) * (az - bz) - (ax - bx) * (z - bz);
  return (x, z) => (cells.get(Math.floor(x / G) * 4096 + Math.floor(z / G)) || []).some(t => { const a = sd(x, z, t[0], t[1], t[2], t[3]), b = sd(x, z, t[2], t[3], t[4], t[5]), c = sd(x, z, t[4], t[5], t[0], t[1]); return !((a < 0 || b < 0 || c < 0) && (a > 0 || b > 0 || c > 0)); });
}
