// Footbridges over the main streets: steel deck between blue or grey panels, a pier on the median, stairs as mapped, each with its name.
import { S, lin, hash } from './mesher.js';

const T = 5.7, R = 1.62, WH = lin('#dfe3e4'), UND = lin('#8e9496'), FL = lin('#6f6a67'), COL = lin('#c4c8c9'), STEP = lin('#a5a39d'), PANEL = ['#2c6da8', '#2c6da8', '#b9c0c4', '#3a7f8f'].map(lin);

export function footbridges(net, { add, sign }) {
  net.filter(r => r[0] === 'fbridge').forEach((r, id) => {
    const pt = a => { const o = []; for (let i = 0; i + 1 < a.length; i += 2) o.push([a[i] / 10, a[i + 1] / 10]); return o; }, [, name, D, piers, st] = r, P = pt(D), stairs = st.map(pt), k = Math.floor(hash(P[0][0], P[0][1]) * 4), pan = PANEL[k];
    add('footbridge' + id, m => {
      const seg = []; let L = 0; for (let i = 0; i + 1 < P.length; i++) { const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], l = Math.hypot(dx, dz); seg.push({ a: P[i], u: [dx / l, dz / l], l, s: L }); L += l; }
      const at = s => { const g = seg.find(q => s <= q.s + q.l + 1e-6) || seg[seg.length - 1], t = s - g.s; return { p: [g.a[0] + g.u[0] * t, g.a[1] + g.u[1] * t], u: g.u }; };
      // rail with posts between two points in space, seen from both sides
      const rail = (a, b, h = 1.12) => { const l = Math.hypot(b[0] - a[0], b[2] - a[2]), up = (p, y) => [p[0], p[1] + y, p[2]], uv = [0, 0, l, 0, l, 1, 0, 1]; m.quad(up(a, .06), up(b, .06), up(b, h), up(a, h), WH, S.rail, .5, uv); m.quad(up(b, .06), up(a, .06), up(a, h), up(b, h), WH, S.rail, .5, uv); m.tube(up(a, h), up(b, h), .045, WH, S.paint, 5); };
      const slab = (a, b, w, y0, y1, c, s = S.paint) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); m.box((a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2, l, y1 - y0, w, Math.atan2(dz, dx), s, c); };
      seg.forEach((g, i) => {
        const e0 = i ? 0 : -1.15, e1 = i === seg.length - 1 ? 1.15 : 0, a = [g.a[0] + g.u[0] * e0, g.a[1] + g.u[1] * e0], b = [g.a[0] + g.u[0] * (g.l + e1), g.a[1] + g.u[1] * (g.l + e1)], n = [-g.u[1], g.u[0]]; slab(a, b, R * 2, T - .7, T, UND, S.matte); slab(a, b, R * 2 - .1, T, T + .03, FL, S.asphalt);
        const s0 = i ? 0 : 1.75, s1 = i === seg.length - 1 ? g.l - 1.75 : g.l; if (s1 > s0) for (const e of [-1, 1]) { const q = s => [g.a[0] + g.u[0] * s + n[0] * e * (R + .06), g.a[1] + g.u[1] * s + n[1] * e * (R + .06)], A = q(s0), B = q(s1); slab(A, B, .1, T - .86, T + .3, pan); for (const y of [T - .9, T + .28]) slab(A, B, .16, y, y + .07, WH); rail([A[0], T + .3, A[1]], [B[0], T + .3, B[1]], .85); }
      });
      for (const [q, w] of [[0, -1], [L, 1]]) {      // landing at either end: columns, rails where no stair leaves
        const { p, u } = at(q), n = [-u[1], u[0]], F = (a, b) => [p[0] + u[0] * a * w + n[0] * b, p[1] + u[1] * a * w + n[1] * b], S0 = stairs.filter(s => Math.hypot(s[0][0] - p[0], s[0][1] - p[1]) < 1.8).map(s => { const dx = s[1][0] - s[0][0], dz = s[1][1] - s[0][1], l = Math.hypot(dx, dz); return [(dx * u[0] + dz * u[1]) / l * w, (dx * n[0] + dz * n[1]) / l]; }); if (!S0.length) continue;
        for (const e of [-1, 1]) { const c = F(.7, e * 1.15); m.cyl(c[0], 0, c[1], .24, .24, T - .7, 12, S.paint, COL); m.cyl(c[0], 0, c[1], .36, .3, .5, 12, S.matte, UND); }
        const open = f => S0.some(f), E = (a, b) => { const A = F(...a), B = F(...b); rail([A[0], T, A[1]], [B[0], T, B[1]]); }; if (!open(s => s[0] > .75)) E([1.12, -R], [1.12, R]); for (const e of [-1, 1]) { if (!open(s => s[1] * e > .5)) E([-1.75, e * R], [1.12, e * R]); else { E([-1.75, e * R], [-1.12, e * R]); } }
      }
      for (const s of piers) { const { p, u } = at(s / 10), a = Math.atan2(u[1], u[0]); m.cyl(p[0], 0, p[1], .42, .42, T - 1.2, 16, S.paint, COL); m.cyl(p[0], 0, p[1], .62, .62, .9, 16, S.matte, lin('#d8c23a')); m.box(p[0], T - 1.25, p[1], .9, .55, 2.9, a, S.paint, COL); }
      for (const s of stairs) {      // two flights with a landing between
        const Q = []; let l = 0; for (let i = 0; i + 1 < s.length; i++) { const dx = s[i + 1][0] - s[i][0], dz = s[i + 1][1] - s[i][1], d = Math.hypot(dx, dz); if (d > .01) { Q.push({ a: s[i], u: [dx / d, dz / d], l: d, s: l }); l += d; } }
        const on = t => { const g = Q.find(q => t <= q.s + q.l + 1e-6) || Q[Q.length - 1], d = t - g.s; return [g.a[0] + g.u[0] * d, g.a[1] + g.u[1] * d, g.u]; }, t0 = R, g = l - t0, w = 1.15, N = 18, m0 = .46, m1 = .56, H = f => f < m0 ? T - f / m0 * T / 2 : f < m1 ? T / 2 : T / 2 * (1 - (f - m1) / (1 - m1));
        for (const [f0, f1] of [[0, m0], [m1, 1]]) for (let i = 0; i < N; i++) { const f = f0 + (f1 - f0) * (i + .5) / N, [x, z, u] = on(t0 + g * f), h = H(f0 + (f1 - f0) * i / N) - T / 2 / N; m.box(x, Math.max(0, h - .3), z, g * (f1 - f0) / N + .05, h - Math.max(0, h - .3), w * 2, Math.atan2(u[1], u[0]), S.matte, STEP); }
        { const [x, z, u] = on(t0 + g * (m0 + m1) / 2); m.box(x, T / 2 - .3, z, g * (m1 - m0) + .2, .3, w * 2, Math.atan2(u[1], u[0]), S.matte, STEP); for (const e of [-1, 1]) m.cyl(x - u[1] * e * .85, 0, z + u[0] * e * .85, .17, .17, T / 2 - .3, 10, S.paint, COL); }
        const F = [0, m0, m1, 1]; for (const q of Q.slice(1)) F.push((q.s - t0) / g); F.sort((a, b) => a - b); for (let i = 0; i + 1 < F.length; i++) { const A = on(t0 + g * F[i]), B = on(t0 + g * F[i + 1]), ya = H(F[i]), yb = H(F[i + 1]); for (const e of [-1, 1]) { const o = (p, y) => [p[0] - B[2][1] * e * w, y, p[1] + B[2][0] * e * w], a = o(A, ya), b = o(B, yb), lo = y => Math.max(0, y - .5), L2 = Math.hypot(b[0] - a[0], b[2] - a[2]), uv = [0, 0, L2, 0, L2, 1, 0, 1]; for (const [c, d, yc, yd] of [[a, b, ya, yb], [b, a, yb, ya]]) m.quad([c[0], lo(yc), c[2]], [d[0], lo(yd), d[2]], [d[0], yd + .16, d[2]], [c[0], yc + .16, c[2]], pan, S.paint, .5, uv); rail([a[0], ya + .1, a[2]], [b[0], yb + .1, b[2]], 1); } }
      }
    }, { cap: 16000 });
    if (name) { const c = P.length === 2 ? [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2] : P[P.length >> 1], a = Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]); for (const e of [0, Math.PI]) { const b = a + e; sign(name, c[0] - Math.sin(b) * (R + .13), T - .28, c[1] + Math.cos(b) * (R + .13), .72, -b, k === 2 ? '#c22a20' : '#f4f6f6', { flat: 1, gap: 1.3 }); } }
  });
}
