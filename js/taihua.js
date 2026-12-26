// Towers of the Taihua quarter behind the victory monument, from a photograph of November 2019: the Moore apartments with their open
// steel core, the round-cornered glass block of Taihua Centre, and the brown Shuiyin apartment towers. Outlines from OpenStreetMap,
// heights from their angles in the photograph.
import { S, lin, hash } from './mesher.js';
import { frame, box, edges } from './center.js';

const PI = Math.PI;
// ring with rounded corners
function rounded(R, r, n = 5) {
  const o = []; R.forEach((p, i) => { const a = R[(i + R.length - 1) % R.length], b = R[(i + 1) % R.length], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], U = Math.hypot(...u), V = Math.hypot(...v), s = [p[0] + u[0] / U * r, p[1] + u[1] / U * r], e = [p[0] + v[0] / V * r, p[1] + v[1] / V * r]; for (let k = 0; k <= n; k++) { const t = k / n; o.push([0, 1].map(j => (1 - t) ** 2 * s[j] + 2 * t * (1 - t) * p[j] + t * t * e[j])); } }); return o;
}

export function taihua({ add, sign }) {
  // ---------------------------------------------------------------- Moore apartments: glass between pale piers, a brown band every third floor
  add('moore', m => {
    const gl = lin('#8fa39c'), pier = lin('#c0ae92'), br = lin('#54433a'), dk = lin('#2c2320'), O = { seed: .95 };
    const N = [[-1782.6, -622.6], [-1789.5, -596.1], [-1772.3, -590], [-1762.7, -617.4]], P = [[-1788.2, -587.6], [-1793.1, -564.7], [-1751.5, -560.6], [-1752.9, -582.3], [-1772.3, -585.2]];
    for (const [R, H, step] of [[N, 104, 3.3], [P, 99, 3.6]]) {
      m.extrude(R, 0, 7, S.curtain, lin('#5d6f70'), O); m.extrude(R, 7, H, S.curtain, gl, { ...O, roofCol: lin('#8d8a82'), roof: S.flat, parapet: .8 });
      edges(R, (f, L) => { const n = Math.max(1, Math.round(L / step)); for (let i = 0; i <= n; i++) box(m, f, -L / 2 + L * i / n, 0, .18, .62, H - (i === 0 || i === n ? 0 : 7), .62, pier, S.matte); for (let i = 0; i < n; i++) box(m, f, -L / 2 + L * (i + .5) / n, 7, .1, .16, H - 16, .24, br, S.paint); for (let y = 7; y < H - 6; y += 9.6) box(m, f, 0, y, .14, L, .85, .34, br, S.matte); for (let y = 10.2; y < H - 8; y += 3.2) box(m, f, 0, y, .06, L, .14, .16, lin('#7d7a70'), S.paint); box(m, f, 0, H - .7, .2, L + .5, .7, .7, pier, S.matte); }, 4);
    }
    // the core between the two blocks, never clad: dark shaft, floors and rusty lattice
    m.extrude([[-1786, -595], [-1785.2, -586.6], [-1770, -584.4], [-1769, -590.5]], 0, 101, S.matte, dk); for (const s of [0, 1]) { const f = s ? frame(-1763.5, -585.8, -PI / 2 + .3) : frame(-1788, -591.8, PI / 2 + .1); for (let y = 0; y < 100; y += 3.2) { box(m, f, 0, y, .1, 6.4, .25, 1.4, lin('#5b4a40'), S.matte); m.tube(f(-3, y, .8), f(3, y + 3.2, .8), .07, lin('#6b4a38'), S.paint, 4); } for (const u of [-3, 0, 3]) box(m, f, u, 0, .8, .2, 104, .2, lin('#6b4a38'), S.paint); }
    // roof: sign frame along the north block, open beams on the south block, lattice mast
    { const f = frame(-1786.2, -609.4, PI / 2 + .254), st = lin('#4c4540'); for (let i = 0; i <= 9; i++) m.tube(f(-13 + i * 2.9, 104, -.5), f(-13 + i * 2.9, 109.5, -.5), .08, st, S.paint, 4); for (const y of [104.6, 107, 109.4]) m.tube(f(-13, y, -.5), f(13, y, -.5), .08, st, S.paint, 4); sign('摩尔公寓', ...f(-4, 107.1, -.3), 4, -f.a, '#d98a2a', { flat: 1 }); sign('热线 8900', ...f(8.6, 106.4, -.3), 1.5, -f.a, '#c0402c', { flat: 1 }); }
    for (const [x, z] of [[-1789, -585], [-1781, -584], [-1773, -583]]) { box(m, frame(x, z, .1), 0, 99, 0, .8, 5, .8, pier, S.matte); } m.box(-1781, 103.4, -584, 17, .7, .8, .1, S.matte, pier); m.tube([-1784, 100, -589], [-1784, 111, -589], .3, lin('#5b4a40'), S.paint, 4, .15);
  });

  // ---------------------------------------------------------------- Taihua Centre: blue glass, round corners, thin white mullions
  add('taihua-centre', m => {
    const R = rounded([[-1623, -399.2], [-1588, -398.8], [-1588, -348.6], [-1623, -348.5]], 8), H = 104, g = lin('#5f86a8');
    m.extrude(R, 0, 6, S.curtain, lin('#3f5668'), { seed: .95 }); m.extrude(R, 6, H, S.curtain, g, { seed: .95, roofCol: lin('#8b8f90'), roof: S.flat, parapet: 1.4 });
    edges(R, (f, L) => { const n = Math.max(1, Math.round(L / 2.4)); for (let i = 0; i < n; i++) box(m, f, -L / 2 + L * (i + .5) / n, 6, .1, .13, H - 6, .26, lin('#d3dade'), S.paint); }, 1.2); m.extrude(R, H, H + .5, S.paint, lin('#c9d0d4'), { roof: null }); m.extrude(R, 5.6, 6.3, S.paint, lin('#c9d0d4'), { roof: null });
    m.box(-1570.8, 0, -387.5, 34.4, 22, 23, 0, S.curtain, lin('#5b7488'), { seed: .95, roofCol: lin('#8b8f90') }); m.box(-1605, H, -374, 14, 5, 24, 0, S.shutter, lin('#9ba0a2'), { roofCol: lin('#80848a') });
    { const f = frame(-1623.2, -374, PI / 2); m.cyl(...f(-11.5, H - 9.4, .35), .01, .01, .01, 4, S.paint, g); for (let i = 0; i < 4; i++) box(m, f, -10.6, H - 8.6 + i * 1.25, .4, 2.6 - (i & 1) * .5, .75, .2, lin('#c4242a'), S.paint); sign('泰华中心', ...f(1.8, H - 6.6, .45), 4.2, -f.a, '#c4242a', { flat: 1 }); }
    { const f = frame(-1605.5, -348.4, 0); sign('泰华中心', ...f(0, H - 6.6, .45), 4.2, 0, '#c4242a', { flat: 1 }); }
  });

  // ---------------------------------------------------------------- Shuiyin apartments C, D, E: brown piers, blue glass, a crown of leaning blades
  add('shuiyin', m => {
    const bn = lin('#6b625d'), dk = lin('#4a4441'), gl = lin('#6484a4');
    for (const [R, H] of [[[[-1652.6, -385.1], [-1651.6, -358.5], [-1711.3, -358.2], [-1711.3, -383.8]], 92], [[[-1682, -289], [-1679, -284.6], [-1678.7, -263.3], [-1682.4, -258.9], [-1707.2, -258.2], [-1711.3, -262.1], [-1711.3, -286.5], [-1707.2, -289.1]], 88], [[[-1683, -238.8], [-1680.4, -234.2], [-1679.4, -212.9], [-1683, -208.5], [-1707.9, -207.9], [-1712.3, -211.9], [-1712.2, -236.1], [-1707.7, -238.9]], 88]]) {
      m.extrude(R, 0, 9, S.curtain, lin('#4c5a66'), { seed: .95 }); m.extrude(R, 9, H, S.curtain, gl, { seed: .95, roofCol: lin('#7d7a75'), roof: S.flat, parapet: 1.2 }); const xs = R.map(p => p[0]), zs = R.map(p => p[1]), X = (Math.min(...xs) + Math.max(...xs)) / 2, Z = (Math.min(...zs) + Math.max(...zs)) / 2, W = Math.max(...xs) - Math.min(...xs), D = Math.max(...zs) - Math.min(...zs);
      edges(R, (f, L) => { const n = Math.max(1, Math.round(L / 4.1)); for (let i = 0; i <= n; i++) box(m, f, -L / 2 + L * i / n, 0, .2, i === 0 || i === n ? 1.9 : 1.15, H + .6, .7, i % 3 === 1 ? dk : bn, S.matte); for (let i = 0; i < n; i++) box(m, f, -L / 2 + L * (i + .5) / n, 9, .1, .14, H - 9, .2, lin('#c4c6c6'), S.paint); for (let y = 9; y < H; y += 3) box(m, f, 0, y, .05, L, .42, .16, bn, S.matte); box(m, f, 0, H - .5, .2, L + .4, 1.4, .8, bn, S.matte); }, 3);
      for (const k of W > 45 ? [-1, 1] : [0]) { const x = X + k * W / 4; for (const s of [-1, 1]) { m.box(x + s * 2.6, 9, Z, .9, H - 8, D + 1.4, 0, S.matte, dk); for (const z of [-1, 1]) m.box(x + s * 2.6, H, Z + z * D * .36, .9, s > 0 ? 9.5 : 7, D * .3, 0, S.matte, dk); for (const z of [-1, 1]) m.tube([x + s * 2.6, H + (s > 0 ? 9 : 6.6), Z + z * D / 2], [x + s * 11.5, H + 1.4, Z + z * D / 2], .38, bn, S.matte, 4); } m.box(x, H, Z, 5, 5.4, D * .6, 0, S.matte, bn); }
    }
  });
}
