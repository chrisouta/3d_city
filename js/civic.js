// Public buildings measured in photographs: the long-distance coach station and the maternity hospital.
import { S, lin, wind } from './mesher.js';

const frame = (X, Z, a) => { const C = Math.cos(a), N = Math.sin(a), p = (u, y, v) => [X + u * C - v * N, y, Z + u * N + v * C]; p.a = a; return p; };
export function civic({ add, sign }) {
  const teal = lin('#2f8f8e'), steel = lin('#8f9b9f'), dark = lin('#3a4448'), white = lin('#dfe2e1'), red = '#d2231d', roof = lin('#8f9294');
  const face = (m, f, a, b, y0, y1, c, s, seed = .5, H = y1 - y0) => m.quad(f(b[0], y0, b[1]), f(a[0], y0, a[1]), f(a[0], y1, a[1]), f(b[0], y1, b[1]), c, s, seed, null, H);
  const slab = (m, f, u0, u1, v0, v1, y0, y1, c, s, o = {}) => { const p = f((u0 + u1) / 2, 0, (v0 + v1) / 2); m.box(p[0], y0, p[2], u1 - u0, y1 - y0, v1 - v0, f.a, s, c, o); };

  // Coach station: a 55 m frame of steel fins round an open hall, a round glass stair tower in the corner facing the station square.
  // u runs east along the north front, v south along the road.
  add('coach-station', m => {
    const f = frame(-2692, 1092.2, .486), W = 41, D = 55, H = 55, B = 45.5;
    const ring = [[6, 0], [W, 0], [W, D], [0, D], [0, 6]].map(([u, v]) => { const p = f(u, 0, v); return [p[0], p[2]]; });
    m.extrude(ring, B, H, S.curtain, lin('#4f7378'), { seed: .7, roof: S.flat, roofCol: roof }); m.cap_(wind(ring), [], B, dark, S.matte, .5, true);
    slab(m, f, 0, W, D - 10, D, 0, B, lin('#4f7378'), S.curtain, { seed: .7 }); slab(m, f, W - 10, W, 0, D - 10, 0, B, lin('#4f7378'), S.curtain, { seed: .7 }); slab(m, f, 12, W - 10, 1.4, 3, 15, B, teal, S.curtain, { seed: .7 });
    // floors of the wings, seen through the opening
    for (let y = 17; y < B; y += 3.7) { slab(m, f, W - 10.7, W - 10, 3, D - 10, y, y + 1.5, white, S.paint); slab(m, f, .6, W - 10, D - 10.7, D - 10, y, y + 1.5, white, S.paint); }
    // steel fins on the outside
    const fins = (a, b, y0, y1, n) => { for (let i = 0; i <= n; i++) { const u = a[0] + (b[0] - a[0]) * i / n, v = a[1] + (b[1] - a[1]) * i / n, p = f(u, 0, v); m.box(p[0], y0, p[2], .55, y1 - y0 + (i % 2) * .8, .55, f.a, S.paint, steel); } };
    fins([0, 6], [0, D], B, H + .6, 26); fins([6, 0], [W, 0], B, H + .6, 20); fins([0, 6], [6, 0], B, H + 1.8, 5); fins([0, D - 9.6], [0, D], 0, B, 6); fins([W - 9.6, 0], [W, 0], 0, B, 6); fins([0, D], [W, D], 0, H + .4, 22); fins([W, 0], [W, D], 0, H + .4, 28);
    // glass podium with shops below, the round tower through it
    slab(m, f, 1, W - 1, 1, D - 1, 5.2, 16.5, teal, S.curtain, { seed: .7, roof: S.flat, roofCol: roof }); slab(m, f, .6, W - .6, .6, D - .6, 0, 5.2, lin('#5d6265'), S.retail, { seed: .33 }); slab(m, f, .2, W, .2, D, 5, 5.5, steel, S.paint);
    const c = f(8.2, 0, 8.2); m.cyl(c[0], 5.2, c[2], 7.6, 7.6, 42, 36, S.curtain, teal, { seed: .7, H: 42, capCol: roof }); for (let y = 9; y < 47; y += 3.7) m.cyl(c[0], y, c[2], 7.72, 7.72, .28, 36, S.paint, white, { cap: false }); m.cyl(c[0], 5.2, c[2], 9.6, 9.6, 11.4, 36, S.curtain, teal, { seed: .7, H: 11.4, capCol: roof }); m.cyl(c[0], 16.4, c[2], 9.8, 9.8, .7, 36, S.paint, steel);
    { const p = f(-.25, 0, 31), a = -f.a - Math.PI / 2; sign('潍坊公路客运总站', p[0], 13, p[2], 2.5, a, red, { gap: 1.12, flat: 1 }); const q = f(2.6, 0, 2.6); sign('潍坊公路客运总站', q[0], 32, q[2], 2.6, -f.a - Math.PI * .75, red, { vertical: 1, flat: 1 }); const r = f(24, 0, -.15); sign('潍坊公路客运总站', r[0], 13, r[2], 1.9, Math.PI - f.a, red, { flat: 1 }); }
    // waiting hall and platforms: the long low wing down to the coach yard
    slab(m, f, 0, 17.4, D, 189, 0, 5.4, lin('#6a7073'), S.retail, { seed: .55 }); slab(m, f, 0, 17.4, D, 189, 5.4, 13.5, lin('#6f9296'), S.curtain, { seed: .7, roof: S.metal, roofCol: lin('#a4acae') }); fins([-.1, D + 1], [-.1, 189], 5.6, 13.4, 74); slab(m, f, -3.4, 0, D + 30, D + 62, 5, 5.5, steel, S.paint);
  }, { cap: 16000 });

  // Maternity and child health hospital: a shallow bow of grey bands and ribbon glass, 14 storeys, lower ward block to the west
  add('maternity', m => {
    const f = frame(-2044, 459, .288), P = [], n = 18; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1; P.push([t * 28.5, 9.5 - 6.8 * (1 - t * t) - 13]); } const ring = [...P, [28.5, 11.6], [-28.5, 11.6]].map(([u, v]) => { const p = f(u, 0, v); return [p[0], p[2]]; });
    m.extrude(ring, 0, 53, S.stone, lin('#8d9293'), { roof: S.flat, roofCol: roof, parapet: 1.2 }); for (let k = 0; k < 13; k++) for (let i = 0; i < n; i++) { const y = 6.4 + k * 3.6, a = f(P[i][0], y, P[i][1] - .12), b = f(P[i + 1][0], y, P[i + 1][1] - .12); m.quad([b[0], y, b[2]], a, [a[0], y + 2, a[2]], [b[0], y + 2, b[2]], lin('#54646c'), S.curtain, .7, [i * 3.2 + 3.2, 0, i * 3.2, 0, i * 3.2, 2, i * 3.2 + 3.2, 2], 2); }
    for (let k = 0; k < 13; k++) for (const s of [0, 1]) for (let j = 0; j < 6; j++) { const y = 6.4 + k * 3.6; if (s) face(m, f, [-25 + j * 9, 11.75], [-19 + j * 9, 11.75], y, y + 2, lin('#54646c'), S.curtain, .7, 2); else if (j < 3) { face(m, f, [28.65, 9 - j * 5], [28.65, 5.4 - j * 5], y, y + 2, lin('#54646c'), S.curtain, .7, 2); face(m, f, [-28.65, 5.4 - j * 5], [-28.65, 9 - j * 5], y, y + 2, lin('#54646c'), S.curtain, .7, 2); } }
    sign('潍坊市妇幼保健院', ...f(-3, 56, -9.6), 2.9, Math.PI - f.a, red, { gap: 1.35 }); for (let i = 0; i < 10; i++) m.tube(f(-20 + i * 4, 53, -9.2), f(-20 + i * 4, 56.6, -9.2), .1, dark); m.tube(f(-20, 54.7, -9.2), f(16, 54.7, -9.2), .1, dark);
    slab(m, f, -62, -28, -9, 9, 0, 15.8, lin('#a5a9a8'), S.office, { seed: .8, roof: S.flat, roofCol: roof }); slab(m, f, -30, 30, -12, 0, 0, 4.6, lin('#9a9fa0'), S.retail, { seed: .5, roof: S.flat, roofCol: roof });
  }, { cap: 7000 });
}
