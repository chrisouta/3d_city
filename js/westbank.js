// West bank of the Bailang River as seen from the terrace on the other side: the teal and white office at the corner of Shengli and Heping streets,
// the white building with four glass tubes behind the department store, and the long two-storey arcade at the water.
// Standpoint solved from eight mapped corners of a photograph of 12 December 2021; widths and heights are read from it.
import { S, lin, hash } from './mesher.js';
import { frame, box, front } from './center.js';

const teal = lin('#2c5f62'), wh = lin('#dfe2e2'), dk = lin('#2c3a40');

export function tealOffice(m) {
  const a = Math.PI - .157, W = 45, D = 22, o = [-2129.5, 34], f0 = frame(o[0] + Math.cos(-.157) * -W / 2, o[1] - Math.sin(-.157) * W / 2, a), f = frame(...(p => [p[0], p[2]])(f0(0, 0, -D / 2)), a), R = 5, ring = (e, r) => { const q = [[W / 2 + e, -D / 2 - e], [W / 2 + e, D / 2 + e]], p = []; for (let i = 0; i <= 8; i++) { const t = Math.PI / 2 * i / 8; p.push([-W / 2 - e + r - Math.sin(t) * r, D / 2 + e - r + Math.cos(t) * r]); } const P = [...q, ...p, [-W / 2 - e, -D / 2 - e]].map(([u, v]) => { const s = f(u, 0, v); return [s[0], s[2]]; }), A = P.reduce((s, c, i) => { const n = P[(i + 1) % P.length]; return s + c[0] * n[1] - n[0] * c[1]; }, 0); return A > 0 ? P : P.reverse(); };
  m.extrude(ring(4, 6), 0, 21, S.curtain, lin('#3f7f80'), { seed: .3, H: 60, roof: S.flat, roofCol: lin('#9da3a3') }); m.extrude(ring(4.3, 6.3), 20.2, 22, S.paint, wh, { roof: S.flat, roofCol: lin('#9da3a3') }); m.extrude(ring(4.3, 6.3), 0, 5, S.retail, lin('#7b8b8c'), { seed: .6 });
  { const g = frame(...(p => [p[0], p[2]])(f(-W / 2 + 6, 0, D / 2 + 4.4)), a); box(m, g, 0, 8, 0, 13, 9.5, .4, lin('#a5202a'), S.gloss, { seed: -1 }); for (let i = 0; i < 4; i++) box(m, g, 0, 15.3 - i * 1.9, .24, 9 - i * 1.4, i ? .5 : 1.3, .04, lin('#f0dcd8'), S.paint); }
  m.extrude(ring(0, R), 21, 45.6, S.gloss, teal, { seed: .4 });
  for (let k = 0; k < 9; k++) { const y = 21.6 + k * 2.75; m.extrude(ring(.35, R + .35), y, y + 1.25, S.paint, wh, { roof: S.matte, roofCol: wh }); for (let i = 0; i < 26; i++) { const p = f(-W / 2 + 6 + i * 1.5, 0, D / 2 + .05); m.box(p[0], y + 1.25, p[2], .16, 1.5, .12, a, S.paint, wh); } if (k % 2) for (let i = 0; i < 5; i++) box(m, f, -W / 2 + 9 + hash(i, k) * 32, y + .5, D / 2 + .65, .85, .6, .4, lin('#c9cccc'), S.shutter); }
  m.extrude(ring(.45, R + .45), 45.6, 48.2, S.paint, wh, { roof: S.flat, roofCol: lin('#a7acac') }); box(m, f, 4, 48.2, -2, 14, 3, 9, wh, S.matte); for (let i = 0; i < 12; i++) box(m, f, -14 + i * 2.4, 48.2, D / 2 - .6, .1, 1.1, .1, lin('#b7bcbc'), S.paint); box(m, f, -1, 49.2, D / 2 - .6, 27, .1, .1, lin('#b7bcbc'), S.paint);
}

export function tubeOffice(m) {      // facing east over the department store
  const f = frame(-2150.6, -31, -Math.PI / 2 - .03), w2 = lin('#d3d8dc'), gl = lin('#3f8078');
  // u runs north; the tube bay is at the street corner
  const N = u => u; box(m, f, N(-10.5), 0, -11, 21, 48.4, 22, w2, S.matte, { roof: S.flat, roofCol: lin('#9ba0a2') });
  for (let i = 0; i < 4; i++) { const p = f(N(-16.6 + i * 4.1), 0, .3); m.cyl(p[0], 24, p[2], 1.75, 1.75, 23.6, 16, S.paint, w2, { cap: S.matte, capCol: w2 }); const q = f(N(-16.6 + i * 4.1), 0, 1.02); m.cyl(q[0], 25, q[2], 1.2, 1.2, 19.5, 12, S.curtain, gl); }
  for (let k = 0; k < 6; k++) for (const [u, w] of [[-19.7, 1.7], [-1.6, 2.6]]) front(m, f, N(u) - w / 2, N(u) + w / 2, 24.6 + k * 3.7, 26.9 + k * 3.7, .06, dk, S.gloss, hash(k, Math.round(u)));
  box(m, f, N(6), 0, -10, 12, 51, 23, w2, S.matte, { roof: S.flat, roofCol: lin('#9ba0a2') }); box(m, f, N(16.5), 0, -11, 9, 46, 20, w2, S.matte, { roof: S.flat, roofCol: lin('#9ba0a2') });
  for (let k = 0; k < 5; k++) for (let i = 0; i < 9; i++) front(m, f, N(-20) + i * 4.4, N(-20) + i * 4.4 + 3, 4.6 + k * 3.8, 6.9 + k * 3.8, i > 6 ? -.95 : i > 4 ? 1.56 : .06, dk, S.gloss, hash(k, i));
  { const g = frame(...(p => [p[0], p[2]])(f(N(-21), 0, -11)), 0); box(m, g, 0, 0, .2, 22, 4.4, .5, lin('#a33a2f'), S.shopfront ?? S.retail, { seed: .4 }); for (let k = 0; k < 11; k++) for (let i = 0; i < 5; i++) { front(m, g, -10 + i * 4.2, -6.8 + i * 4.2, 6 + k * 3.8, 8.2 + k * 3.8, .06, dk, S.gloss, hash(k, i + 20)); box(m, g, -8.4 + i * 4.2, 5.8 + k * 3.8, .1, 3.5, .12, .2, w2, S.paint); } }
  for (let k = 0; k < 6; k++) front(m, f, N(12.4), N(20.6), 24 + k * 3.7, 26 + k * 3.7, -.95, dk, S.gloss, hash(k, 3)); for (let i = 0; i < 4; i++) box(m, f, N(13.5 + i * 2.1), 46, -4, 1, 2.2, 1, w2, S.matte);
}

export function arcade(m, sign) {
  const slab = lin('#3f3c3a'), post = lin('#77787a'), cap = lin('#c9c8c3'), dkw = lin('#2f3336'), W = 10.5, H = 5.75, T = H + .8, brown = lin('#6b322d'); let run = 0, shop = 0;
  const names = ['阿香米线', '千信刺青', '女仆主题西餐厅', '密室逃脱', '版纳风情园', '彩虹CLUB', '江浙菜', '全息剧本体验馆'], cols = ['#7d2a24', '#22262a', '#8c1d2c', '#a3202c', '#8a2430', '#1f2226', '#d5d0c4', '#24344a'];
  const P = [[-1904, -494], [-1917, -440], [-1928, -382], [-1939, -326], [-1919, -282], [-1924, -234], [-1934, -222], [-1901, -136], [-1869, -69]];
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, a = Math.atan2(tz, tx), nx = tz, nz = -tx, at = (u, v) => [ax + tx * u - nx * v, az + tz * u - nz * v];      // v: metres inland
    const B = (v, y, d, h, st, col, o) => { const p = at(L / 2, v); m.box(p[0], y, p[1], L + .6, h, d, a, st, col, o); }, U = (u, v, y, w, h, d, st, col, o) => { const p = at(u, v); m.box(p[0], y, p[1], w, h, d, a, st, col, o); };
    B(.4 + W / 2, H, W + .8, .8, S.stone, slab, { roof: S.stone, roofCol: lin('#99968f') }); B(-.05, H - .1, .3, 1, S.paint, slab); B(W - .4, 0, 6, H, S.matte, dkw); B(4.9, 2.85, 3.6, .3, S.matte, lin('#4a4745')); B(1.6, 0, 3.4, .3, S.stone, lin('#8f8a82'));
    B(W + .75, 0, .5, H + .1, S.stone, lin('#a59e92')); B(W + 1.5, 0, 1.1, 1, S.hedge, lin('#4d5f36')); B(W + .7, T, .35, .75, S.stone, lin('#a59e92')); for (let u = 6; u < L - 4; u += 9) U(u, W + 1.02, 1.6, 5, 2.6, .1, S.lattice, lin('#6d6a64'));
    // red-brown railing at the water, glass balustrade with white posts on the terrace
    for (const y of [.75, 1.15]) B(-.05, y, .07, .06, S.paint, brown); for (let u = 1; u < L; u += 2.4) U(u, -.05, .3, .07, .9, .07, S.paint, brown);
    B(.2, T + .12, .05, .85, S.pane, lin('#6d8a8a')); B(.2, T + .98, .14, .07, S.paint, lin('#d6d8d8')); B(.3, T, .5, .12, S.matte, cap);
    for (let u = 1.35 - run % 2.7; u < L; u += 2.7) if (u > 0) U(u, .2, T, .2, 1.1, .2, S.paint, lin('#d9d9d5'));
    for (let u = 2.7 - run % 5.4, k = 0; u < L; u += 5.4, k++) { if (u < 0) continue; const j = Math.round((run + u) / 5.4);
      // wide piers with a pierced pale screen, every third one broader
      const wd = j % 3 ? .8 : 1.5; U(u, 1, 0, wd, H, .8, S.paint, post); U(u, .56, .5, wd * .72, H - .9, .06, S.matte, lin('#9b9c9b')); for (let q = 0; q < 9; q++) U(u, .5, .7 + q * (H - .9) / 9, wd * .6, .07, .04, S.matte, lin('#5f6062')); if (u + 2.7 > L - .4) continue;
      // two storeys of shop windows between the piers
      U(u + 2.7, 3.12, .3, 4.2, 2.5, .1, S.gloss, lin('#4b4a45')); U(u + 2.7, 3.02, 3.25, 4.2, 2.3, .1, S.gloss, lin('#3c4448')); for (let q = 0; q < 5; q++) { U(u + .8 + q * .95, 3.04, .3, .08, 2.5, .1, S.paint, lin('#55504a')); U(u + .8 + q * .95, 2.95, 3.25, .07, 2.3, .1, S.paint, lin('#6a6762')); }
      if (j % 2 === 0) { const n = shop++ % names.length, p = at(u + 2.7, 2.72); U(u + 2.7, 2.9, 2.6, 4.7, .85, .25, S.paint, lin(cols[n])); if (sign && L > 30) sign(names[n], p[0] + nx * .08, 3.02, p[1] + nz * .08, .56, -(a + Math.PI), n === 6 ? '#3a3a38' : '#efe8dc', { flat: 1, sans: 1 }); } else if (j % 4 === 1) U(u + 2.7, 2.95, 4.9, 1, .7, .4, S.shutter, lin('#b9bcbc'));
      if (j % 3 === 0) { const l = at(u, 4.5); m.cyl(l[0], T, l[1], .11, .09, 4.4, 7, S.paint, lin('#d4d5d2')); for (let q = 0; q < 5; q++) m.cyl(l[0], T + 1.9 + q * .52, l[1], .3, .3, .3, 9, S.glow, lin('#f1efe6')); }
      if (j % 4 === 2) { const l = at(u, 7.4), c0 = lin('#8a7f73'); m.cyl(l[0], T, l[1], .9, .9, .5, 12, S.stone, c0); for (let q = 0; q < 34; q++) { const t = q * 2.4, h = q / 33, r = 1.25 * Math.sqrt(Math.max(.05, 1 - Math.pow(h * 2 - .9, 2))) * (.55 + .5 * hash(j, q)); m.ball(l[0] + Math.cos(t) * r, T + 1.9 + h * 2.5, l[1] + Math.sin(t) * r, .3 + .2 * hash(q, j), lin(['#4f6236', '#5d6e3a', '#465a33', '#69753f'][q % 4]), S.hedge, 5, 4, .75); } m.cyl(l[0], T + .4, l[1], .1, .07, 2.4, 6, S.wood, lin('#5b4a3c')); } }
    run += L; }
}

// red parasols with tables along the boarded walk south of the arcade
export function parasols(m) {
  const P = [[-1851, -31], [-1842.6, -13.4], [-1822, 13.8]], red = lin('#c23a2c'), rd2 = lin('#a93024'), w = lin('#e6e2da'), dk = lin('#3a3634');
  for (let i = 0, k = 0; i < 2; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 4.2), nx = -(bz - az) / L, nz = (bx - ax) / L; for (let j = 0; j < n; j++, k++) { const t = (j + .5) / n, x = ax + (bx - ax) * t + nx * 1.8, z = az + (bz - az) * t + nz * 1.8, h = 2.55 + .15 * hash(k, 1), a = k * .7;
    m.cyl(x, .14, z, .04, .04, h + .3, 6, S.paint, w); m.cyl(x, .14, z, .34, .3, .1, 10, S.stone, dk); for (let q = 0; q < 8; q++) { const u = a + q * .7854, v = u + .7854, r = 1.6, A = [x + Math.cos(u) * r, h - .1, z + Math.sin(u) * r], B = [x + Math.cos(v) * r, h - .1, z + Math.sin(v) * r], T = [x, h + .5, z], c = q % 2 ? red : rd2; m.tri3(T, A, B, c, S.matte); m.tri3(T, B, A, c, S.matte); m.quad([A[0], h - .28, A[2]], [B[0], h - .28, B[2]], B, A, c, S.matte); }
    m.cyl(x, .14, z, .5, .5, .03, 12, S.paint, w); m.cyl(x + .75, .14, z + .2, .5, .5, .72, 12, S.paint, w, { cap: S.matte, capCol: w }); for (const e of [0, 2.1, 4.2]) { const X = x + .75 + Math.cos(e + a) * .8, Z = z + .2 + Math.sin(e + a) * .8; m.box(X, .14, Z, .42, .45, .42, -e - a, S.paint, dk); m.box(X + Math.cos(e + a) * .2, .55, Z + Math.sin(e + a) * .2, .05, .45, .42, -(e + a), S.paint, dk); } } }
}

// floating fountain between the footbridge and Taihua: two black pipes with rows of nozzles and lamps between them (photograph of 2021)
export function floatFountain(m, Y) {
  const A = [[-1863, -83], [-1884, -159]], B = [[-1848.5, -85], [-1874.5, -157]], bk = lin('#1f2224'), st = lin('#b9bfc2'), dk = lin('#4b5054'), mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  for (const [p, q] of [A, B]) for (let i = 0; i < 12; i++) { const a = mix(p, q, i / 12 + .002), b = mix(p, q, (i + 1) / 12 - .002), o = (hash(i, 4) - .5) * .06; m.tube([a[0], Y + .1 + o, a[1]], [b[0], Y + .1 - o, b[1]], .26, bk, S.paint, 10); }
  for (const [p, q] of [A, B]) for (const [e, d] of [[p, -1], [q, 1]]) { const a = Math.atan2(q[1] - p[1], q[0] - p[0]); m.tube([e[0], Y + .1, e[1]], [e[0] + Math.cos(a) * d * .06, Y + .1, e[1] + Math.sin(a) * d * .06], .27, st, S.metal, 10); }
  for (let r = 0; r < 4; r++) for (let i = 0; i < 30; i++) { if (hash(i, r + 40) < .12) continue; const t = (i + .5 + (hash(i, r) - .5) * .4) / 30, p = mix(mix(...A, t), mix(...B, t), .1 + r * .26), a = 1.3 + hash(i, r + 9) * .5, big = (i + r * 2) % 6 === 0;
    m.box(p[0], Y - .05, p[1], .95, .14, .13, a, S.paint, dk); m.cyl(p[0], Y + .05, p[1], .1, .05, big ? .72 : .3, 7, S.metal, st); for (const e of [-.36, .36]) m.cyl(p[0] + Math.cos(a) * e, Y + .05, p[1] + Math.sin(a) * e, .09, .1, .14, 7, S.metal, st); }
}
