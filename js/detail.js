// Close-up detail, built a 100 m cell at a time around the viewer and thrown away again behind them:
// balconies, air conditioners, shop signs, doorways, roof plant, and the furniture of the street.
import * as THREE from 'three';
import { Mesher, S, lin, wind, rectRing, hash, SHOPS as BASES } from './mesher.js';
import { towerRing, rectOf } from './buildings.js';
import { U } from './facade.js';

const C = Object.fromEntries(Object.entries({ white: '#e4e2dc', grey: '#9a9c9a', dark: '#2b2e31', steel: '#b8bdc1', conc: '#b5afa3', red: '#b3221b', green: '#2f7a4c', blue: '#1f5fa8', glass: '#16222c', wood: '#7a5230', yellow: '#e3b01f', orange: '#e2701d', cream: '#e9dfc8', tile: '#4b5052', black: '#17181a', leaf: '#4d7a35', teal: '#1f8c8c', brick: '#9a5a44' }).map(([k, v]) => [k, lin(v)]));

// ------------------------------------------------------------------ shop signs and posters, drawn once on a canvas
const SHOPS = ['潍县肉火烧', '老潍县朝天锅', '鸡鸭和乐', '正宗兰州拉面', '黄焖鸡米饭', '羊汤馆', '饺子馆', '杠子头火烧', '早点 豆浆油条', '麻辣烫', '海鲜大排档', '炭火烧烤', '川味火锅', '家常菜馆', '包子铺', '老北京涮肉', '便民超市', '烟酒糖茶', '水果大全', '蔬菜粮油', '潍县萝卜专卖', '熟食店', '蛋糕烘焙', '奶茶', '茶庄', '大药房', '口腔诊所', '中医推拿', '眼镜行', '宠物医院', '理发店', '美容美甲', '足疗养生', '健身中心', '洗衣店', '五金建材', '灯具城', '窗帘布艺', '家电维修', '手机通讯', '电脑数码', '电动车行', '汽车美容', '轮胎换油', '房产中介', '图文广告', '文具书店', '快递驿站', '福利彩票', '母婴用品', '花店', '服装店', '鞋帽', '儿童摄影', '风筝专卖', '杨家埠年画', '潍坊核雕', '剪纸工艺', '红木家具', '陶瓷卫浴', '地板门窗', '农资种子', '劳保用品', '旅馆 住宿', '棋牌室', '幼儿托管', '英语培训', '书法画室', '乐器行', '修鞋配钥匙', '裁缝铺', '土特产', '酱菜园', '豆腐坊', '面粉粮店', '酒类批发', '饮料批发', '馒头房', '烤鸭', '牛肉面', '重庆小面', '盖浇饭', '自助餐', '咖啡', '烘焙坊', '日用百货', '两元店', '布鞋', '童装', '床上用品', '厨具', '油漆涂料', '钢材', '电线电缆', '水暖器材', '管道疏通', '开锁', '打字复印', '婚纱摄影', '婚庆礼仪', '体育用品', '渔具', '自行车', '摩托车', '二手车', '汽车配件', '加水站', '粮油店', '报刊', '网吧', '台球', '影像', '保险', '旅行社', '票务', '家政服务', '养老服务', '社区食堂', '卫生室', '兽药', '花鸟鱼虫', '古玩字画'];
const BLADE = ['火锅', '宾馆', '烧烤', '药店', '超市', '茶楼', '网吧', '理发', '牙科', '拉面', '酒店', '健身', '按摩', '眼镜', '烟酒', '洗浴', '台球', '奶茶', '书店', '风筝', '年画', '驿站', '诊所', '花店'];
const BOARD = [['#c3201a', '#ffe9b0'], ['#a8130f', '#fff'], ['#d9771c', '#fff7e0'], ['#1c55a3', '#fff'], ['#14733f', '#fff'], ['#1a1816', '#f2d27a'], ['#e9e6dc', '#b3221b'], ['#c39a2b', '#4a1208'], ['#7d1412', '#f6d98c'], ['#0f5250', '#f0e6c8'], ['#eceae4', '#1c1c1c'], ['#33291f', '#e9dcc0']];
const FONT = '"Noto Sans SC","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif', SERIF = '"Noto Serif SC","Songti SC","SimSun",serif', BRUSH = '"Ma Shan Zheng","KaiTi","STKaiti",serif';
const AW = 2048, AH = 3072, TW = AW / 6, TH = 2048 / 24;

function fit(x, text, font, size, w) { x.font = font.replace('$', size); const m = x.measureText(text).width; if (m > w) x.font = font.replace('$', Math.floor(size * w / m)); }
function kite(x, cx, cy, s, a, b, rot = 0) { x.save(); x.translate(cx, cy); x.rotate(rot); x.scale(s, s); x.fillStyle = a; x.beginPath(); x.moveTo(0, -.5); x.bezierCurveTo(.5, -.95, 1.5, -.8, 1.8, -.35); x.bezierCurveTo(1.2, -.35, .7, -.1, .28, .2); x.lineTo(.9, 1.5); x.lineTo(.5, 1.45); x.lineTo(0, .7); x.lineTo(-.5, 1.45); x.lineTo(-.9, 1.5); x.lineTo(-.28, .2); x.bezierCurveTo(-.7, -.1, -1.2, -.35, -1.8, -.35); x.bezierCurveTo(-1.5, -.8, -.5, -.95, 0, -.5); x.fill(); x.fillStyle = b; for (const e of [-1, 1]) { x.beginPath(); x.ellipse(e * .95, -.55, .38, .16, e * .2, 0, 7); x.fill(); } x.beginPath(); x.arc(0, .1, .16, 0, 7); x.fill(); x.fillStyle = '#fff'; for (const e of [-1, 1]) { x.beginPath(); x.arc(e * .1, -.42, .09, 0, 7); x.fill(); } x.restore(); }

export function signAtlas(aniso) {
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH; const x = cv.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; const bg = [];
  for (let i = 0; i < 120; i++) {
    const X = (i % 6) * TW, Y = Math.floor(i / 6) * TH, [b, f] = BOARD[Math.floor(hash(i, 3) * BOARD.length)], t = SHOPS[i % SHOPS.length], st = hash(i, 7); bg.push(lin(b)); x.fillStyle = b; x.fillRect(X, Y, TW, TH);
    if (st < .25) { x.strokeStyle = f; x.lineWidth = 2; x.strokeRect(X + 7, Y + 6, TW - 14, TH - 12); }
    const icon = st > .55, x0 = X + (icon ? TH * .95 : 14), w = TW - (icon ? TH * .95 : 14) - 14; if (icon) { x.fillStyle = f; x.beginPath(); x.arc(X + TH * .5, Y + TH / 2, TH * .32, 0, 7); x.fill(); x.fillStyle = b; x.font = `700 ${TH * .36}px ${FONT}`; x.fillText(t[0], X + TH * .5, Y + TH * .52); }
    x.fillStyle = f; fit(x, t, `${st < .2 ? 400 : 900} $px ${st < .2 ? BRUSH : st < .4 ? SERIF : FONT}`, Math.round(TH * (st > .8 ? .5 : .62)), w); x.fillText(t, x0 + w / 2, Y + TH * (st > .8 ? .4 : .53));
    if (st > .8) { x.font = `600 ${TH * .2}px "Alegreya Sans",sans-serif`; x.globalAlpha = .85; x.fillText(['WEIFANG', 'SINCE 1984', 'WELCOME', 'OPEN DAILY'][i % 4], x0 + w / 2, Y + TH * .8); x.globalAlpha = 1; }
  }
  BLADE.forEach((t, i) => { const w = AW / 24, X = i * w, Y = 20 * TH, H = 4 * TH, [b, f] = BOARD[(i * 5) % BOARD.length]; x.fillStyle = b; x.fillRect(X, Y, w, H); x.strokeStyle = f; x.lineWidth = 3; x.strokeRect(X + 5, Y + 5, w - 10, H - 10); x.fillStyle = f; x.font = `900 ${w * .74}px ${FONT}`; [...t].forEach((c, k) => x.fillText(c, X + w / 2, Y + H * (.3 + .42 * k))); });
  // sixteen posters: the kite festival, local food and sights
  const P = [['潍坊国际风筝会', '4月20日至25日', '#1f6fb5', '#f4c12b', 0], ['鸢飞鱼跃', '世界风筝都', '#c3201a', '#ffe3a1', 0], ['杨家埠木版年画', '年年有余', '#f2dfb0', '#b3221b', 1], ['潍县萝卜', '烟台苹果莱阳梨 不如潍县萝卜皮', '#d9efc4', '#2c6b2f', 2], ['渤海之眼', '无轴式摩天轮', '#16365c', '#f0a45a', 3], ['十笏园', '袖珍园林', '#e9e2cf', '#33413c', 4], ['老潍县朝天锅', '热气腾腾', '#5a1712', '#f1c980', 5], ['文明城市', '你我同行', '#0f5250', '#f0e6c8', 0], ['白浪河湿地', '城市绿洲', '#a7d3c9', '#1d5a4e', 4], ['风筝博物馆', '孔雀蓝琉璃瓦', '#0c6a78', '#f4d27a', 0], ['公交出行', '绿色潍坊', '#2f8f57', '#ffffff', 3], ['核雕 剪纸 布玩具', '非遗手艺', '#fbf3df', '#a31f18', 1], ['富华游乐园', '梦幻假日', '#e95f8b', '#fff5d6', 3], ['泰华城', '夜色潍坊', '#1a1330', '#f2b84b', 5], ['青年马拉松', '沿河奔跑', '#f06b1f', '#fff', 0], ['图书馆开放日', '欢迎读书', '#f5efdf', '#245a7a', 4]];
  P.forEach(([a, b, bgc, fg, k], i) => {
    const w = 256, h = 512, X = (i % 8) * w, Y = 2048 + Math.floor(i / 8) * h; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); const g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, bgc); g.addColorStop(1, new THREE.Color(bgc).lerp(new THREE.Color(k === 2 ? '#fff' : fg), .28).getStyle()); x.fillStyle = g; x.fillRect(X, Y, w, h); const cx = X + w / 2, cy = Y + h * .56;
    if (k === 0) { kite(x, cx + 8, cy - 10, 62, '#d62a22', '#f3bd1d', -.12); kite(x, X + 58, cy + 118, 24, '#1f8f58', '#f7f0df', .2); kite(x, X + 200, cy + 142, 20, '#f3bd1d', '#c3201a', -.3); x.strokeStyle = '#ffffff99'; x.lineWidth = 1.5; for (const [q, r] of [[cx + 8, cy], [X + 58, cy + 130], [X + 200, cy + 152]]) { x.beginPath(); x.moveTo(q, r); x.quadraticCurveTo(q - 30, r + 90, cx - 40, Y + h); x.stroke(); } }
    else if (k === 1) { x.fillStyle = '#d6442b'; x.beginPath(); x.ellipse(cx, cy, 74, 46, -.3, 0, 7); x.fill(); x.beginPath(); x.moveTo(cx + 60, cy - 18); x.lineTo(cx + 116, cy - 72); x.lineTo(cx + 104, cy + 14); x.fill(); x.strokeStyle = '#f2b52e'; x.lineWidth = 4; for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { x.beginPath(); x.arc(cx - 46 + c * 19, cy - 26 + r * 17, 9, 0, Math.PI); x.stroke(); } x.fillStyle = '#fff'; x.beginPath(); x.arc(cx - 52, cy + 6, 9, 0, 7); x.fill(); x.fillStyle = '#111'; x.beginPath(); x.arc(cx - 53, cy + 6, 4, 0, 7); x.fill(); x.fillStyle = '#2f8f57'; for (let q = 0; q < 7; q++) { x.beginPath(); x.ellipse(X + 28 + q * 34, Y + h - 62, 13, 30, (q - 3) * .2, 0, 7); x.fill(); } }
    else if (k === 2) { x.fillStyle = '#7db548'; x.beginPath(); x.moveTo(cx - 44, cy - 60); x.bezierCurveTo(cx - 60, cy + 40, cx - 26, cy + 130, cx, cy + 176); x.bezierCurveTo(cx + 26, cy + 130, cx + 60, cy + 40, cx + 44, cy - 60); x.fill(); x.fillStyle = '#eef4d8'; x.beginPath(); x.moveTo(cx - 31, cy + 96); x.lineTo(cx, cy + 178); x.lineTo(cx + 31, cy + 96); x.fill(); x.strokeStyle = '#3f7d2b'; x.lineWidth = 11; for (const q of [-46, -22, 2, 24, 48]) { x.beginPath(); x.moveTo(cx, cy - 58); x.quadraticCurveTo(cx + q * .5, cy - 110, cx + q * 1.5, cy - 140); x.stroke(); } }
    else if (k === 3) { x.strokeStyle = '#fff'; x.lineWidth = 9; x.beginPath(); x.arc(cx, cy + 20, 86, 0, 7); x.stroke(); x.fillStyle = fg; for (let q = 0; q < 20; q++) { x.beginPath(); x.arc(cx + Math.cos(q * .314) * 98, cy + 20 + Math.sin(q * .314) * 98, 6, 0, 7); x.fill(); } x.fillStyle = '#ffffff55'; x.fillRect(X, cy + 124, w, 200); }
    else if (k === 4) { x.fillStyle = fg; const r = (a, b, c) => { x.beginPath(); x.moveTo(a - c, b); x.quadraticCurveTo(a - c * .4, b - 8, a, b - c * .62); x.quadraticCurveTo(a + c * .4, b - 8, a + c, b); x.fill(); }; r(cx, cy - 8, 92); x.fillRect(cx - 58, cy - 10, 8, 92); x.fillRect(cx + 50, cy - 10, 8, 92); r(cx, cy - 44, 52); x.fillRect(cx - 82, cy + 80, 164, 9); x.globalAlpha = .3; for (let q = 0; q < 7; q++) x.fillRect(X + 18 + q * 9, cy + 104 + q * 15, 220 - q * 18, 5); x.globalAlpha = 1; }
    else { x.fillStyle = '#2a0d0a'; x.beginPath(); x.ellipse(cx, cy + 30, 92, 34, 0, 0, 7); x.fill(); x.fillStyle = fg; x.beginPath(); x.ellipse(cx, cy + 22, 82, 26, 0, 0, 7); x.fill(); x.fillStyle = '#b3472a'; for (let q = 0; q < 8; q++) { x.beginPath(); x.arc(cx - 54 + q * 15, cy + 18 + (q % 3) * 7, 9, 0, 7); x.fill(); } x.strokeStyle = '#ffffffaa'; x.lineWidth = 5; for (const q of [-34, 0, 34]) { x.beginPath(); x.moveTo(cx + q, cy - 14); x.bezierCurveTo(cx + q + 20, cy - 50, cx + q - 20, cy - 70, cx + q, cy - 106); x.stroke(); } }
    x.fillStyle = fg; fit(x, a, `900 $px ${SERIF}`, 58, w - 30); x.fillText(a, cx, Y + 62); fit(x, b, `700 $px ${FONT}`, 25, w - 34); x.fillText(b, cx, Y + 112); x.restore();
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; return { t, bg };
}
const tileUV = i => { const c = i % 6, r = Math.floor(i / 6); return [(c * TW + 1.5) / AW, 1 - ((r + 1) * TH - 1.5) / AH, ((c + 1) * TW - 1.5) / AW, 1 - (r * TH + 1.5) / AH]; };
const bladeUV = i => { const w = 1 / 24; return [i * w + .0006, 1 - 24 * TH / AH, (i + 1) * w - .0006, 1 - 20 * TH / AH]; };
export const posterUV = i => [(i % 8) / 8 + .0006, 1 - (2048 + (Math.floor(i / 8) + 1) * 512 - 1) / AH, (i % 8 + 1) / 8 - .0006, 1 - (2048 + Math.floor(i / 8) * 512 + 1) / AH];

export class Quads {                        // textured quads: position, normal, uv, tint
  constructor() { this.p = []; this.n = []; this.t = []; this.i = []; this.c = []; }
  add(a, b, c, d, uv, col = [255, 255, 255]) { const k = this.p.length / 3, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; for (const q of [a, b, c, d]) { this.p.push(...q); this.n.push(nx / l, ny / l, nz / l); this.c.push(...col); } this.t.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.c), 3, true)); g.setIndex(this.i); return g; }
}

// ------------------------------------------------------------------ helpers in wall space
class Wall {                          // u metres along, y up, d outwards
  constructor(p, q, u0) { const dx = q[0] - p[0], dz = q[1] - p[1]; this.L = Math.hypot(dx, dz); this.x = p[0]; this.z = p[1]; this.tx = dx / this.L; this.tz = dz / this.L; this.nx = this.tz; this.nz = -this.tx; this.u0 = u0; }
  at(u, y, d) { return [this.x + this.tx * u + this.nx * d, y, this.z + this.tz * u + this.nz * d]; }
  box(m, u0, u1, y0, y1, d0, d1, c, s = S.matte, o = {}) {
    const { seed = .5, H = y1 - y0, sides = 1, top = 1, bot = 1, cs = c, ss = S.matte } = o, W = u1 - u0, D = d1 - d0, h = y1 - y0, P = (u, y, d) => this.at(u, y, d), v0 = o.v0 || 0;
    m.quad(P(u1, y0, d1), P(u0, y0, d1), P(u0, y1, d1), P(u1, y1, d1), c, s, seed, [0, v0, W, v0, W, v0 + h, 0, v0 + h], H);
    if (sides) { m.quad(P(u0, y0, d1), P(u0, y0, d0), P(u0, y1, d0), P(u0, y1, d1), sides === 2 ? c : cs, sides === 2 ? s : ss, seed, [0, v0, D, v0, D, v0 + h, 0, v0 + h], H); m.quad(P(u1, y0, d0), P(u1, y0, d1), P(u1, y1, d1), P(u1, y1, d0), sides === 2 ? c : cs, sides === 2 ? s : ss, seed, [0, v0, D, v0, D, v0 + h, 0, v0 + h], H); }
    if (top) m.quad(P(u1, y1, d1), P(u0, y1, d1), P(u0, y1, d0), P(u1, y1, d0), cs, ss); if (bot) m.quad(P(u0, y0, d1), P(u1, y0, d1), P(u1, y0, d0), P(u0, y0, d0), cs, ss);
  }
  sign(q, u0, u1, y0, y1, d, uv, col) { q.add(this.at(u1, y0, d), this.at(u0, y0, d), this.at(u0, y1, d), this.at(u1, y1, d), uv, col); }
}
const walls = ring => { const o = []; let u = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 1e-4) continue; const w = new Wall(p, q, u); w.i = i; o.push(w); u += L; } return o; };

function shopsOn(w, m, q, bw, seed, bg, r, hid) {       // same bays as the painted shopfronts in facade.js
  const a = Math.ceil(w.u0 / bw), b = Math.floor((w.u0 + w.L) / bw);
  for (let i = a; i < Math.max(b, a + 1); i++) {      // the first and the last board reach to the ends of the wall
    const u = i * bw - w.u0, k = Math.floor(hash(i + seed * 60, r * 90) * 120), u0 = i === a ? .05 : u + bw * .02, W = (i >= b - 1 ? w.L - .05 : u + bw * .98) - u0, H = 1.02, y0 = 3.12, tw = Math.min(W - .1, H * 4.6); if (hash(i, seed * 40) < .04 || hid && [.1, .5, .9].some(f => hid(w.at(u0 + W * f, 0, .35)))) continue;
    w.box(m, u0, u0 + W, y0, y0 + H, .02, .24, bg[k], S.paint, { cs: bg[k], ss: S.paint }); w.sign(q, u0 + (W - tw) / 2, u0 + (W + tw) / 2, y0 + .03, y0 + H - .03, .255, tileUV(k));
    const f = hash(i + 7, seed * 33);
    if (f < .3) { const c = [C.red, C.green, C.blue, C.orange, C.teal][Math.floor(f * 16.6)]; m.quad(w.at(u0 + W, 2.45, 1.35), w.at(u0, 2.45, 1.35), w.at(u0, 3.05, .1), w.at(u0 + W, 3.05, .1), c, S.metal); m.quad(w.at(u0 + W, 2.2, 1.35), w.at(u0, 2.2, 1.35), w.at(u0, 2.45, 1.35), w.at(u0 + W, 2.45, 1.35), c, S.paint); }       // awning
    if (f > .82) { const v = Math.floor(hash(i, 9 + seed) * 24), y = 4.5, ub = bladeUV(v); w.box(m, u0 + .1, u0 + .28, y, y + 2.6, .1, .95, C.dark, S.paint); const a1 = [w.at(u0 + .29, y + .06, .16), w.at(u0 + .29, y + .06, .89), w.at(u0 + .29, y + 2.54, .89), w.at(u0 + .29, y + 2.54, .16)], b1 = [w.at(u0 + .09, y + .06, .89), w.at(u0 + .09, y + .06, .16), w.at(u0 + .09, y + 2.54, .16), w.at(u0 + .09, y + 2.54, .89)]; q.add(...a1, ub); q.add(...b1, ub); }
    if (hash(i, 21 + seed) < .5) { const du = u0 + W * (.25 + .5 * hash(i, 4)); w.box(m, du, du + 1.7, 0, .16, 0, .9, C.conc, S.stone); }                                    // doorstep
    if (hash(i, 31 + seed) < .3) { const du = u0 + .5 + hash(i, 5) * (W - 1.4), g = w.at(du, 0, 1.6 + hash(i, 6)); const k2 = hash(i, 12); if (k2 < .4) for (let c = 0; c < 3; c++) { const e = w.at(du + c * .62, 0, 1.5); m.box(e[0], 0, e[2], .55, .5 + .2 * c, .42, 0, S.matte, [C.orange, C.green, C.yellow][c]); } else if (k2 < .7) { m.cyl(g[0], 0, g[2], .3, .24, .55, 8, S.matte, C.conc); m.ball(g[0], .95, g[2], .5, C.leaf, S.matte, 7, 5); } else { m.box(g[0], 0, g[2], .06, 1, .7, Math.atan2(w.tz, w.tx) + 1.57, S.paint, C.dark); } }
  }
}

function acUnit(m, w, u, y, r) { w.box(m, u, u + .86, y, y + .58, .1, .44, C.white, S.fan, { cs: C.white, bot: 0 }); }

// one building; b is a mapped record [style, h, , name, rings], otherwise an infill record [style, x, z, w, d, angle, h]
function dress(m, q, b, mapped, bg) {
  let st = b[0], h, ring, rc, seed, sd, r2, est, name = '';
  if (mapped) { h = b[1] / 10; name = b[3]; ring = []; const r = b[4][0]; for (let j = 0; j < r.length; j += 2) ring.push([r[j] / 10, r[j + 1] / 10]); ring = wind(ring); rc = rectOf(ring); seed = hash(ring[0][0], ring[0][1]); r2 = hash(ring[0][1], ring[0][0]); sd = seed; est = seed; }
  else { const x = b[1] / 10, z = b[2] / 10, w = b[3] / 10, d = b[4] / 10; h = b[6] / 10; est = hash(Math.round(x / 260), Math.round(z / 260)); seed = hash(x, z); r2 = hash(z + 3, x); sd = st === S.tower ? est : seed; ring = st === S.tower ? towerRing(x, z, w, d, b[5]) : rectRing(x, z, w, d, b[5]); rc = { cx: x, cz: z, w, d, a: b[5] }; }
  const Ws = walls(ring), rr = (i, j = 0) => hash(seed * 97 + i, j + r2 * 13), long = Math.max(...Ws.map(w => w.L));
  if (h < 2.6) return;
  const shopfront = (st === S.walkup && sd < .42) || st === S.retail || (st === S.office && sd < .7);
  const mk = mapped ? b[7] : b[9], sf = w => mk == null ? shopfront : w.i < 30 && !!(mk >> w.i & 1);      // walls facing a street, tools/build_fronts.py
  for (const w of Ws) if (w.L > 4.5 && sf(w)) shopsOn(w, m, q, st === S.retail ? 6 : 4.2, sd, bg, r2);
  if (st === S.walkup) {
    const fl = 2.9, bay = 3.55, n = Math.floor((h - .6) / fl);
    for (const w of Ws) {
      if (w.L < 9) continue; const base = sf(w) ? 2 : 1, south = w.nz > .5, a = Math.ceil(w.u0 / bay), e = Math.floor((w.u0 + w.L) / bay);
      if (south) { const per = est < .4 ? 2 : 3; for (let i = a; i < e; i++) { if ((i - a) % per !== (est < .7 ? 0 : 1)) continue; const u = i * bay - w.u0; w.box(m, u + .12, u + bay - .12, (base - 1) * fl + .3 + (base > 1 ? 1.7 : 0), n * fl, 0, 1.25, C.cream, S.balcony, { seed: .02 + .46 * hash(i + 5, seed * 61), H: fl, sides: 2, cs: C.conc, v0: base > 1 ? 1.95 : .25 }); } }
      for (let i = a; i < e; i++) for (let f = base > 1 ? 2 : 0; f < n; f++) { const k = rr(i, f); if (k > (f ? .4 : .72)) continue; const u = i * bay - w.u0; if (south && (i - a) % (est < .4 ? 2 : 3) === (est < .7 ? 0 : 1)) continue; if (f && k < .3) acUnit(m, w, u + bay * .84 - .25, f * fl + .12, k); else w.box(m, u + bay * .14, u + bay * .86, f * fl + .62, f * fl + 2.42, .02, .42, C.steel, S.rail, { top: 0 }); }
      for (let u = 6 + r2 * 4; u < w.L; u += 15.5) w.box(m, u, u + .12, 0, h, .02, .14, C.steel, S.matte, { top: 0, bot: 0 });
      if (w.nz < -.5 || (!south && w.L > 30)) for (let u = 7.75; u < w.L - 3; u += 15.5) { w.box(m, u - 1.5, u + 1.5, 2.55, 2.75, 0, 1.5, C.conc); w.box(m, u - .85, u + .85, .1, 2.3, .02, .1, C.green, S.shutter); w.box(m, u - 1.6, u + 1.6, 0, .14, 0, 1.6, C.conc, S.stone); for (let f = 1; f < n; f++) w.box(m, u - .8, u + .8, f * fl - .6, f * fl + .7, .02, .12, C.glass, S.gloss, { sides: 0, top: 0, bot: 0, seed: .2 }); }
    }
  } else if (st === S.tower) {
    const fl = 2.95, n = Math.floor((h - .8) / fl);
    for (const w of Ws) {
      if (w.L > 3.2 && w.nz > .55) w.box(m, .15, w.L - .15, fl * .1, n * fl, 0, 1.15, C.cream, S.balcony, { seed: (est > .5 ? .54 : .04) + .42 * hash(w.i + 5, seed * 61), H: fl, sides: 2, cs: C.conc, v0: fl * .1 });
      else if (w.L > 3.2 && w.nz < -.5) { for (let f = 1; f < n; f++) if (rr(f, w.u0) < .4) acUnit(m, w, w.L * .5 - .4 + rr(f, 3) * .5, f * fl + .1); w.box(m, w.L * .5 - .12, w.L * .5, 0, h, .02, .14, C.steel, S.matte, { top: 0, bot: 0 }); }
    }
    if (rc) { const c = Math.cos(rc.a), s = Math.sin(rc.a), k = Math.max(1, Math.round(rc.w / 15)); for (let i = 0; i < k; i++) { const u = -rc.w / 2 + (i + .5) * rc.w / k, w = new Wall([rc.cx + u * c + rc.d / 2 * s, rc.cz + u * s - rc.d / 2 * c], [rc.cx + (u + 1) * c + rc.d / 2 * s, rc.cz + (u + 1) * s - rc.d / 2 * c], 0); w.box(m, -2.4, 2.4, 3.1, 3.45, 0, 3, C.conc); w.box(m, -1.3, 1.3, .1, 2.7, .02, .12, C.glass, S.gloss, { seed: .1 }); for (const e of [-2.1, 2.1]) w.box(m, e - .15, e + .15, 0, 3.1, 2.4, 2.7, C.conc); } }
  } else if (st === S.office || st === S.glass) {
    const bay = st === S.office ? 3.1 : 1.55, step = st === S.office ? 1 : 2, fins = r2 < .55, dep = st === S.office ? .32 : .22; let main = Ws[0]; for (const w of Ws) if (w.L * (w.nz > 0 ? 1.2 : 1) > main.L * (main.nz > 0 ? 1.2 : 1)) main = w;
    for (const w of Ws) { if (w.L < 5) continue; const a = Math.ceil(w.u0 / bay), e = Math.floor((w.u0 + w.L) / bay); if (fins) for (let i = a; i <= e; i += step) { const u = i * bay - w.u0; if (u < .1 || u > w.L - .1) continue; w.box(m, u - .09, u + .09, sf(w) ? 4.4 : .2, h + .4, 0, dep, C.steel, S.paint, { bot: 0 }); } else for (let y = (sf(w) ? 7.2 : 3.6); y < h; y += st === S.office ? 7.2 : 11.4) w.box(m, 0, w.L, y - .12, y + .12, 0, .3, C.steel, S.paint); }
    const u = main.L / 2, g = Math.min(5, main.L * .2); main.box(m, u - g, u + g, 4.4, 4.9, 0, 4.2, C.steel, S.paint); for (const e of [-g + .4, g - .4]) main.box(m, u + e - .2, u + e + .2, 0, 4.4, 3.5, 3.9, C.steel, S.paint); main.box(m, u - 2.2, u + 2.2, .05, 3.3, .26, .5, C.glass, S.gloss, { seed: .1 }); main.box(m, u - g, u + g, 0, .3, 0, 5, C.conc, S.stone);
    if (rr(1) < .5) for (const e of [-3, 0, 3]) { const p = main.at(u + e, 0, 11); m.tube(p, [p[0], 11, p[2]], .07, C.steel, S.paint, 5, .04); m.quad([p[0], 10.7, p[2]], [p[0] + 2.1, 10.5, p[2] + .3], [p[0] + 2.1, 9.2, p[2] + .3], [p[0], 9.4, p[2]], e ? C.blue : C.red, S.paint); }
  } else if (st === S.retail) {
    let main = Ws[0]; for (const w of Ws) if (w.L > main.L) main = w;
    for (const w of Ws) { if (w.L < 16 || h < 9) continue; for (let u = 5 + r2 * 6; u < w.L - 9; u += 18 + 8 * rr(u)) { const k = Math.floor(rr(u, 5) * 16); w.box(m, u, u + 4.2, 5.2, Math.min(h - .8, 13.6), .05, .25, C.dark, S.paint); w.sign(q, u + .1, u + 4.1, 5.3, Math.min(h - .9, 13.5), .27, posterUV(k)); } }
    const u = main.L / 2; main.box(m, u - 5, u + 5, 4.6, 5.3, 0, 4, C.steel, S.paint); for (const e of [-4.6, 4.6]) main.box(m, u + e - .25, u + e + .25, 0, 4.6, 3.3, 3.8, C.steel, S.paint);
  } else if (st === S.shed) {
    for (const w of Ws) { if (w.L < 12) continue; for (let u = 4 + r2 * 4; u < w.L - 6; u += 17) { if (rr(u, 2) < .3) continue; w.box(m, u, u + 4.6, 0, 4.6, .02, .14, [C.blue, C.steel, C.grey][Math.floor(rr(u, 3) * 3)], S.shutter); w.box(m, u - .4, u + 5, 4.8, 4.95, 0, 1.8, C.steel, S.metal); } for (let u = 9; u < w.L; u += 12) w.box(m, u, u + .14, 0, h, .02, .16, C.steel, S.matte, { top: 0, bot: 0 }); }
    if (rc) { const c = Math.cos(rc.a), s = Math.sin(rc.a), W = Math.max(rc.w, rc.d), al = rc.w >= rc.d; for (let i = 0; i < Math.min(10, W / 11); i++) { const u = -W / 2 + (i + .5) * W / Math.min(10, W / 11), X = al ? u : 0, Z = al ? 0 : u; m.cyl(rc.cx + X * c - Z * s, h + (mapped ? Math.min(3, Math.min(rc.w, rc.d) * .06) : rc.d * .07) - .2, rc.cz + X * s + Z * c, .5, .5, .9, 8, S.metal, C.steel, { capCol: C.grey }); } }
  } else if (st === S.school) {
    let main = null; for (const w of Ws) { if (w.L > 12 && (!main || w.nz * w.L > main.nz * main.L)) main = w; if (w.L > 12) for (let y = 3.7; y < h - 1; y += 3.7) w.box(m, .1, w.L - .1, y - .16, y + .1, 0, .55, C.cream, S.matte); }
    if (main) { const u = main.L / 2; main.box(m, u - 5, u + 5, 4, 4.6, 0, 5, C.cream); for (const e of [-4.5, -1.6, 1.6, 4.5]) main.box(m, u + e - .22, u + e + .22, 0, 4, 4.2, 4.65, C.cream); main.box(m, u - 5.4, u + 5.4, 0, .45, 0, 5.8, C.conc, S.stone); main.box(m, u - 2, u + 2, .45, 3.2, .05, .16, C.glass, S.gloss, { seed: .1 }); }
  } else if (st === S.village && rc) {
    const x = rc.cx, z = rc.cz, w = rc.w, d = rc.d, c = Math.cos(rc.a), s = Math.sin(rc.a), P = (u, v) => [x + u * c - v * s, z + u * s + v * c];
    if (!mapped) { const a = P(w / 2 - 1.2, d / 2 + 6), b2 = P(w / 2 - 4.2, d / 2 + 6), g = new Wall(a, b2, 0); g.box(m, .2, 2.8, 0, 2.5, -.18, .2, C.red, S.shutter); g.box(m, 0, 3, 2.5, 2.8, -.5, .5, C.tile, S.tile); for (const e of [-.1, 2.85]) g.box(m, e, e + .25, 0, 2.5, -.25, .28, C.brick, S.brick); const p = P(-w / 2 + 1.6, d / 2 + 4.6); if (rr(1) < .6) m.box(p[0], 0, p[1], 2.6, 2.2, 2.2, rc.a, S.brick, C.brick, { roofCol: C.grey }); else m.cyl(p[0], 0, p[1], .8, .8, 1.1, 10, S.matte, C.conc); }
    const k = P(w * .3, -d * .12); m.box(k[0], h, k[1], .5, 2.4, .5, rc.a, S.brick, C.brick);
    if (rr(2) < .5) { const g = P(-w * .22, d * .22); m.tube([g[0] - .9 * c, h + 1.75, g[1] - .9 * s], [g[0] + .9 * c, h + 1.75, g[1] + .9 * s], .22, C.steel, S.paint, 6); }
  } else if (st === S.historic) {
    for (const w of Ws) { if (w.L < 7 || w.nz < .3) continue; const u = w.L / 2, y = Math.min(3.6, h - 1.2); for (const e of [-1, 1]) { const p = w.at(u + e * 1.7, y - .45, .7); m.ball(p[0], p[1], p[2], .3, lin('#d8301f'), S.lantern, 8, 6, .85); m.tube([p[0], p[1] + .25, p[2]], [p[0], y + .2, p[2]], .015, C.dark, S.matte, 3); } w.box(m, u - 1, u + 1, .1, Math.min(2.7, y - .3), .02, .12, lin('#5b1712'), S.wood); w.box(m, u - 1.5, u + 1.5, 0, .16, 0, 1, C.conc, S.stone); }
  }
  // roof plant and access huts on flat roofs
  if (rc && h > 9 && (st === S.office || st === S.glass || st === S.retail || st === S.school || (st === S.walkup && !(mapped ? r2 < .45 : est < .5)) || (st === S.tower && mapped))) {
    const c = Math.cos(rc.a), s = Math.sin(rc.a), n = Math.min(9, 2 + Math.floor(rc.w * rc.d / 260)); for (let i = 0; i < n; i++) { const u = (rr(i, 11) - .5) * rc.w * .78, v = (rr(i, 12) - .5) * rc.d * .7, X = rc.cx + u * c - v * s, Z = rc.cz + u * s + v * c, k = rr(i, 13), y = h; if (h > 26 && Math.abs(u) < rc.w * .24 && Math.abs(v) < rc.d * .3) continue;
      if (k < .35) { m.box(X, y, Z, 2.4, 1.5, 1.5, rc.a, S.shutter, C.steel, { H: 1.5 }); m.cyl(X, y + 1.5, Z, .5, .5, .2, 10, S.matte, C.dark, { capS: S.fan, capCol: C.grey }); } else if (k < .55) { m.cyl(X, y + .6, Z, 1.1, 1.1, 1.9, 10, S.paint, C.steel); for (const e of [-.7, .7]) m.box(X + e, y, Z, .15, .6, 1.4, 0, S.matte, C.grey); } else if (k < .72) { m.box(X, y, Z, 3.4, 2.5, 2.8, rc.a, S.matte, C.conc); } else if (k < .86) { m.tube([X, y, Z], [X, y + 4 + 3 * k, Z], .05, C.steel, S.paint, 4); m.tube([X - .8, y + 3.4, Z], [X + .8, y + 3.4, Z], .03, C.steel, S.paint, 3); } else { const e = [X + 5 * c, y + .5, Z + 5 * s]; m.tube([X, y + .5, Z], e, .22, C.steel, S.paint, 6); } }
  }
}

// ------------------------------------------------------------------ street furniture; a is the direction of the road
const bikeC = [lin('#e6b91e'), lin('#2f7fc4'), lin('#31a35a')];
function bike(m, x, z, a, c) { const X = Math.cos(a), Z = Math.sin(a), P = (u, y) => [x + X * u, y, z + Z * u]; for (const u of [-.52, .52]) { const o = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI * 2; o.push(P(u + Math.cos(t) * .31, .32 + Math.sin(t) * .31)); } m.path(o, .022, C.black, S.matte, 3); } m.path([P(-.52, .32), P(-.12, .32), P(.36, .74), P(-.22, .7), P(-.12, .32)], .028, c, S.paint, 4); m.path([P(.52, .32), P(.36, .98)], .028, c, S.paint, 4); m.tube([P(.36, .98)[0] - Z * .24, .98, P(.36, .98)[2] + X * .24], [P(.36, .98)[0] + Z * .24, .98, P(.36, .98)[2] - X * .24], .018, C.black, S.matte, 3); m.box(P(-.26, 0)[0], .78, P(-.26, 0)[2], .26, .07, .16, a, S.matte, C.black); m.box(P(.62, 0)[0], .72, P(.62, 0)[2], .26, .2, .3, a, S.matte, C.dark); }
function scooter(m, x, z, a, c) { const X = Math.cos(a), Z = Math.sin(a), P = (u, y, v = 0) => [x + X * u - Z * v, y, z + Z * u + X * v], b = (u, y, w, h, d, k, s = S.paint) => { const p = P(u, y); m.box(p[0], y, p[2], w, h, d, a, s, k); }; for (const u of [-.55, .6]) { const e = P(u, .22, -.05), f = P(u, .22, .05); m.tube(e, f, .22, C.black, S.matte, 9); } b(-.35, .34, .7, .32, .28, c); b(.05, .26, .45, .08, .26, C.dark); b(-.35, .68, .62, .1, .26, C.black, S.matte); m.tube(P(.55, .3), P(.36, 1.02), .04, c, S.paint, 5); b(.44, .34, .1, .46, .3, c); m.tube(P(.34, 1.03, -.28), P(.34, 1.03, .28), .02, C.black, S.matte, 4); if (hash(x, z) < .4) b(-.72, .8, .34, .32, .34, C.dark); }
export { scooter, bike };

const PROP = {
  bin(m, q, x, z, a) { for (const e of [-.3, .3]) m.box(x + Math.cos(a) * e, .12, z + Math.sin(a) * e, .5, .82, .42, a, S.paint, e < 0 ? C.green : C.grey); m.box(x, .96, z, 1.25, .08, .5, a, S.paint, C.steel); m.box(x, 0, z, .9, .12, .1, a, S.matte, C.dark); },
  bench(m, q, x, z, a) { const c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 4; i++) m.box(x - s * (i * .11 - .16), .43, z + c * (i * .11 - .16), 1.7, .045, .09, a, S.wood, C.wood); for (let i = 0; i < 3; i++) m.box(x - s * -.24, .58 + i * .13, z + c * -.24, 1.7, .09, .035, a, S.wood, C.wood); for (const e of [-.7, .7]) m.box(x + c * e, 0, z + s * e, .07, .45, .46, a, S.matte, C.dark); },
  bikes(m, q, x, z, a, r) { const n = 4 + Math.floor(r * 6), k = Math.floor(hash(x, z) * 3); for (let i = 0; i < n; i++) { const e = (i - n / 2) * .62; bike(m, x + Math.cos(a) * e, z + Math.sin(a) * e, a + Math.PI / 2 + (hash(i, r) - .5) * .22, bikeC[(k + (hash(i, x) < .2 ? 1 : 0)) % 3]); } },
  scooters(m, q, x, z, a, r) { const n = 3 + Math.floor(r * 7), P = ['#8c2a24', '#d8d6d0', '#2b2e31', '#c9c8c4', '#3f6d94', '#3a3d40', '#b98f45', '#8f9f97'].map(lin); for (let i = 0; i < n; i++) { const e = (i - n / 2) * .85; scooter(m, x + Math.cos(a) * e, z + Math.sin(a) * e, a + Math.PI / 2 + (hash(i, r) - .5) * .25, P[Math.floor(hash(i + x, z) * 6)]); } },
  cabinet(m, q, x, z, a) { m.box(x, .1, z, 1.3, 1.35, .5, a, S.paint, lin('#7f9a86')); m.box(x, 0, z, 1.4, .1, .6, a, S.stone, C.conc); m.box(x, 1.45, z, 1.42, .07, .62, a, S.paint, lin('#6f8a76')); },
  hydrant(m, q, x, z) { m.cyl(x, 0, z, .13, .13, .62, 8, S.paint, C.red); m.ball(x, .64, z, .14, C.red, S.paint, 8, 5, .8); m.tube([x - .24, .42, z], [x + .24, .42, z], .06, C.red, S.paint, 6); },
  planter(m, q, x, z, a) { m.box(x, 0, z, 2.6, .55, .9, a, S.stone, C.conc); const c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 5; i++) { const e = (i - 2) * .5; m.ball(x + c * e, .68, z + s * e, .33, C.leaf, S.matte, 7, 5, .8); if (i % 2) m.ball(x + c * e, .92, z + s * e, .14, [lin('#d6447a'), lin('#e8c33a'), lin('#d8432c')][Math.floor(hash(x, i) * 3)], S.matte, 6, 4); } },
  light(m, q, x, z, a, r) { const w = facing(x, z, a, 1.3); w.box(m, 0, 1.3, .35, 2.75, -.1, .1, C.steel, S.paint); w.box(m, .5, .8, 0, .35, -.06, .06, C.dark); const u = posterUV(Math.floor(r * 16)); w.sign(q, .07, 1.23, .45, 2.65, .115, u); q.add(w.at(.07, .45, -.115), w.at(1.23, .45, -.115), w.at(1.23, 2.65, -.115), w.at(.07, 2.65, -.115), posterUV(Math.floor(r * 53) % 16)); },
  kiosk(m, q, x, z, a, r) { const w = facing(x, z, a, 3); w.box(m, 0, 3, 0, 2.5, -1.8, 0, lin('#2f7f5a'), S.paint); w.box(m, .3, 2.7, 1, 2.05, .01, .04, C.glass, S.gloss, { seed: .9 }); w.box(m, -.3, 3.3, 2.5, 2.7, -2.1, .8, lin('#256648'), S.paint); w.sign(q, .3, 2.7, 2.05, 2.48, .05, tileUV(Math.floor(r * 24))); w.box(m, .2, 2.8, .82, .9, 0, .5, C.steel, S.paint); },
  cart(m, q, x, z, a, r) { const w = facing(x, z, a, 1.9); w.box(m, 0, 1.9, .35, 1.05, -.9, 0, C.steel, S.paint); w.sign(q, .05, 1.85, .4, .85, .02, tileUV([0, 1, 7, 12, 14, 20, 21, 77][Math.floor(r * 8)])); for (const e of [.05, 1.85]) w.box(m, e - .03, e + .03, 1.05, 2.15, -.85, -.79, C.steel, S.paint); w.box(m, -.15, 2.05, 2.15, 2.25, -1.05, .35, r < .5 ? C.red : C.blue, S.metal); for (const e of [.4, 1.5]) { const p = w.at(e, .3, .02), g = w.at(e, .3, -.04); m.tube(p, g, .3, C.black, S.matte, 9); } const p = w.at(1.35, 0, -.45); m.cyl(p[0], 1.05, p[2], .3, .3, .28, 10, S.paint, C.steel); },
  post(m, q, x, z, a) { m.cyl(x, 0, z, .24, .24, 1.35, 10, S.paint, C.green); m.cyl(x, 1.35, z, .29, .1, .2, 10, S.paint, C.green); },
  bollards(m, q, x, z, a) { for (let i = -2; i <= 2; i++) { const X = x + Math.cos(a) * i * 1.4, Z = z + Math.sin(a) * i * 1.4; m.cyl(X, 0, Z, .11, .11, .72, 7, S.stone, C.conc); m.ball(X, .74, Z, .12, C.conc, S.matte, 7, 5, .7); } },
  charger(m, q, x, z, a) { m.box(x, 0, z, .5, 1.7, .4, a, S.paint, C.white); m.box(x, 1.05, z, .34, .3, .42, a, S.glow, lin('#2fa8d8')); },
  gym(m, q, x, z, a) { const y = lin('#2f8fc4'), g = C.yellow, c = Math.cos(a), s = Math.sin(a), P = (u, v, h) => [x + u * c - v * s, h, z + u * s + v * c]; for (const u of [-3.4, 0]) { for (const e of [-.9, .9]) m.tube(P(u + e, 0, 0), P(u + e, 0, 2.2), .05, y, S.paint, 6); m.tube(P(u - .9, 0, 2.1), P(u + .9, 0, 2.1), .04, g, S.paint, 6); } for (const e of [-1.2, 1.2]) { m.tube(P(3.2 + e, -.5, 0), P(3.2 + e, 0, 1.4), .05, y, S.paint, 6); m.tube(P(3.2 + e, .5, 0), P(3.2 + e, 0, 1.4), .05, y, S.paint, 6); } m.tube(P(2, 0, 1.4), P(4.4, 0, 1.4), .05, y, S.paint, 6); for (const e of [-.4, .4]) { m.tube(P(3.2 + e, 0, 1.4), P(3.2 + e, .3, .35), .035, g, S.paint, 5); } const t = P(0, 3.4, 0); m.cyl(t[0], 0, t[2], .5, .5, .74, 10, S.stone, C.conc); for (let i = 0; i < 4; i++) { const b = P(Math.cos(i * 1.57) * 1, 3.4 + Math.sin(i * 1.57) * 1, 0); m.cyl(b[0], 0, b[2], .2, .2, .42, 8, S.stone, C.conc); } },
  play(m, q, x, z, a) { const c = Math.cos(a), s = Math.sin(a), P = (u, v, h) => [x + u * c - v * s, h, z + u * s + v * c]; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.tube(P(u, v, 0), P(u, v, 3.2), .07, C.yellow, S.paint, 6); const p = P(0, 0, 0); m.box(p[0], 1.5, p[2], 2, .12, 2, a, S.paint, C.blue); m.cyl(p[0], 3.2, p[2], 1.7, .05, 1.2, 4, S.paint, C.red, { rot: a + Math.PI / 4 }); m.band([P(1, -.35, 1.6), P(2, -.35, 1.1), P(3.4, -.35, .35), P(4, -.35, .3)], [P(1, .35, 1.6), P(2, .35, 1.1), P(3.4, .35, .35), P(4, .35, .3)], C.orange, S.paint, .06); for (let i = 0; i < 5; i++) m.tube(P(-1.1 - i * .13, -.4, 1.4 - i * .3), P(-1.1 - i * .13, .4, 1.4 - i * .3), .035, C.green, S.paint, 5); }
};
const facing = (x, z, a, w) => { const c = Math.cos(a), s = Math.sin(a); return new Wall([x - c * w / 2, z - s * w / 2], [x + c * w / 2, z + s * w / 2], 0); };
export const KINDS = ['bin', 'bench', 'bikes', 'scooters', 'cabinet', 'hydrant', 'planter', 'light', 'kiosk', 'cart', 'post', 'bollards', 'charger', 'gym', 'play', 'shelter', 'street', 'gantry'], STREET_KIND = 16, STOP_KIND = 15;

function shelter(m, q, x, z, a, text, i, r) {       // bus shelter with the stop name from the map
  const w = facing(x, z, a, 6.4), g = lin('#33566e'); w.box(m, -.2, 6.6, 2.55, 2.75, -.2, 1.7, g, S.paint); for (const u of [.1, 3.2, 6.3]) w.box(m, u - .06, u + .06, 0, 2.55, .02, .14, C.steel, S.paint); w.box(m, .2, 2.4, .35, 2.4, .04, .1, C.glass, S.gloss, { seed: .1 }); w.box(m, 2.6, 3.1, .35, 2.4, .04, .1, C.steel, S.paint);
  w.box(m, 3.4, 6.2, .3, 2.45, 0, .16, C.steel, S.paint); w.sign(q, 3.5, 4.7, .4, 2.35, .175, posterUV(Math.floor(r * 16))); w.sign(q, 4.9, 6.1, .4, 2.35, .175, posterUV(Math.floor(r * 77) % 16)); for (let k = 0; k < 3; k++) w.box(m, .5, 2.9, .42, .47, .3 + k * .14, .41 + k * .14, C.wood, S.wood);
  w.box(m, .2, 6.2, 2.78, 3.22, 1.4, 1.5, lin('#1c5f9e'), S.paint); if (text && i >= 0) { const e = text.uv(i), L = Math.min(5.6, .34 * e[4]); text.quad(q.names, w.at(3.2 + L / 2, 2.83, 1.52), w.at(3.2 - L / 2, 2.83, 1.52), w.at(3.2 - L / 2, 3.17, 1.52), w.at(3.2 + L / 2, 3.17, 1.52), e); }
}
function street(m, q, x, z, a, text, i) {           // blue street-name blade on a pole
  m.tube([x, 0, z], [x, 2.9, z], .045, C.steel, S.paint, 6); if (!text || i < 0) return; const e = text.uv(i), L = Math.min(2.6, .36 * e[4] + .3), w = facing(x + Math.cos(a) * (L / 2 + .06), z + Math.sin(a) * (L / 2 + .06), a, L), ew = Math.abs(Math.cos(a)) > .7; w.box(m, 0, L, 2.35, 2.85, -.03, .03, ew ? lin('#1c4f9c') : lin('#1c7a4a'), S.paint);
  const t = L - .3; text.quad(q.names, w.at(L - .15, 2.43, .036), w.at(.15, 2.43, .036), w.at(.15, 2.77, .036), w.at(L - .15, 2.77, .036), e); text.quad(q.names, w.at(.15, 2.43, -.036), w.at(L - .15, 2.43, -.036), w.at(L - .15, 2.77, -.036), w.at(.15, 2.77, -.036), e);
}
function gantry(m, q, x, z, a, text, i, j) {        // overhead direction board: the road being crossed, and this one
  const w = facing(x, z, a, 5.4), g = lin('#1c4f9c'); const o = w.at(-4, 0, 0); m.tube(o, [o[0], 7.4, o[2]], .16, C.steel, S.paint, 7, .12); m.tube([o[0], 7, o[2]], w.at(2.7, 7.2, -.12), .1, C.steel, S.paint, 6); w.box(m, 0, 5.4, 5.5, 8.3, -.04, .04, g, S.paint); w.box(m, .02, 5.38, 5.52, 8.28, -.09, -.045, C.steel, S.paint); w.box(m, .1, 5.3, 6.92, 6.96, .04, .05, C.white, S.paint, { sides: 0, top: 0, bot: 0 });
  if (!text) return; const put = (k, y, h) => { const e = text.uv(k), L = Math.min(3.4, h * e[4]); text.quad(q.names, w.at(2.7 + L / 2, y, .055), w.at(2.7 - L / 2, y, .055), w.at(2.7 - L / 2, y + h, .055), w.at(2.7 + L / 2, y + h, .055), e); }; put(i, 7.2, .8); put(j, 5.85, .8);
  const ar = (u, y, d) => { const P = (a, b) => w.at(u + a * d, y + b, .055), W = C.white; m.quad(P(.12, -.35), P(-.12, -.35), P(-.12, .1), P(.12, .1), W, S.paint); m.tri3(P(.32, .1), P(-.32, .1), P(0, .45), W, S.paint); }; ar(.6, 6.2, 1); ar(4.8, 6.2, 1);
}

const HEDGE = ['#3a5427', '#435e2b', '#50652f'].map(lin), FC = [lin('#c9b392'), lin('#d8d2c4'), lin('#b8b4aa')];
const RAILW = lin('#e6e8e6');
const ROCK = [lin('#a39c8c'), lin('#8b8577'), lin('#b8b1a1')], REED = [lin('#6f8a3c'), lin('#a8935a')], RAILS = lin('#aeb4b6');
function fence(m, f) {                              // plinth, piers and railings round a compound
  const [k, ax, az, bx, bz, u0] = f, w = new Wall([ax, az], [bx, bz], u0), c = FC[k]; if (k === 4) {   // street railing: white frame, white and green bars, a weighted foot every three metres
    const n = Math.max(1, Math.round(w.L / 3)); m.quad(w.at(w.L, .2, 0), w.at(0, .2, 0), w.at(0, 1.04, 0), w.at(w.L, 1.04, 0), RAILW, S.rail, .9, [0, 0, w.L, 0, w.L, .92, 0, .92]); for (const y of [.17, .94, 1.04]) w.box(m, 0, w.L, y, y + .045, -.022, .022, RAILW, S.paint); for (let i = 0; i <= n; i++) { const u = i * w.L / n; w.box(m, u - .05, u + .05, 0, 1.16, -.05, .05, RAILW, S.paint); w.box(m, u - .13, u + .13, 0, .1, -.24, .24, C.conc, S.matte); } return; }
  if (k === 5 || k === 6) {      // between main and side road: white balusters under a rounded rail; down the middle of a trunk road: two bars on low posts
    const n = Math.max(1, Math.round(w.L / (k === 5 ? 3 : 2.5))), h = k === 5 ? 1.05 : .72; if (k === 5) m.quad(w.at(w.L, .2, 0), w.at(0, .2, 0), w.at(0, .98, 0), w.at(w.L, .98, 0), RAILW, S.rail, .5, [0, .15, w.L, .15, w.L, .84, 0, .84]);
    for (const y of k === 5 ? [.16, .98] : [.36, .64]) w.box(m, 0, w.L, y, y + .07, -.035, .035, RAILW, S.paint); for (let i = 0; i <= n; i++) { const u = i * w.L / n; w.box(m, u - .055, u + .055, 0, h + .06, -.055, .055, RAILW, S.paint); if (k === 5) w.box(m, u - .14, u + .14, 0, .1, -.2, .2, C.conc, S.matte); } return; }
  if (k === 7) {      // pond edge: boulders half in the water, a tuft of reeds here and there
    for (let u = .4; u < w.L; u += .9 + 1.3 * hash(ax + u, bz)) { const a = hash(u + ax, az), b = hash(bx, u + bz), r2 = .28 + .5 * a * a, p = w.at(u, -.12, .25 + .7 * b); if (a > .2) m.ball(p[0], p[1] + .02, p[2], r2, ROCK[Math.floor(b * 3)], S.rock, 6, 5, .62); if (b > .86) for (let i = 0; i < 7; i++) { const g = w.at(u + (i - 3) * .16, -.45, 1.3 + .5 * hash(i, u)), h = 1 + .8 * hash(u, i), t = (hash(i, 3 + u) - .5) * .5; m.tube(g, [g[0] + t, g[1] + h + .3, g[2] + t], .022, i % 3 ? REED[0] : REED[1], S.matte, 3, .008); } }
    return; }
  if (k === 10 || k === 11 || k === 12) {      // reeds and bushes on a sloping river bank
    const D = [5, 2.5, 1.2][k - 10]; for (let u = .3; u < w.L; u += .75 + .5 * hash(ax + u, bz)) { const a = hash(u + ax, az), b = hash(bx, u + bz); if (Math.sin((ax + bz) * .13 + u * .21) + .9 * b > .1) for (let i = 0; i < 9; i++) { const g = w.at(u + (hash(i, u) - .5) * 1.1, -2.75, D * .78 + 1.5 * hash(i, u + 1) * Math.min(1, D / 3)), h = 1.3 + 1.2 * hash(u, i), t = hash(i, 3 + u) * 6.28, l = .25 + .45 * hash(u, i + 5), c = Math.cos(t), s = Math.sin(t), q = .05, p1 = [g[0] - s * q, g[1], g[2] + c * q], p2 = [g[0] + s * q, g[1], g[2] - c * q], p3 = [g[0] + c * l, g[1] + h, g[2] + s * l], col = REED[i % 4 ? 0 : 1]; m.tri3(p1, p2, p3, col, S.matte); m.tri3(p2, p1, p3, col, S.matte); } else if (a > .72) { const p = w.at(u, -.75 - .5 * b, D * (.18 + .35 * b)); m.ball(p[0], p[1] + .15, p[2], .45 + .6 * a * b + .2, HEDGE[Math.floor(b * 7) % 2], S.hedge, 7, 5, .7); } }
    return; }
  if (k === 8) { const n = Math.max(1, Math.round(w.L / 4)); for (const d of [-.05, .05]) for (const y of [.52, .68]) w.box(m, 0, w.L, y, y + .1, d - .025, d + .025, RAILS, S.paint); w.box(m, 0, w.L, .6, .7, -.02, .02, RAILS, S.paint); for (let i = 0; i <= n; i++) { const u = i * w.L / n; w.box(m, u - .06, u + .06, 0, .74, -.03, .03, RAILS, S.paint); } return; }      // steel guard rail
  if (k === 9) { for (let u = 1; u < w.L; u += 2.1) { const p = w.at(u, 0, 0), h = 1.35 + .4 * hash(u, ax); m.cyl(p[0], 0, p[2], .5, .12, h, 6, S.hedge, HEDGE[Math.floor(hash(u, bz) * 3)]); } return; }      // evergreens against the glare
  if (k === 3) { w.box(m, -.1, w.L + .1, 0, .72, -.42, .42, HEDGE[Math.floor(hash(ax, bz) * 3)], S.hedge, { cs: HEDGE[1], ss: S.hedge, bot: 0 }); return; } if (k === 2) { w.box(m, 0, w.L, 0, 2.2, -.12, .12, c, S.matte); w.box(m, 0, w.L, 2.2, 2.32, -.18, .18, C.tile, S.matte); return; }
  w.box(m, 0, w.L, 0, .5, -.12, .12, c, k ? S.matte : S.brick, { bot: 0 }); m.quad(w.at(w.L, .5, 0), w.at(0, .5, 0), w.at(0, 1.95, 0), w.at(w.L, 1.95, 0), C.dark, S.rail, .5, [0, -.5, w.L, -.5, w.L, .95, 0, .95]); for (let u = 0; u < w.L; u += 6) { w.box(m, u, u + .42, 0, 2.15, -.21, .21, c, k ? S.matte : S.brick, { bot: 0 }); w.box(m, u - .06, u + .48, 2.15, 2.27, -.27, .27, C.conc, S.matte, { bot: 0 }); }
}
function gate(m, q, r, text) {                      // gatehouse, lift barrier and a stone with the compound's name
  const x = r[1] / 10, z = r[2] / 10, a = r[3], W = r[4] / 10, w = facing(x, z, a + Math.PI / 2, W + 5); w.box(m, 0, .9, 0, 4.4, -.45, .45, FC[0], S.brick); w.box(m, W + 4.1, W + 5, 0, 4.4, -.45, .45, FC[0], S.brick); w.box(m, -.3, W + 5.3, 4.4, 5, -.7, .7, C.conc, S.matte); w.box(m, W + 1.6, W + 3.9, 0, 2.7, -1.5, 1.2, C.cream, S.matte); w.box(m, W + 1.7, W + 3.8, .95, 2.2, 1.21, 1.25, C.glass, S.gloss, { seed: .9 }); w.box(m, 1.2, 1.55, 0, 1.05, -.2, .2, C.orange, S.paint);
  for (let i = 0; i < Math.floor(W * .9); i++) w.box(m, 1.5 + i, 2.5 + i, .92, 1.02, -.04, .04, i % 2 ? C.white : C.red, S.paint); if (r[5] >= 0 && text) { const e = text.uv(r[5]), L = Math.min(W + 2, .56 * e[4]), c = (W + 5) / 2; w.box(m, c - L / 2 - .3, c + L / 2 + .3, 4.42, 5.12, .7, .78, lin('#6f1a12'), S.paint); text.quad(q.names, w.at(c + L / 2, 4.5, .8), w.at(c - L / 2, 4.5, .8), w.at(c - L / 2, 5.05, .8), w.at(c + L / 2, 5.05, .8), e, [255, 214, 120]); }
}

export class Detail {
  constructor(group, index, mat, atlas, street, text, shops) {
    this.g = group; this.B = index.B; this.I = index.I; this.mat = mat; this.text = text; this.cells = new Map(); this.home = new Map(); this.job = null; this.props = new Map();
    const at = (x, z, id) => { const k = Math.floor(x / 100) * 4096 + Math.floor(z / 100); (this.home.get(k) || this.home.set(k, []).get(k)).push(id); };
    this.B.forEach((b, i) => at(b[4][0][0] / 10, b[4][0][1] / 10, i)); this.I.forEach((b, i) => at(b[1] / 10, b[2] / 10, -1 - i));
    this.fence = new Map(); this.gate = new Map(); this.base = new Map(); const cell = (M, x, z, v) => { const k = Math.floor(x / 100) * 4096 + Math.floor(z / 100); (M.get(k) || M.set(k, []).get(k)).push(v); };
    const inside = (R, x, z) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if (R[i][1] > z !== R[j][1] > z && x < (R[j][0] - R[i][0]) * (z - R[i][1]) / (R[j][1] - R[i][1]) + R[i][0]) c = !c; return c; }, span = (R, k) => [Math.min(...R.map(p => p[k])), Math.max(...R.map(p => p[k]))], big = (shops || []).length ? BASES.all.map(R => [R, span(R, 0), span(R, 1)]).filter(([, a, b]) => a[1] - a[0] > 4 && b[1] - b[0] > 4) : [];
    for (const [ring, sd, mask] of shops || []) { const a = span(ring, 0), b = span(ring, 1), O = big.filter(([R, c, d]) => R !== ring && c[0] < a[1] + 1 && c[1] > a[0] - 1 && d[0] < b[1] + 1 && d[1] > b[0] - 1).map(r => r[0]), hid = p => O.some(R => inside(R, p[0], p[2])); for (const w of walls(ring)) if (w.L > 4.5 && (mask == null || mask >> w.i & 1)) { const p = w.at(w.L / 2, 0, 0); cell(this.base, p[0], p[2], [w, sd, hash(ring[0][1], ring[0][0]), hid]); } }      // shop floors of the landmarks, where no other volume stands in front
    for (const r of street || []) if (r[0] === 'fence') { let u = 0; for (let i = 2; i + 3 < r.length; i += 2) { const ax = r[i] / 10, az = r[i + 1] / 10, bx = r[i + 2] / 10, bz = r[i + 3] / 10, L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 30)); for (let j = 0; j < n; j++) { const f = j / n, g = (j + 1) / n; if (L / n > .3) cell(this.fence, ax + (bx - ax) * (f + g) / 2, az + (bz - az) * (f + g) / 2, [r[1], ax + (bx - ax) * f, az + (bz - az) * f, ax + (bx - ax) * g, az + (bz - az) * g, u + L * f]); } u += L; } } else if (r[0] === 'gate') cell(this.gate, r[1] / 10, r[2] / 10, r); else if (typeof r[0] === 'number') { const k = Math.floor(r[1] / 1000) * 4096 + Math.floor(r[2] / 1000); (this.props.get(k) || this.props.set(k, []).get(k)).push(r); }
    this.bg = atlas.bg; this.sign = new THREE.MeshStandardMaterial({ map: atlas.t, vertexColors: true, roughness: .55, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: atlas.t, emissiveIntensity: 0 }); this.on = true;
  }
  *make(k) {
    const m = new Mesher(6000), q = new Quads(); q.names = new Quads(); let n = 0;
    for (const id of this.home.get(k) || []) { if (!this.inferred && id < 0 && this.I[-1-id][7] == null) continue; dress(m, q, id >= 0 ? this.B[id] : this.I[-1 - id], id >= 0, this.bg); if (++n % 2 === 0) yield; }
    for (const r of this.props.get(k) || []) { const x = r[1] / 10, z = r[2] / 10, a = r[3], s = hash(x, z), t = KINDS[r[0]]; if (t === 'shelter') shelter(m, q, x, z, a, this.text, r[4], s); else if (t === 'street') street(m, q, x, z, a, this.text, r[4]); else if (t === 'gantry') gantry(m, q, x, z, a, this.text, r[4], r[5]); else PROP[t](m, q, x, z, a, s); if (++n % 6 === 0) yield; }
    for (const [w, sd, r2, hid] of this.base.get(k) || []) { shopsOn(w, m, q, 6, sd, this.bg, r2, hid); if (++n % 3 === 0) yield; }
    for (const f of this.fence.get(k) || []) { fence(m, f); if (++n % 12 === 0) yield; } for (const r of this.gate.get(k) || []) gate(m, q, r, this.text);
    const c = { o: [] }; if (m.ni) { const o = new THREE.Mesh(m.geometry(), this.mat); o.castShadow = o.receiveShadow = true; c.o.push(o); } yield;
    if (q.i.length) { const o = new THREE.Mesh(q.geo(), this.sign); o.receiveShadow = true; c.o.push(o); } if (q.names.i.length) c.o.push(new THREE.Mesh(q.names.geo(), this.text.mat));
    for (const o of c.o) { o.geometry.computeBoundingSphere(); this.g.add(o); } return c;
  }
  // build the nearest missing cell, a few milliseconds at a time
  update(cam, range, inferred, ms = 4, look = null) {
    this.sign.emissiveIntensity = U.uNight.value * .95;
    const on = range > 0 && cam.y < range * 1.6;
    if (this.inferred !== inferred || !on && this.on) {
      // Rebuild mixed cells with the new selection. Street furniture, mapped
      // and traced buildings remain independent of inferred building visibility.
      this.job = null;
      for (const cell of this.cells.values()) for (const o of cell.o) {
        this.g.remove(o);
        o.geometry.dispose();
      }
      this.cells.clear();
      this.inferred = inferred;
    }
    this.on = on;
    if (!on) return;
    const a = Math.floor(cam.x / 100), b = Math.floor(cam.z / 100), R = Math.ceil(range / 100), dist = (i, j) => Math.hypot(Math.max(0, Math.abs(cam.x - i * 100 - 50) - 50), Math.max(0, Math.abs(cam.z - j * 100 - 50) - 50), cam.y * .6);
    for (const [k, c] of this.cells) if (dist(c.a, c.b) > range * 1.3) { for (const o of c.o) { this.g.remove(o); o.geometry.dispose(); } this.cells.delete(k); }
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      if (!this.job) { let best = null, d0 = range; for (let i = a - R; i <= a + R; i++) for (let j = b - R; j <= b + R; j++) { const k = i * 4096 + j; if (this.cells.has(k) || (!this.home.has(k) && !this.props.has(k) && !this.fence.has(k) && !this.base.has(k))) continue; const d = dist(i, j); if (d < d0) { d0 = d; best = [k, i, j]; } } if (!best) return; this.job = { k: best[0], a: best[1], b: best[2], it: this.make(best[0]) }; }
      const r = this.job.it.next(); if (r.done) { this.cells.set(this.job.k, { ...r.value, a: this.job.a, b: this.job.b }); this.job = null; }
    }
  }
}
