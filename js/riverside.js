// The garden on the east bank of the Bailang River south of World Kite Museum, from some ninety photographs:
// a walk under steel frames with marble reliefs, stone screens with lattice windows, decks with chain rails, pavilions, the winged statue.
import { S, lin, hash } from './mesher.js';

const frame = (X, Z, a) => { const C = Math.cos(a), N = Math.sin(a), p = (u, y, v) => [X + u * C - v * N, y, Z + u * N + v * C]; p.a = a; return p; };
const sub = (f, u, v, a) => { const p = f(u, 0, v); return frame(p[0], p[2], f.a + a); };
export function riverside({ add, sign }) {
  const rust = lin('#5a3128'), timber = lin('#8a7462'), deck = lin('#8c7f72'), marble = lin('#d5d6d3'), post = lin('#4a352b'), iron = lin('#2d2b2a'), stone = lin('#b9b4aa'), bronze = lin('#3a322b'), plate = lin('#3c4a45');
  const box = (m, f, u, y, v, w, h, d, c, s = S.matte, o) => { const p = f(u, 0, v); m.box(p[0], y, p[2], w, h, d, f.a, s, c, o); };
  const chain = (m, P) => { for (let i = 0; i < P.length; i++) { const p = P[i], q = P[i + 1]; m.box(p[0], p[1], p[2], .17, 1, .17, 0, S.wood, post); m.box(p[0], p[1] + 1, p[2], .22, .06, .22, 0, S.wood, post); if (q) for (const [a, b] of [[.86, .62], [.45, .25]]) { const L = []; for (let j = 0; j <= 6; j++) { const t = j / 6, s = 1 - (2 * t - 1) ** 2; L.push([p[0] + (q[0] - p[0]) * t, p[1] + a - (a - b) * s, p[2] + (q[2] - p[2]) * t]); } m.path(L, .022, iron, S.paint, 4); } } };
  // boards laid across the walk, with open joints
  const boards = (m, g, u, v, w, d, y, turn) => { const q = (a, b) => g(u + a * w / 2, y, v + b * d / 2); m.quad(q(-1, 1), q(1, 1), q(1, -1), q(-1, -1), deck, S.wood, .95, turn ? [0, 0, w, 0, w, d, 0, d] : [0, 0, 0, w, d, w, d, 0]); };
  // t runs downstream-to-upstream along the bank, v inland
  const B = frame(-1708.9, 879.1, Math.atan2(-189.9, 146.8));

  add('river-walk', m => {
    // forty-five metres of boarded path under steel portal frames
    const w = sub(B, 37.5, 25.5, Math.atan2(23, 45)), L = 50.6; box(m, w, 0, 0, 0, L + 5, .18, 3, deck, S.wood); box(m, w, -L / 2 - 6, 0, 1, 9, .18, 8, deck, S.wood); box(m, w, L / 2 + 6, 0, -1, 9, .18, 8, deck, S.wood); boards(m, w, 0, 0, L + 5, 3, .19); boards(m, w, -L / 2 - 6, 1, 9, 8, .195, 1); boards(m, w, L / 2 + 6, -1, 9, 8, .195, 1);
    for (let i = 0, n = 15; i <= n; i++) { const u = -L / 2 + i * L / n; for (const e of [-1, 1]) for (const d of [-.17, .17]) box(m, w, u + d, 0, e * 1.72, .13, 3.25, .3, rust, S.paint); for (const d of [-.17, .17]) box(m, w, u + d, 3.0, 0, .13, .32, 3.74, rust, S.paint); if (i < n && i % 3 !== 2) for (let k = 0; k < 11; k++) box(m, w, u + L / n / 2, 3.12, -1.35 + k * .27, L / n, .1, .07, rust, S.wood); }
    // marble reliefs beside the walk
    for (let i = 0; i < 8; i++) { const e = i % 2 ? 1 : -1, g = sub(w, -20.4 + i * 5.9, e * 2.5, (hash(i, 3) - .5) * .16), W = 5.2; box(m, g, 0, 0, 0, W, 2.05, .3, marble, S.stone);
      for (const e2 of [-1, 1]) { const q = (a, y) => g(a * e2, y, e2 * .156); m.quad(q(-W / 2 + .1, .1), q(W / 2 - .1, .1), q(W / 2 - .1, 1.95), q(-W / 2 + .1, 1.95), marble, S.stone, .95, [i * 9, 0, i * 9 + W, 0, i * 9 + W, 2, i * 9, 2]); } }
    // rough tables and benches on the boards at the end
    for (let i = 0; i < 4; i++) { const g = sub(w, L / 2 + 3.6 + (i % 2) * 4.2, -3.2 + (i >> 1) * 4.2, .1); box(m, g, 0, .86, 0, 1.9, .07, .75, timber, S.wood); for (const e of [-1, 1]) { box(m, g, 0, .58, e * .78, 1.9, .06, .3, timber, S.wood); for (const q of [-.7, .7]) { m.tube(g(q, .18, e * .8), g(q, .88, e * .25), .045, timber, S.wood, 4); } } for (const q of [-.7, .7]) m.tube(g(q, .55, -.8), g(q, .55, .8), .04, timber, S.wood, 4); }

    // stone screens standing one behind the other beside the path, key-pattern border, two lattice windows, a carved text between
    for (let i = 0; i < 8; i++) { const g = sub(B, 100 + i * 5.2, 53.5, .62), W = 3.9, H = 2.95, D = .55, c = lin('#cfd0cc'); for (const u of [-W / 2 + .3, W / 2 - .3]) box(m, g, u, 0, 0, .6, H, D, c, S.stone); box(m, g, 0, H - .5, 0, W, .5, D, c, S.stone); box(m, g, 0, 0, 0, W, .28, D, c, S.stone); box(m, g, 0, .28, 0, 1.2, H - .78, D - .12, c, S.stone);
      for (const q of [-1, 1]) { const x = q * .98; for (const k of [-.3, -.1, .1, .3]) box(m, g, x + k, .28, 0, .035, H - .78, .07, iron, S.paint); for (let k = 0; k < 8; k++) box(m, g, x + ((k % 3) - 1) * .1, .42 + k * .3, 0, k % 2 ? .4 : .72, .035, .07, iron, S.paint); }
      for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const p = .33 + k * .4; for (const [du, dy, ww, hh] of [[0, 0, .34, .035], [-.15, 0, .035, .3], [.03, .3, .26, .035], [.15, .1, .035, .2], [.03, .1, .2, .035]]) { box(m, g, -W / 2 + .3 + du, p + dy, s * (D / 2 + .01), ww, hh, .03, lin('#a7a8a4'), S.matte); box(m, g, W / 2 - .3 + du, p + dy, s * (D / 2 + .01), ww, hh, .03, lin('#a7a8a4'), S.matte); } }
      const q = g(0, 1.45, D / 2 - .02); sign(['鸢都风物', '潍水文脉', '风筝故里', '杨柳春风', '板桥清风', '清明放鸢', '工匠之乡', '白浪绿洲'][i], q[0], 1.45, q[2], .3, -g.a, '#5b5c59', { vertical: 1, flat: 1 }); }
  }, { cap: 30000 });

  add('river-deck', m => {
    // deck over the shallows with a curved walk that shuts off a lily pond
    const y = .12, D = [133, 157, -11.5]; box(m, B, 145, -.2, D[2] / 2 + .8, 24, y + .2, 13.2, deck, S.wood); boards(m, B, 145, D[2] / 2 + .8, 24, 13.2, y + .01, 1); for (let u = 134; u < 157; u += 5.5) for (const v of [-11, -5]) { const p = B(u, 0, v); m.cyl(p[0], -3.4, p[2], .18, .18, 3.3, 6, S.wood, post); }
    const arc = o => Array.from({ length: 25 }, (_, i) => { const t = i / 24, a = t * Math.PI; return B(156 + t * 58 + Math.sin(a) * o * .1, y, -10 * (1 - t) - Math.sin(a) * (9 + o) - (1 - t) * o * .4 - .2); }), a = arc(0), b = arc(2.6); m.band(a, b, deck, S.wood, .26); { let l = 0; for (let i = 0; i < 24; i++) { const h = Math.hypot(a[i + 1][0] - a[i][0], a[i + 1][2] - a[i][2]), e = q => [q[0], q[1] + .02, q[2]]; m.quad(e(a[i]), e(a[i + 1]), e(b[i + 1]), e(b[i]), deck, S.wood, .95, [0, l, 0, l + h, 2.6, l + h, 2.6, l]); m.quad(e(b[i]), e(b[i + 1]), e(a[i + 1]), e(a[i]), deck, S.wood, .95, [2.6, l, 2.6, l + h, 0, l + h, 0, l]); l += h; } } for (let i = 1; i < 24; i += 3) for (const q of [a[i], b[i]]) m.cyl(q[0], -3.4, q[2], .16, .16, 3.4, 6, S.wood, post);
    chain(m, a.filter((_, i) => i % 2 === 0)); chain(m, b.filter((_, i) => i % 2 === 0)); chain(m, [133, 136.4, 139.8, 143.2, 146.6, 150, 153].map(u => B(u, y, -10.9))); chain(m, [-10.9, -7.5, -4, -.6].map(v => B(133.2, y, v)));
    for (let i = 0; i < 150; i++) { const t = .1 + hash(i, 1) * .84, s = .12 + hash(i, 2) * .72, p = B(158 + t * 54, 0, -(10 * (1 - t) + Math.sin(t * Math.PI) * 9) * s), r = .18 + hash(i, 3) * .26; m.cyl(p[0], -2.57, p[2], r, r, .03, 8, S.matte, lin(['#5c8f4c', '#4a7f43', '#79a457'][i % 3])); if (i % 11 === 0) m.ball(p[0], -2.35, p[2], .15, lin('#e9b7c6'), S.paint, 6, 4); }
    for (let i = 0; i < 260; i++) { const t = hash(i, 11), p = B(158 + t * 54, 0, -.5 - hash(i, 12) * 1.7), h = 2.6 + hash(i, 13) * 1.6, l = (hash(i, 14) - .5) * .9; m.tube([p[0], -2.6, p[2]], [p[0] + l, -2.6 + h, p[2] + l * .6], .022, lin(i % 4 ? '#6f8a42' : '#97a05a'), S.matte, 3, .006); }
    // curved pergola on square timber posts
    for (let i = 0; i <= 34; i++) { const t = i / 34, an = -1.1 + t * 2.2, R = 15, c = B(145 + Math.sin(an) * R, 0, 14.5 - Math.cos(an) * R + 1.6), g = frame(c[0], c[2], B.a + an); box(m, g, 0, 2.86, 0, .1, .16, 3.4, timber, S.wood); if (i % 7 === 0) for (const v of [-1.1, 1.1]) box(m, g, 0, 0, v, .26, 2.7, .26, timber, S.wood); }
    for (const r of [13.9, 16.1]) { const P = []; for (let i = 0; i <= 20; i++) { const an = -1.1 + i / 20 * 2.2; P.push(B(145 + Math.sin(an) * r, 2.76, 14.5 - Math.cos(an) * r + 1.6)); } m.path(P, .11, timber, S.wood, 4); }

    // timber-edged beds with a dwarf pine, on the paved terrace
    const T = sub(B, 232, 9, 0); { const p = T(0, 0, 0); m.box(p[0], 0, p[2], 34, .06, 15, B.a, S.stone, lin('#b5b0a6')); }
    for (const [u, v, w, d] of [[-10, -3.4, 10, 3.2], [3, -3.4, 9, 3.2], [13, -2, 5, 5]]) { box(m, T, u, 0, v, w, .55, d, rust, S.wood); box(m, T, u, .5, v, w - .3, .1, d - .3, lin('#6f8a45'), S.matte); const p = T(u, 0, v); m.path([[p[0], .5, p[2]], [p[0] + .25, 1.1, p[2]], [p[0] - .1, 1.8, p[2] + .1], [p[0] + .1, 2.4, p[2]]], .09, lin('#5a4636'), S.wood, 5); for (let k = 0; k < 7; k++) { const h = 1.15 + k * .23, r = 1.15 - k * .12, an = k * 2.1; m.ball(p[0] + Math.cos(an) * r * .55, h, p[2] + Math.sin(an) * r * .55, r * .62, lin(k % 2 ? '#2f4a2c' : '#385632'), S.hedge, 8, 5, .34); } }
    chain(m, [-15, -11.5, -8, -4.5, -1, 2.5, 6, 9.5, 13].map(u => T(u, .06, -7.2)));
    for (const [u, v] of [[-13, 3], [-4, 4.5], [6, 3.6]]) { box(m, T, u, .06, v, 1.25, .025, 1, lin('#5b5f5c'), S.stone); box(m, T, u, .075, v, 1.05, .025, .8, lin('#c6c4bc'), S.stone); const q = T(u, 0, v); m.ball(q[0], .1, q[2], .24, plate, S.matte, 8, 4, .06); m.ball(q[0] + .22, .1, q[2] - .1, .11, plate, S.matte, 6, 4, .08); }
  }, { cap: 26000 });

  add('river-pavilions', m => {
    const tile = lin('#4d5752'), red = lin('#7a4a34');
    // six posts, up-turned eaves, bench round the inside, table with stools
    { const c = B(236, 0, 35), r = 2.7, a0 = .3, P = k => [Math.cos(a0 + k * 1.0472), Math.sin(a0 + k * 1.0472)]; m.cyl(c[0], 0, c[2], r + 1, r + 1, .35, 6, S.stone, stone, { capCol: lin('#bdb8ad'), rot: a0 }); for (let k = 0; k < 6; k++) { const [x, z] = P(k), [X, Z] = P(k + 1), A = [c[0] + x * r, .35, c[2] + z * r], E = [c[0] + X * r, .35, c[2] + Z * r]; m.cyl(A[0], .35, A[2], .14, .13, 2.9, 8, S.paint, red); m.tube([A[0], 3.1, A[2]], [E[0], 3.1, E[2]], .1, red, S.wood, 4); m.tube([A[0], 2.75, A[2]], [E[0], 2.75, E[2]], .05, red, S.wood, 4); for (let j = 1; j < 8; j++) m.tube([A[0] + (E[0] - A[0]) * j / 8, 2.75, A[2] + (E[2] - A[2]) * j / 8], [A[0] + (E[0] - A[0]) * j / 8, 3.1, A[2] + (E[2] - A[2]) * j / 8], .025, red, S.wood, 3); if (k !== 1) m.tube([A[0], .8, A[2]], [E[0], .8, E[2]], .13, red, S.wood, 4);
        const n = 6, q = (s, t) => { const R = (r + 1.25) * (1 - t) + .12 * t, e = Math.abs(2 * s - 1), y = 3.1 + 1.95 * (.35 * t + .65 * t * t) + (1 - t) ** 3 * .75 * e ** 4, xx = x + (X - x) * s, zz = z + (Z - z) * s; return [c[0] + xx * R, y, c[2] + zz * R]; }; m.grid(8, n, (s, t) => q(1 - s, t), tile, S.tile, { us: 4, vs: 4.2, seed: .3 }); m.path([0, .2, .4, .6, .8, 1].map(t => { const p = q(0, t); return [p[0], p[1] + .06, p[2]]; }), .09, lin('#3f4643'), S.matte, 5); m.tri3(q(0, 0), q(1, 0), [c[0], 3.15, c[2]], red, S.wood); }
      m.cyl(c[0], 5, c[2], .24, .1, .7, 8, S.matte, lin('#3f4643')); m.cyl(c[0], .35, c[2], .5, .55, .72, 10, S.stone, stone); for (let k = 0; k < 4; k++) m.cyl(c[0] + Math.cos(k * 1.571) * 1.05, .35, c[2] + Math.sin(k * 1.571) * 1.05, .2, .2, .42, 8, S.stone, stone); }
    // twin shelter: brick piers under two shingled pyramids
    const g = sub(B, 262, 26, .3); box(m, g, 0, 0, 0, 12.6, .16, 6.8, lin('#b1a99c'), S.stone); for (const e of [-1, 1]) { for (const u of [-2.2, 2.2]) for (const v of [-2.2, 2.2]) { box(m, g, e * 3 + u, .16, v, .5, 2.5, .5, lin('#7d4f3d'), S.brick, { seed: .95 }); } const c = g(e * 3, 0, 0); m.roofCN(c[0], c[2], 5, 5, 2.66, 1.7, { ang: g.a, tg: 1, over: .7, curl: .05, c: lin('#8d6a57'), ridge: lin('#7a5a49'), n: 4, m: 3 }); }
  }, { cap: 12000 });

  // the winged craftsman, bronze, on a rough granite block over two dark steps
  add('winged-statue', m => {
    const f = frame(-1511, 455, 2.55), P = (u, y, v = 0) => f(u, y, v); box(m, f, 0, 0, 0, 5, .35, 5, lin('#2f3032'), S.gloss); box(m, f, 0, .35, 0, 4.2, .3, 4.2, lin('#2f3032'), S.gloss); box(m, f, 0, .65, 0, 2.3, 2.1, 2, lin('#c8baa6'), S.rock); box(m, f, 0, 2.75, 0, 2.2, .5, 1.95, lin('#cfc2af'), S.stone);
    m.path([P(0, 3.2, 0), P(-.1, 4.3, .05), P(.1, 5.5, 0), P(.35, 6.6, 0), P(.45, 7.5, .05)], t => .62 - .22 * t, bronze, S.gloss, 9); for (let k = 0; k < 9; k++) { const a = k * .7; m.path([P(Math.cos(a) * .72, 3.25, Math.sin(a) * .62), P(Math.cos(a) * .5, 4.4, Math.sin(a) * .5), P(.1 + Math.cos(a) * .4, 5.6, Math.sin(a) * .38), P(.35 + Math.cos(a) * .3, 6.7, Math.sin(a) * .28)], .12, bronze, S.gloss, 5); }
    { const h = P(.55, 7.95, .1); m.ball(h[0], h[1], h[2], .34, bronze, S.gloss, 10, 8, 1.2); m.ball(h[0], h[1] + .38, h[2], .16, bronze, S.gloss, 6, 5); m.tube(P(.5, 8.1, .1), P(.1, 8.75, .1), .05, bronze, S.gloss, 4); }
    m.path([P(.7, 7.1), P(1.5, 7.3, .2), P(2.1, 7.1, .3), P(2.3, 6.8, .3)], t => .26 - .08 * t, bronze, S.gloss, 7); m.path([P(.2, 7.1), P(-.8, 7.6), P(-1.7, 8.2), P(-2.3, 8.9)], t => .34 - .16 * t, bronze, S.gloss, 7);
    for (let i = 0; i < 9; i++) { const t = i / 8, s = [-.6 - t * 2, 7.3 + t * 1.9], a = 2.95 - t * .55, L = 1.9 + Math.sin(t * 3) * 1.1, w = .3; const d = [Math.cos(a), Math.sin(a)], n = [-d[1], d[0]], e = [s[0] + d[0] * L, s[1] + d[1] * L]; m.tube(P(...s, i * .03), P(...e, i * .06), .04, bronze, S.paint, 4); for (let k = 1; k < 5; k++) if ((k + i) % 2) { const q0 = L * k / 5, q1 = L * (k + 1) / 5, c = (q, o) => P(s[0] + d[0] * q + n[0] * o, s[1] + d[1] * q + n[1] * o, i * .05); m.quad(c(q0, 0), c(q1, 0), c(q1, -w * 1.4), c(q0, -w * 1.4), bronze, S.gloss); m.quad(c(q0, -w * 1.4), c(q1, -w * 1.4), c(q1, 0), c(q0, 0), bronze, S.gloss); } }
    for (const [u, y] of [[-1, 5.2], [-1.3, 4.6]]) { m.tri3(P(-.2, y + .5), P(u, y - .5), P(u + .5, y - .7), bronze, S.gloss); m.tri3(P(u + .5, y - .7), P(u, y - .5), P(-.2, y + .5), bronze, S.gloss); }
    const q = f(0, 3.0, 1); sign('鲁班', q[0], 2.98, q[2], .32, -f.a, '#5b4a3a', { flat: 1 });
  }, { cap: 9000 });
}
