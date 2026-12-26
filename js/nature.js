// Trees, street furniture, farm sheds, power lines.
import * as THREE from 'three';
import { Mesher, S, lin, hash } from './mesher.js';
import { U } from './facade.js';

function treeGeo(near, fine) {
  const P = [], N = [], K = [], I = []; const add = (g, x, y, z, sx, sy, sz, k, j) => { const p = g.attributes.position, b = P.length / 3, idx = g.index; for (let i = 0; i < p.count; i++) { let X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); const l = Math.hypot(X, Y, Z) || 1, q = 1 + (hash(Math.round(X * 50) + j * 7, Math.round(Y * 50) + Math.round(Z * 31)) - .5) * .42 * (k < .5 ? 1 : 0); N.push(X / l, Y / l, Z / l); P.push(x + X * sx * q, y + Y * sy * q, z + Z * sz * q); K.push(k, k < .5 ? .55 + .45 * (Y + 1) / 2 : 1, 0, 0); } if (idx) for (let i = 0; i < idx.count; i++) I.push(b + idx.getX(i)); else for (let i = 0; i < p.count; i++) I.push(b + i); };

  // leaf cards: flat squares that carry a picture of a leafy spray; aT = (bark, light, 6 + u, v)
  const card = (C, n, z, lum, q, c0 = [0, .62, 0]) => { const h = (a, b) => hash(q * 3.7 + a, b) - .5, o = new THREE.Vector3(n[0] + h(1, 2) * 1.5, n[1] + h(3, 4) * 1.5, n[2] + h(5, 6) * 1.5).normalize(), u = new THREE.Vector3(-o.z, .001, o.x).normalize(), w = new THREE.Vector3().crossVectors(o, u), t = h(7, 8) * 6.28, ct = Math.cos(t), st = Math.sin(t), b = P.length / 3, m = [C[0] - c0[0], (C[1] - c0[1]) * 1.15, C[2] - c0[2]], l = Math.hypot(...m) || 1;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const s = (x * ct - y * st) * z, r = (x * st + y * ct) * z; P.push(C[0] + u.x * s + w.x * r, C[1] + u.y * s + w.y * r, C[2] + u.z * s + w.z * r); N.push(m[0] / l * .75 + n[0] * .25, m[1] / l * .75 + n[1] * .25 + .22, m[2] / l * .75 + n[2] * .25); K.push(0, lum, 6 + (x + 1) / 2, (y + 1) / 2); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const around = (c, n, i) => { const Y = 1 - 2 * (c + .5) / n, q = c * 2.39996 + i, R = Math.sqrt(1 - Y * Y); return [Math.cos(q) * R, Y, Math.sin(q) * R]; };
  if (fine) {       // trunk, forked limbs and leafy sprays around nine clumps, for trees you can walk under
    const cyl = (x0, y0, z0, x1, y1, z1, r0, r1, j) => { const g = new THREE.CylinderGeometry(r1, r0, 1, 6, 1, true), L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3((x1 - x0) / L, (y1 - y0) / L, (z1 - z0) / L)); m.compose(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), q, new THREE.Vector3(1, L, 1)); g.applyMatrix4(m); add(g, 0, 0, 0, 1, 1, 1, 1, j); };
    cyl(0, 0, 0, 0, .42, 0, .026, .019, 1); cyl(0, .34, 0, .2, .6, .1, .015, .006, 2); cyl(0, .36, 0, -.18, .62, -.12, .015, .006, 3); cyl(0, .4, 0, .02, .8, -.04, .016, .005, 4); cyl(.09, .455, .045, .1, .7, -.06, .008, .003, 5); cyl(-.08, .475, -.05, -.12, .72, .08, .008, .003, 6);
    [[0, .76, 0, .25, .2], [.2, .62, .1, .2, .16], [-.19, .64, -.11, .21, .17], [.06, .6, -.22, .19, .15], [-.08, .58, .22, .19, .15], [.17, .76, -.12, .17, .14], [-.15, .79, .1, .17, .14], [.02, .9, .02, .16, .11], [0, .56, 0, .24, .14]].forEach(([x, y, z, r, h], i) => {
      const k0 = K.length; add(new THREE.IcosahedronGeometry(1, 0), x * .8, .62 + (y - .62) * .8, z * .8, r * .5, h * .5, r * .5, 0, i + 5); for (let k = k0; k < K.length; k += 4) K[k + 1] = .34;
      const n = 13; for (let c = 0; c < n; c++) { const d = around(c, n, i), e = .62 + .42 * hash(c, i + 40), C = [x + d[0] * r * e, y + d[1] * h * e, z + d[2] * r * e], out = Math.min(1, Math.hypot(C[0], (C[1] - .64) * 1.1, C[2]) / .36); card(C, d, .088 + .045 * hash(c, i + 20), (.50 + .50 * Math.max(0, Math.min(1, (C[1] - .42) / .5))) * (.62 + .38 * out) * (.86 + .28 * hash(c + 3, i)), c + i * 29); } });
  } else if (near) {
    add(new THREE.IcosahedronGeometry(1, 0), 0, .65, 0, .24, .24, .24, 0, 1); for (let k = 1; k < K.length; k += 4) K[k] = .42;
    const n = 22; for (let c = 0; c < n; c++) { const d = around(c, n, 1), e = .66 + .3 * hash(c, 3), C = [d[0] * .34 * e, .66 + d[1] * .3 * e, d[2] * .34 * e]; card(C, d, .15 + .05 * hash(c, 4), (.56 + .46 * (d[1] + 1) / 2) * (.88 + .24 * hash(c, 5)), c); }
    add(new THREE.CylinderGeometry(.7, 1, 2, 5, 1, true), 0, .2, 0, .026, .22, .026, 1, 4);
  } else add(new THREE.OctahedronGeometry(1, 0), 0, .56, 0, .4, .46, .4, 0, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(I); return g;
}

// two leafy sprays drawn once at start: broad leaves on the left, needles on the right
function leafPicture() {
  const Z = 512, cv = document.createElement('canvas'); cv.width = Z * 2; cv.height = Z; const g = cv.getContext('2d'); let q = 0; const r = () => hash(++q, 77);
  g.lineCap = 'round'; for (let k = 0; k < 9; k++) { const a = k * .7 + r() * .4, l = 90 + r() * 110; g.strokeStyle = 'rgb(70,70,70)'; g.lineWidth = 3; g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(a) * l, 256 + Math.sin(a) * l); g.stroke(); }
  for (let k = 0; k < 620; k++) { const a = r() * 6.283, d = Math.pow(r(), .62) * 226, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, L = 10 + r() * 9, W = L * (.46 + r() * .18), v = Math.round(95 + 150 * Math.pow(k / 620, 1.2) * (.6 + .5 * r())); g.save(); g.translate(x, y); g.rotate(a + (r() - .5) * 2.4); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(-L * .2, -W * 1.25, L, 0); g.quadraticCurveTo(-L * .2, W * 1.25, -L, 0); g.fill(); g.strokeStyle = `rgba(${v * .7},${v * .7},${v * .7},.9)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke(); g.restore(); }
  for (let k = 0; k < 74; k++) { const a = r() * 6.283, d = Math.pow(r(), .6) * 165, x = Z + 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, b = a + (r() - .5) * 1.1, l = 60 + r() * 26, v = 80 + k * 1.9 * (.7 + .4 * r()); for (let i = 0; i < 26; i++) { const t = i / 26, X = x + Math.cos(b) * l * (t - .5), Y = y + Math.sin(b) * l * (t - .5), e = b + (i % 2 ? 1 : -1) * .75, n = 19 * (1.1 - t * .6); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 3.1; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(e) * n, Y + Math.sin(e) * n); g.stroke(); } }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; return t;
}
// kinds share one shape: 4 or 8 added to the red of the instance colour marks a conifer or a poplar, and the crown is bent to fit
const BEND = `vT=aT; vNe=0.;
#ifdef USE_INSTANCING_COLOR
{ float kd=floor(instanceColor.x*.25+.001); if(kd>.5&&aT.x<.5){ float y=clamp((position.y-.3)/.72,0.,1.); if(kd<1.5){ float y2=mix(.1,1.02,y), pr=sqrt(max(.10,1.-pow((position.y-.64)/.4,2.))); transformed.y+=y2-(.3+.72*y); transformed.xz*=min(2.6,((1.02-y2)*1.62+.05)/pr); vNe=1.; } else { transformed.y+=mix(.16,1.02,y)-(.3+.72*y); } } }
#endif
`, LEAF = `float leafA(vec4 t, float ne, out float lum){ lum=1.; if(t.z<5.) return 1.; vec2 uv=vec2(t.z-6.,t.w); vec2 c=uv-.5; vec2 dx=dFdx(uv)*512., dy=dFdy(uv)*512.; float lod=.5*log2(max(max(dot(dx,dx),dot(dy,dy)),1.)); vec4 s=texture2D(uLeaf,vec2((clamp(uv.x,.004,.996)+step(.5,ne))*.5,uv.y)); lum=s.r/max(s.a,.04); return mix(s.a*(1.+lod*.14),step(length(c),.40),smoothstep(3.8,6.,lod)); }
`;
// open forecourts: photographs show no trees in front of these entrances (x0, z0, x1, z1)
const CLEAR = [[-1764, -735, -1742, -716], [8110, -5410, 8130, -5380], [8107, -5435, 8127, -5410], [8104, -5462, 8124, -5435], [8082, -5645, 8104, -5588], [8084, -5706, 8098, -5662], [-1452, 352, -1362, 400], [2500, -412, 2562, -372], [-1902, -790, -1862, -735]];
// trees the canopy map misses but photographs show: both sides of the city hall forecourt (x, z, height)
// dense belt on the east bank north of the Rainbow Bridge, as in a photograph from the water; [z, west edge, east edge] of the lawn
const BANK = [[-30, -1748, -1708], [0, -1739, -1691], [20, -1719, -1680], [40, -1704, -1675], [60, -1689, -1661], [80, -1677, -1651], [104, -1663, -1641]], bankTrees = () => { const o = []; for (let z = -28; z < 103; z += 4.6) { let i = 0; while (BANK[i + 1][0] < z) i++; const a = BANK[i], b = BANK[i + 1], t = (z - a[0]) / (b[0] - a[0]), x0 = a[1] + (b[1] - a[1]) * t + 2.5, x1 = a[2] + (b[2] - a[2]) * t - 3; for (let x = x0 + hash(z, 3) * 4; x < x1; x += 7 + hash(x, z) * 4) o.push([Math.round(x * 10) / 10, Math.round((z + hash(z, x) * 3) * 10) / 10, 6 + Math.floor(hash(x, z + 9) * 4), hash(z + 1, x) < .75 ? 0 : 1]); } return o; };
const MORE = [[2450, -558, 8, 0], [2511, -558, 8, 0], [2414, -557, 8, 0], [2421, -557, 8, 0], [2488, -557, 8, 1], [2479, -558, 10, 0], [2433, -558, 8, 0], [2467, -556, 9, 0], [2440, -558, 9, 0], [2518, -557, 9, 0], [2503, -558, 10, 1], [2496, -557, 10, 0], [2457, -557, 8, 1], [2445, -557, 10, 1], [2523, -557, 9, 1], [2426, -557, 9, 1], [2532, -557, 10, 0], [2474, -557, 8, 0], [2463, -558, 10, 0], [2533, -564, 7, 1], [2505, -565, 7, 1], [2436, -571, 7, 1], [2410, -564, 7, 0], [2468, -569, 9, 0], [2465, -563, 7, 0], [2516, -563, 7, 0], [2487, -563, 9, 0], [2523, -572, 7, 0], [2417, -561, 9, 0], [2458, -568, 9, 0], [2528, -562, 9, 0], [2500, -566, 7, 0], [2529, -571, 7, 1], [2444, -564, 9, 0], [2411, -571, 8, 1], [2449, -569, 7, 0], [2445, -571, 9, 0], [2510, -564, 9, 0], [2476, -565, 9, 1], [2434, -563, 7, 0], [2481, -561, 9, 0], [2454, -565, 9, 0], [2471, -561, 8, 1], [2507, -570, 9, 0], [2416, -565, 9, 1], [2453, -561, 7, 0], [2483, -567, 7, 1], [2425, -566, 7, 1], [2494, -572, 7, 0], [2429, -562, 7, 0], [2478, -571, 7, 0], [2524, -565, 8, 0], [2427, -572, 9, 0], [2433, -567, 9, 0], [2487, -570, 8, 0], [2421, -567, 9, 0], [2518, -569, 7, 0], [2506, -561, 9, 0], [2492, -566, 9, 0], [2459, -562, 9, 0], [2440, -567, 7, 0], [2519, -561, 9, 0], [2417, -572, 9, 0], [2513, -568, 7, 0], [2421, -561, 9, 0], [2529, -566, 9, 0], [2495, -563, 7, 0], [2461, -572, 9, 0], [2440, -572, 9, 0], [2449, -564, 7, 0], [2498, -572, 7, 0], [2473, -571, 7, 0], [2461, -566, 9, 1], [2456, -572, 9, 0], [2439, -562, 7, 0], [2533, -572, 9, 0], [2431, -572, 9, 1], [2502, -571, 7, 1], [2502, -562, 9, 0], [2491, -560, 9, 0], [2512, -572, 9, 0], [2520, -587, 9, 1], [2513, -591, 9, 0], [2509, -588, 7, 1], [2504, -590, 7, 0], [2507, -594, 9, 0], [2526, -592, 9, 1], [2524, -595, 9, 0], [2502, -580, 7, 0], [2514, -585, 8, 1], [2527, -577, 9, 0], [2532, -592, 7, 1], [2525, -583, 9, 0], [2522, -579, 7, 0], [2506, -575, 7, 0], [2512, -581, 9, 1], [2533, -583, 8, 0], [2501, -594, 9, 1], [2519, -576, 9, 1], [2516, -597, 7, 0], [2520, -593, 7, 1], [2518, -581, 8, 0], [2533, -597, 7, 0], [-1815, -206, 7, 2], [-1820, -215, 7, 2], [-1812, -213, 7, 2], [-1828, -230, 7, 2], [-1818, -228, 7, 2], [-1831, -240, 7, 2], [-1822, -239, 7, 2], [-1835, -252, 7, 2], [-1827, -250, 7, 2], [-1837, -262, 7, 2], [-1829, -263, 7, 2], [-1839, -272, 7, 2], [-1877.8, -787.1, 9], [-1867.9, -781.4, 8], [-1859.5, -777.9, 9], [-1851.9, -774.4, 8], [-1843.5, -771.0, 9], [-1835.1, -767.2, 8], [-1873.2, -792.7, 10], [-1861.8, -787.5, 11], [-1851.1, -782.8, 10], [-1840.4, -779.0, 11], [-1831.2, -774.4, 9], [-1878.6, -798.5, 10], [-1866.4, -797.0, 11], [-1855.7, -801.9, 10], [-1845.0, -800.0, 10], [-1888.0, -774.1, 8], [-1887.7, -758.8, 8], [-1887.4, -748.1, 9], [-1853.4, -748.1, 8], [-1846.2, -750.9, 8], [-1843.5, -741.2, 9], [-1881.6, -740.5, 9], [2606, -758, 9, 2], [2601, -752, 10, 2], [2609, -748, 8, 2], [2603, -744, 10, 2], [2597, -758, 9, 2], [2611, -764, 8, 2], [2627, -752, 9, 2], [2633, -756, 10, 2], [2639, -752, 9, 2], [2630, -762, 9, 2], [2600, -764, 8, 2], [2592, -766, 9, 2], [2590, -757, 9, 2], [2596, -742, 9, 2], [-1709.2, -51.5, 9], [-1708.4, -46.4, 10], [-1709.5, -38.6, 9], [-1708.8, -33, 11], [-2316.4, -847.0, 4], [8080.5, -5635.2, 19], [8082.3, -5639.4, 17], [8075.6, -5636.7, 17], [8107.6, -5636.9, 16], [8110.2, -5639.2, 19], [8114.3, -5641.6, 18], [8100.7, -5452.0, 9], [8126.1, -5454.6, 7], [8095.2, -5449.0, 7], [8131.3, -5453.7, 8], [8088.1, -5448.5, 8], [8137.8, -5453.2, 8], [8100.4, -5445.6, 8], [8126.6, -5446.2, 8], [8096.2, -5444.0, 9], [8132.2, -5448.9, 9], [8089.5, -5442.3, 10], [8139.2, -5450.1, 8], [8101.6, -5437.6, 10], [8126.9, -5441.6, 8], [8096.1, -5439.3, 8], [8132.6, -5441.0, 7], [8090.4, -5437.3, 8], [8139.4, -5442.2, 8], [8102.8, -5432.4, 7], [8127.8, -5436.3, 9], [8097.0, -5432.7, 10], [8133.2, -5435.8, 8], [8090.7, -5433.0, 8], [8139.6, -5436.3, 8], [8103.5, -5425.6, 8], [8128.4, -5430.8, 7], [8096.8, -5424.9, 8], [8133.3, -5430.6, 8], [8090.4, -5425.9, 10], [8140.7, -5431.9, 10], [8103.8, -5421.1, 8], [8128.9, -5423.2, 8], [8098.0, -5421.8, 7], [8134.6, -5424.4, 8], [8090.6, -5419.4, 9], [8141.9, -5425.0, 8], [8104.4, -5416.3, 8], [8130.1, -5416.1, 10], [8099.2, -5414.5, 8], [8134.9, -5419.4, 10], [8092.5, -5412.3, 8], [8141.7, -5419.5, 9], [8104.5, -5409.8, 9], [8130.1, -5410.3, 8], [8098.9, -5409.8, 8], [8135.5, -5412.0, 8], [8092.7, -5408.5, 8], [8141.8, -5411.4, 10], [8105.8, -5402.8, 7], [8130.9, -5406.8, 8], [8099.0, -5402.1, 8], [8136.3, -5405.6, 8], [8092.7, -5401.6, 8], [8142.7, -5407.1, 9], [8106.6, -5395.7, 8], [8131.0, -5398.3, 8], [8099.8, -5397.1, 7], [8137.7, -5399.7, 9], [8093.8, -5395.1, 9], [8143.0, -5402.2, 8], [8107.2, -5390.0, 7], [8132.1, -5392.8, 9], [8100.3, -5390.3, 8], [8137.2, -5393.8, 10], [8094.0, -5389.9, 10], [8143.9, -5396.1, 10], [8107.6, -5385.0, 8], [8132.9, -5388.8, 8], [8102.3, -5383.5, 7], [8137.9, -5388.6, 7], [8095.7, -5383.8, 9], [8144.4, -5387.4, 9], [2573.9, 654.6, 10], [2569.0, 658.7, 9], [2548.5, 677.7, 10], [2543.5, 681.6, 9], [2538.7, 685.9, 10], [2534.1, 690.3, 9], [2530.2, 695.3, 10], [2526.8, 700.8, 9], [2731, 134, 14], [2723, 127, 16], [2715, 141, 13], [2776, 130, 17], [2780, 118, 15], [2787, 137, 13], [2797, 129, 12], [2729, 113, 13], [2811, 141, 12], [2824, 133, 12], [2779, 148, 9], [2726, 150, 9], [2706, 148, 11], [2662, 92, 10], [2669, 104, 12], [2678, 96, 9], [2685, 112, 13], [2676, 122, 11], [2694, 100, 10], [2698, 124, 12], [2664, 128, 13], [2708, 114, 9], [2654, 114, 11], [2650, 134, 10], [2688, 134, 9], [2714, 130, 10], [2802, 94, 11], [2811, 106, 14], [2820, 96, 12], [2794, 112, 13], [2828, 114, 11], [2814, 124, 13], [2838, 102, 10], [2790, 130, 10], [2844, 122, 12], [2854, 110, 11], [2826, 134, 10], [2802, 138, 9], [2852, 134, 13]];
// beds planted thickly in photographs: outline, spacing, lowest and highest crown
const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [d, e] = P[j]; if (b > z !== e > z && x < (d - a) * (z - b) / (e - b) + a) c = !c; } return c; };
const BEDS = [[[[2719.5, 444.5], [2744, 436], [2770, 434.2], [2797, 435.6], [2819.5, 442], [2818, 451.5], [2795, 445.8], [2769, 444.6], [2745, 447], [2721, 455]], 4.1, 4, 6.4],
  [[[2605, 441], [2658, 434], [2673, 439], [2692, 458], [2708, 490], [2690, 489], [2627, 473], [2605, 464]], 6.2, 6, 10], [[[2838, 485], [2862, 446], [2875, 431], [2935, 426], [2937, 452], [2904, 464], [2860, 480]], 6.2, 6, 10]];
const bedTrees = () => { const o = []; for (const [P, g, lo, hi] of BEDS) { const xs = P.map(p => p[0]), zs = P.map(p => p[1]); for (let z = Math.min(...zs) + 1.2; z < Math.max(...zs); z += g * .87) for (let x = Math.min(...xs) + hash(z, 1) * g; x < Math.max(...xs); x += g) { const X = x + (hash(x, z) - .5) * g * .5, Z = z + (hash(z, x) - .5) * g * .5; if (inside(P, X, Z)) o.push([Math.round(X * 10) / 10, Math.round(Z * 10) / 10, Math.round(lo + (hi - lo) * hash(X, Z)), hash(Z, X + 3) < .1 ? 1 : 0]); } } return o; };
export class Forest {
  constructor(group, recs, city = true, sounds) {
    this.fine = treeGeo(true, true); this.near = treeGeo(true); this.far = treeGeo(false); this.fineAt = 420; this.group = group; this.city = city;
    this.tiles = [];
    this.cells = new Set();
    this.extra = new Map();
    if (city) for (const [x,z,h,k=0] of [...MORE,...bankTrees(),...bedTrees()]) {
      const a = Math.floor(x/500), b = Math.floor(z/500), key = a+','+b;
      if (!this.extra.has(key)) this.extra.set(key,[]);
      this.extra.get(key).push(x-a*500,z-b*500,h*10+k);
    }
    this.sounds = sounds;
    this.add(recs);
    const leaf = { value: leafPicture() }, m = this.mat = new THREE.MeshStandardMaterial({ roughness: .9, envMapIntensity: .5, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, alphaTest: .4, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    const dm = this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, alphaTest: .4 }); dm.onBeforeCompile = s => { s.uniforms.uLeaf = leaf; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; varying vec4 vT; varying float vNe;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + BEND); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT; varying float vNe; uniform sampler2D uLeaf;\n' + LEAF).replace('#include <map_fragment>', '{ float l_; diffuseColor.a=leafA(vT,vNe,l_); }'); }; dm.customProgramCacheKey = () => 'treedepth';
    m.onBeforeCompile = s => {
      s.uniforms.uTime = U.uTime; s.uniforms.uLeaf = leaf;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; varying vec4 vT; varying vec3 vP; varying float vNe; uniform float uTime;').replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n vColor.x-=4.*floor(instanceColor.x*.25+.001);\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + BEND + 'transformed.xz+=(1.-aT.x)*position.y*.012*vec2(sin(uTime*1.3+instanceMatrix[3].x),cos(uTime*1.1+instanceMatrix[3].z)); vP=(instanceMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vT; varying vec3 vP; varying float vNe; uniform sampler2D uLeaf;
      ${LEAF} float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float d=length(vViewPosition), nr=1.-smoothstep(90.,330.,d); float a=n3(vP*3.1), b=n3(vP*11.), e=n3(vP*23.); float leaf=a*.4+b*.38+e*.22; if(vT.x<.5&&d<3.4) discard; float card=step(5.,vT.z), lum; diffuseColor.a=leafA(vT,vNe,lum); diffuseColor.rgb*=mix(1.,.42+1.05*lum,card);
        if(card<.5&&vT.x<.5&&nr>.02){ float rim=abs(dot(normalize(vNormal),normalize(vViewPosition))); if(rim<.7*nr&&b*.5+e*.5<.36+.30*(.7-rim)*nr) discard; }
        diffuseColor.rgb*=mix(vec3(.70,.71,.80),vec3(1.),vT.x); vec3 c=diffuseColor.rgb*vT.y*mix(1.,.30+1.4*leaf,max(nr,.35)*(1.-card*.72)); c+=diffuseColor.rgb*vec3(.5,.45,.1)*smoothstep(.62,.85,leaf)*nr*.5; diffuseColor.rgb=mix(c,mix(vec3(.15,.115,.085)*(.7+.6*b),vec3(.62,.61,.57)*(.85+.2*b),step(vP.y,1.15)),vT.x); if(uSnow>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.77,.84),uSnow*.78*smoothstep(.30,.62,a*.55+b*.45)*(1.-vT.x*.7)); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if(vT.x<.5) normal=normalize(vNormal);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.72,.45)*uNight*.075;').replace('varying vec4 vT;', 'uniform float uNight, uSnow; varying vec4 vT;'); s.uniforms.uNight = U.uNight; s.uniforms.uSnow = U.uSnow;
    };
    m.customProgramCacheKey = () => 'tree';
  }
  add(rows) {
    for (const r of rows) {
      const key = r[0]+','+r[1];
      if (this.cells.has(key)) continue;
      this.cells.add(key);
      if (this.extra.has(key)) r.push(...this.extra.get(key));
      this.tiles.push({ x:r[0]*500+250, z:r[1]*500+250, r, city:this.city, m:null });
      if (this.sounds) for (let i=2; i<r.length; i+=9)
        this.sounds.add(r[0]*500+r[i],r[1]*500+r[i+1]);
    }
  }
  build(t) {
    const r = t.r, n = (r.length - 2) / 3, m = new THREE.InstancedMesh(this.far, this.mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
    const pal = [['#56683a', '#647342', '#4a5d34', '#717a4a'], ['#38503a', '#324936', '#425843'], ['#6a7a46', '#5b7040', '#7a8450'], ['#e3a9b8', '#efc4cf', '#d98fa5']];
    for (let i = 0; i < n; i++) {
      const X = r[2 + i * 3], Z = r[3 + i * 3], c0 = r[4 + i * 3], k = c0 % 10, H = (c0 - k) / 10, h1 = hash(X + t.x, Z), h2 = hash(Z, X + 7); p.set(t.x - 250 + X, 0, t.z - 250 + Z);      // H: height measured from above, 0 where a tree is placed by rule
      const h = H ? H * 1.1 + h1 - .2 : [6.5, 7.5, 9, 4.2][k] * (.7 + .65 * h1), w = H ? Math.min([11.5, 6.5, 8, 6.5][k], [1.48, .74, .86, 1.45][k] * h * (.85 + .3 * h2)) : [1.02, .5, .55, 1.2][k] * h * (.85 + .3 * h2);
      const open = CLEAR.some(b => p.x > b[0] && p.x < b[2] && p.z > b[1] && p.z < b[3]) && t.city; s.set(w, h, w); if (open) s.set(0, 0, 0); q.setFromAxisAngle(Y, h2 * 6.28); M.compose(p, q, s); m.setMatrixAt(i, M); c.set(pal[k][Math.floor(h2 * pal[k].length)]).multiplyScalar(.75 + .4 * h1); if (k === 1 || k === 2) c.r += 4 * k; m.setColorAt(i, c);
    }
    m.customDepthMaterial = this.depth; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(t.x, 6, t.z), 366); m.receiveShadow = true; this.group.add(m); t.m = m; t.n = n;
  }
  update(cam, range, on) {
    const missing = [];
    for (const t of this.tiles) {
      const d = Math.hypot(cam.x - t.x, cam.z - t.z, cam.y * .8), v = on && d < range; if (v && !t.m) { missing.push({t,d}); continue; }
      if (!t.m) continue;
      t.m.visible = v;
      if (!v) {
        if (d > range + 1200) { this.group.remove(t.m); t.m.dispose(); t.m = null; t.near = null; }
        continue;
      }
      this.lod(t,d,cam);
    }
    missing.sort((a,b) => a.d-b.d);
    for (const {t,d} of missing.slice(0,41)) { this.build(t); this.lod(t,d,cam); }
    return missing.length > 0;
  }
  lod(t,d,cam) {
      const near = Math.hypot(Math.max(0, Math.abs(cam.x - t.x) - 250), Math.max(0, Math.abs(cam.z - t.z) - 250), cam.y * .8) < this.fineAt ? 2 : d < 850 ? 1 : 0; if (t.near !== near) { t.near = near; t.m.geometry = [this.far, this.near, this.fine][near]; } t.m.castShadow = d < 1500; t.m.count = d > 3200 ? Math.ceil(t.n * .5) : t.n;
  }
}

function instanced(group, geo, mat, list, cx, cz) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  list.forEach(([x, z, a = 0, k = 1], i) => { q.setFromAxisAngle(Y, -a); s.setScalar(k); M.compose(p.set(x, 0, z), q, s); m.setMatrixAt(i, M); }); m.computeBoundingSphere(); m.userData = { cx, cz }; group.add(m); return m;
}
function binned(list, size) { const T = new Map(); for (const l of list) { const k = Math.floor(l[0] / size) + ',' + Math.floor(l[1] / size); (T.get(k) || T.set(k, []).get(k)).push(l); } return [...T].map(([k, v]) => { const [a, b] = k.split(',').map(Number); return [v, (a + .5) * size, (b + .5) * size]; }); }

export function furniture(group, net, facade) {
  const near = [], R = t => net.filter(r => r[0] === t);
  // street lamps: pole, arm and lamp head reaching over the carriageway
  let m = new Mesher(200); const pole = lin('#b9bec2'); m.tube([0, 0, 0], [0, 8.6, 0], .11, pole, S.paint, 5, .07); m.tube([0, 8.6, 0], [1.9, 9.1, 0], .06, pole, S.paint, 4); m.box(2.2, 8.98, 0, 1, .14, .32, 0, S.glow, lin('#ffd9a0'));
  const lampG = m.geometry(), lamps = R('lamp').map(r => [r[1] / 10, r[2] / 10, r[3]]);
  for (const [v, x, z] of binned(lamps, 1000)) near.push(instanced(group, lampG, facade, v, x, z));
  m = new Mesher(200); m.tube([0, 0, 0], [0, 6, 0], .12, lin('#5a5f63'), S.paint, 5); m.tube([0, 6, 0], [0, 6.2, -5], .08, lin('#5a5f63'), S.paint, 5); for (const [Y, Z] of [[5.05, -4.6], [2.5, .2]]) { m.box(0, Y, Z, .3, 1.2, .46, 0, S.matte, lin('#1a1c1e')); for (const e of [1, -1]) m.quad([e * .16, Y + .04, Z + e * .19], [e * .16, Y + .04, Z - e * .19], [e * .16, Y + 1.16, Z - e * .19], [e * .16, Y + 1.16, Z + e * .19], lin('#111111'), S.signal, 0, [0, 0, 1, 0, 1, 1, 0, 1]); } m.box(0, 0, 0, .34, .8, .34, 0, S.paint, lin('#5a5f63'));
  for (const [v, x, z] of binned(R('signal').map(r => [r[1] / 10, r[2] / 10, r[3]]), 1000)) near.push(instanced(group, m.geometry(), facade, v, x, z));
  // greenhouses
  m = new Mesher(400); { const f = lin('#dfe6e4'), n = 7; for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n; m.quad([-36, Math.sin(a) * 3.4, Math.cos(a) * 5], [36, Math.sin(a) * 3.4, Math.cos(a) * 5], [36, Math.sin(b) * 3.4, Math.cos(b) * 5], [-36, Math.sin(b) * 3.4, Math.cos(b) * 5], f, S.paint); } }
  for (const [v, x, z] of binned(R('greenhouse').map(r => [r[1] / 10, r[2] / 10, 0]), 3000)) instanced(group, m.geometry(), facade, v, x, z);
  // tower cranes on building sites
  for (const r of R('crane')) { const x = r[1] / 10, z = r[2] / 10, h = r[3] / 10, a = r[4], y = lin('#d8a51f'); m = new Mesher(300); m.box(x, 0, z, 1.8, h, 1.8, a, S.lattice, y); const c = Math.cos(a), s = Math.sin(a); m.tube([x - c * 14, h, z - s * 14], [x + c * 46, h, z + s * 46], .55, y, S.paint, 4); m.tube([x, h, z], [x, h + 8, z], .5, y, S.paint, 4); m.tube([x, h + 8, z], [x + c * 40, h + .5, z + s * 40], .1, y); m.tube([x, h + 8, z], [x - c * 13, h + .5, z - s * 13], .1, y); m.box(x - c * 12, h - 2.4, z - s * 12, 3, 2.2, 2, a, S.matte, lin('#8b8f92')); const o = new THREE.Mesh(m.geometry(), facade); o.castShadow = true; group.add(o); }
  // pylons and lines
  m = new Mesher(1200); { const g = lin('#aeb4b8'), H = 34; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { m.tube([a * 3.4, 0, b * 3.4], [a * .7, 22, b * .7], .14, g, S.paint, 3); m.tube([a * .7, 22, b * .7], [a * .3, H, b * .3], .1, g, S.paint, 3); } for (let i = 0; i < 5; i++) { const y = i * 4.6, w = 3.4 - i * .56, v = w - .56; m.tube([-w, y, -w], [v, y + 4.6, -v], .07, g, S.paint, 3); m.tube([w, y, w], [-v, y + 4.6, v], .07, g, S.paint, 3); m.tube([-w, y, w], [-v, y + 4.6, -v], .07, g, S.paint, 3); m.tube([w, y, -w], [v, y + 4.6, v], .07, g, S.paint, 3); } for (const y of [23, 27.5, 32]) m.tube([-6.5, y, 0], [6.5, y, 0], .16, g, S.paint, 4); }
  const py = R('pylon').map(r => [r[1] / 10, r[2] / 10]); const dir = new Map();
  for (const r of R('power')) for (let i = 1; i + 1 < r.length; i += 2) { const j = i + 3 < r.length ? i : i - 2; if (j > 0) dir.set(r[i] + ',' + r[i + 1], Math.atan2(r[j + 3] - r[j + 1], r[j + 2] - r[j])); }
  if (py.length) instanced(group, m.geometry(), facade, R('pylon').map(r => [r[1] / 10, r[2] / 10, (dir.get(r[1] + ',' + r[2]) || 0) + Math.PI / 2]), 0, 0);
  const wires = []; for (const r of R('power')) for (let i = 1; i + 3 < r.length; i += 2) { const [a, b, c, d] = [r[i] / 10, r[i + 1] / 10, r[i + 2] / 10, r[i + 3] / 10], L = Math.hypot(c - a, d - b) || 1, nx = -(d - b) / L * 6, nz = (c - a) / L * 6; for (const y of [22.6, 31.6]) for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const f = k / 6, g = (k + 1) / 6, sag = t => y - 4 * t * (1 - t) * Math.min(7, L * .03); wires.push(a + (c - a) * f + nx * s, sag(f), b + (d - b) * f + nz * s, a + (c - a) * g + nx * s, sag(g), b + (d - b) * g + nz * s); } }
  if (wires.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#4a4f55', transparent: true, opacity: .5 }))); }
  // catenary masts on the main lines
  m = new Mesher(200); m.tube([0, 0, 3.4], [0, 7.6, 3.4], .13, lin('#9aa0a4'), S.paint, 4); m.tube([0, 6.6, 3.4], [0, 6.2, -.2], .06, lin('#9aa0a4'), S.paint, 3); m.tube([0, 7.5, 3.4], [0, 6.3, .4], .05, lin('#9aa0a4'), S.paint, 3);
  const mast = []; for (const r of R('rail')) if (r[1]) { let left = 25; for (let i = 3; i + 3 < r.length; i += 2) { const a = r[i] / 10, b = r[i + 1] / 10, c = r[i + 2] / 10, d = r[i + 3] / 10, L = Math.hypot(c - a, d - b); let t = left; while (t < L) { mast.push([a + (c - a) * t / L, b + (d - b) * t / L, Math.atan2(d - b, c - a)]); t += 50; } left = t - L; } }
  for (const [v, x, z] of binned(mast, 1500)) near.push(instanced(group, m.geometry(), facade, v, x, z));
  // cooling towers of the power station in the east
  for (const r of R('cooling')) { m = new Mesher(1200); const x = r[1] / 10, z = r[2] / 10, R0 = r[3] / 10, p = []; for (let i = 0; i <= 12; i++) { const t = i / 12; p.push([R0 * (.6 + .4 * Math.pow(1 - t / .78, 2) * (t < .78 ? 1 : .55)), 4 + t * R0 * 2.1, S.matte, lin(i % 12 > 9 ? '#c7c3bb' : '#bdb9b0')]); } m.lathe(x, z, p, 28); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; m.tube([x + Math.cos(a) * R0 * 1.03, 0, z + Math.sin(a) * R0 * 1.03], [x + Math.cos(a) * R0, 4.2, z + Math.sin(a) * R0], .4, lin('#a9a59c'), S.matte, 4); } const o = new THREE.Mesh(m.geometry(), facade); o.castShadow = true; group.add(o); }
  return { near, lamps };
}
