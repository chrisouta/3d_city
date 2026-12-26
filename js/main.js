// Weifang in 3D: loads the data, builds both scenes, and runs camera, time of day and interface.
import { SERVICE_CARS } from './service.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { U, facadeMaterial } from './facade.js';
import { buildGround, loadLand, SHORE as SHORELAND } from './ground.js';
import { buildFabric, skirts } from './buildings.js';
import { Forest, furniture } from './nature.js';
import { Traffic, Trains, Kites, Boats, People, Walkers, gaitMaterial, parked, parkedNear, parkedRows, squareLamps, glowPoints } from './life.js';
import { buildLandmarks, buildBohai, animateLandmarks } from './landmarks.js';
import { FIELD, coastGround, coastSheds, fieldCars } from './coast.js';
import { yards } from './yards.js';
import { Meadow } from './grass.js';
import { Sky } from './sky.js';
import { BuildingIndex, TextAtlas, roofSigns, shopBoards, roadNames, lampPools, drawMini, waterTest } from './city.js';
import { Detail, Quads, signAtlas, posterUV, STREET_KIND, STOP_KIND } from './detail.js';
import { GROUND_LINES, FLOODS, flight } from './landmarks2.js';
import { Sound, Near } from './sound.js';
import { Smoke, PLUMES } from './smoke.js';
import { Birds, FLOCKS } from './birds.js';
import { ART, inPond, stationGround } from './landmarks3.js';
import { RIDES, Rider } from './rides.js';
import { Weather, WEATHER, Fireworks } from './weather.js';
import { PLACES, AREAS, GROUPS, TOUR } from './places.js';
import { ZH, SRC_ZH } from './places-zh.js';
import { tr, isZh, onLang, setLang } from './i18n.js';
import { SHOPS } from './mesher.js';
import { Post } from './post.js';

const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, f) => a + (b - a) * f, ease = t => t * t * t * (t * (t * 6 - 15) + 10), frame = () => new Promise(r => { const k = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(k); setTimeout(r, 0); }); });
const calm = matchMedia('(prefers-reduced-motion: reduce)'), coarse = matchMedia('(pointer: coarse)').matches, small = () => innerWidth < 860;

// ------------------------------------------------------------------ settings
const LEVELS = { high: { pr: 2, shadow: 4096, tree: 5200, detail: 2600, furn: 2000, cars: 1300, far: 1e9, fine: 110, close: 270, walk: 320, grass: 1, post: 1 }, medium: { pr: 1.4, shadow: 2048, tree: 3400, detail: 1500, furn: 1300, cars: 850, far: 11000, fine: 50, close: 180, walk: 180, grass: .4, post: 1 }, low: { pr: 1, shadow: 1024, tree: 1700, detail: 700, furn: 700, cars: 420, far: 6500, fine: 0, close: 0, walk: 40, grass: 0, post: 0 } };
const q = new URLSearchParams(location.hash.slice(1)), S = { world: null, mode: 'orbit', t: parseFloat(q.get('t')) || 16.7, play: false, level: 'high', auto: true, place: null, on: { names: true, traffic: true, kites: true, trees: true, inferred: true, source: false, fireworks: true }, wx: WEATHER[q.get('wx')] ? q.get('wx') : 'clear' };
S.level = coarse || (navigator.hardwareConcurrency || 8) < 6 ? 'medium' : 'high'; if (LEVELS[q.get('q')]) { S.level = q.get('q'); S.auto = false; }
let L = LEVELS[S.level];

// ------------------------------------------------------------------ renderer
const canvas = $('#view'); let R;
try { R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { fail(tr('This page needs WebGL 2, and this browser or device has it turned off.', '这个页面需要 WebGL 2，但当前浏览器或设备没有启用。')); throw e; }
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; const post = new Post(R);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 1, 2, 70000), sky = new Sky(R, scene, L.shadow);
const mat = facadeMaterial('#1f8f86'), matI = facadeMaterial('#e08a2c'), matA = facadeMaterial('#4a6fc4'), matP = facadeMaterial(null);
const ctl = new OrbitControls(cam, canvas); Object.assign(ctl, { enableDamping: true, dampingFactor: .09, minDistance: 14, maxDistance: 15000, maxPolarAngle: 1.548, screenSpacePanning: false, zoomToCursor: true, rotateSpeed: .55, zoomSpeed: 1.1, autoRotateSpeed: .32 });
ctl.listenToKeyEvents = () => {};
const worlds = {}, wx = new Weather(scene), fire = new Fireworks(scene, [[-1790, 130, 110], [2762, 330, 150], [-5400, -2790, 120]]), rider = new Rider(cam), meadow = new Meadow(R, scene); if (S.wx !== 'clear') wx.set(S.wx, true);

function fail(msg) { const l = $('#load'); l.hidden = false; l.classList.add('bad'); $('#loadmsg').textContent = msg; $('#loadbar').hidden = true; $('#retry').hidden = false; }
$('#retry').onclick = () => location.reload();

// ------------------------------------------------------------------ loading
async function getJSON(url, tick) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); if (!r.body) { const t = await r.text(); tick(t.length); return JSON.parse(t); }
  const rd = r.body.getReader(), dec = new TextDecoder(); let s = ''; for (;;) { const { done, value } = await rd.read(); if (done) break; tick(value.length); s += dec.decode(value, { stream: true }); } return JSON.parse(s + dec.decode());
}
const FILES = ['ground', 'network', 'buildings', 'atlas', 'infill', 'trees'], EXTRA = { city: ['street', 'parking'], binhai: ['coast'] }, bar = (f, m) => { $('#loadfill').style.transform = `scaleX(${clamp(f, 0, 1)})`; $('#loadbar').setAttribute('aria-valuenow', Math.round(f * 100)); if (m) $('#loadmsg').textContent = m; };

async function loadWorld(name) {
  if (name === 'city' && !worlds.city) loadLand('data/city-land.jpg'); if (name === 'binhai' && !worlds.binhai) loadLand('data/binhai-land.jpg', SHORELAND);
  if (worlds[name]) return worlds[name]; const meta = await META, files = FILES.concat(EXTRA[name]), total = files.reduce((s, f) => s + (meta.bytes?.[`${name}-${f}`] || 1e6), 0); let got = 0;
  const tick = n => { got += n; bar(.72 * got / total, tr(`Loading map data, ${(got / 1e6).toFixed(1)} of ${(total / 1e6).toFixed(1)} MB`, `正在加载地图数据：${(got / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB`)); };
  const D = Object.fromEntries(await Promise.all(files.map(async f => [f, await getJSON(`data/${name}-${f}.json`, tick)])));
  const w = { name, g: new THREE.Group(), near: [], marks: [], spin: [], signs: [] }, step = async (f, m) => { bar(f, m); await frame(); }, city = name === 'city'; w.g.visible = false; scene.add(w.g);
  for (const r of D.atlas) (Array.isArray(r[4]) ? D.buildings : D.infill).push(r); D.atlas = null;      // buildings traced from satellite photographs
  await step(.74, tr('Laying out streets and rivers', '正在铺设街道和河流')); const cg = city ? null : coastGround(D.coast); if (cg) { D.infill = D.infill.concat(coastSheds(D.coast)); D.network.push(...D.coast.filter(r => r[0] === 'pylon' || r[0] === 'power')); D.ground.push(...cg.tiles); } else D.ground.push(stationGround()); const stops = (D.street || []).filter(r => r[0] === 'stop' || r[0] === 'tact'), gr = buildGround(w.g, D.ground, D.network.concat(stops, city ? GROUND_LINES.map(l => ['line', ...l]) : []), matP, 60000, city ? null : 'north', cg?.box); w.ext = gr.ext; w.lim = cg ? [-9500, -11500, 9500, 9500] : gr.ext; w.marks = gr.marks; w.land_ = gr.land; D.ground = null;
  await step(.8, tr(`Raising ${(D.buildings.length + D.infill.length).toLocaleString('en')} buildings`, `正在建造${(D.buildings.length + D.infill.length).toLocaleString('en')}座建筑`)); w.fab = buildFabric(w.g, D.buildings, D.infill, mat, matI, matA); w.index = new BuildingIndex(D.buildings, D.infill); w.skirts = skirts(w.g, D.buildings, D.infill);
  await step(.9, tr('Building the landmarks', '正在建造地标')); const lg = new THREE.Group(); w.g.add(lg); if (city) { SHOPS.on = w.shops = []; const l = buildLandmarks(lg, mat, D.network); SHOPS.on = null; w.spin = l.spin; w.signs = l.signs; w.land = l; } else { const l = buildBohai(lg, mat, D.coast); w.spin = l.spin; w.signs = l.signs; } w.lg = lg;
  await step(.93, tr('Planting trees and lighting streets', '正在种树、点亮路灯')); w.forest = new Forest(w.g, D.trees, city); const fu = furniture(w.g, D.network, matP); w.near = fu.near; const wet = waterTest(D.network), shut = (x, z) => wet(x, z) || !!w.index.at(x, z) || city && (inPond(x, z) || kiteSq(x, z)), sites = city ? CROWD : SHORE, sq = squareLamps(w.g, sites.filter(a => a[0] !== 470 && a[0] !== 330 && a[0] !== 610), matP, (x, z) => shut(x, z) || city && x > -2314 && x < -2236 && z > -816 && z < -740); if (city) w.smoke = new Smoke(w.g, PLUMES); w.birds = new Birds(w.g, FLOCKS[city ? 'city' : 'binhai']); w.wet = wet; w.roadsNear = new Near(fu.lamps); w.treesNear = new Near(D.trees.flatMap(r => { const o = []; for (let i = 2; i < r.length; i += 9) o.push([r[0] * 500 + r[i], r[1] * 500 + r[i + 1]]); return o; })); w.pools = lampPools(w.g, fu.lamps.concat(sq, city ? FLOODS.concat((D.street || []).filter(r => r[0] === 'yard' && r[1] === 11).map(r => [r[2] / 10, r[3] / 10, 0, 24, .9])) : [])); const text = new TextAtlas(), street = D.street || [], names = (street[0] || []).slice(1); for (const n of names) text.id(n); w.roads = roadNames(w.g, D.network, text);
  w.detail = new Detail(w.g, w.index, matP, signAtlas(8), street, names.length ? text : null, w.shops); SHOPS.all = []; if (city) { const q = new Quads(), P = w.land.names.store.userData.posters; P.forEach((r, i) => q.add(...r, posterUV((i * 5 + 1) % 16))); w.land.names.store.add(new THREE.Mesh(q.geo(), w.detail.sign)); } if (city) { w.biz = street.filter(r => r[0] === 'biz'); w.boards = shopBoards(w.g, w.biz, new TextAtlas({ h: 2048, cols: 5, row: 48, font: 36, gap: 40, weight: 800 }), Quads, matP); w.roof = roofSigns(w.g, D.buildings, new TextAtlas({ h: 2048, cols: 3, row: 64, font: 46, gap: 54, weight: 900 }), Quads, matP); }
  { const n = fu.lamps.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3); fu.lamps.forEach(([x, z, a], i) => { p.set([x + Math.cos(a) * 2.2, 8.9, z + Math.sin(a) * 2.2], i * 3); c.set([1, .72, .4], i * 3); }); w.lampPts = pts(p, c, 5); w.g.add(w.lampPts); }
  { const b = w.fab.beacons, p = [], c = []; for (let i = 0; i < b.length; i += 9) { p.push(b[i], b[i + 1], b[i + 2]); c.push(1, .07, .04); } if (city) for (const [x, y, z] of [[2653, 137, 646], [2894, 137, 643], [1512, 169, -329], [-1385, 145, 17.5]]) { p.push(x, y, z); c.push(1, .07, .04); } w.beacon = pts(new Float32Array(p), new Float32Array(c), 9); w.g.add(w.beacon); }
  await step(.97, tr('Starting traffic and kites', '正在安排车流和风筝')); w.traffic = new Traffic(w.g, D.network, matP, city ? L.cars : Math.round(L.cars * .16), [0, 0], stops); w.trains = new Trains(w.g, D.network, matP); w.cars = parked(w.g, D.network.concat(street.filter(r => r[0] === 'pcar'), city ? parkedRows(D.parking.concat(street.filter(r => r[0] === 'kerb').map(r => [...r.slice(1), 1]))).concat(SERVICE_CARS) : fieldCars()), matP); const yd = street.filter(r => r[0] === 'yard'); if (yd.length) w.yards = yards(w.g, yd, matP); const gait = gaitMaterial(matP); w.people = new People(w.g, sites, gait, (x, z) => shut(x, z) || w.traffic.road(x, z)); w.walk = new Walkers(w.g, w.traffic, gait, city ? L.walk : 12, shut); Kites.facade = matP;
  const kg = new THREE.Group(); w.g.add(kg); w.kites = new Kites(kg, city ? [[-1455, 222, 55, 1], [2762, 330, 105, 1], [-1455, 222, 60], [-1805, -560, 30], [2762, 330, 110], [-1455, 222, 70]] : BEACH, city ? 66 : 54);
  const rv = D.network.filter(r => r[0] === 'river').map(r => { const o = []; for (let i = 1; i + 1 < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return o; }).filter(r => r.length > 1); if (city && rv[0]) { const c = rv[0].filter(p => p[1] > -1100 && p[1] < 560); w.boats = new Boats(w.g, [c.map(p => [p[0] + 9, p[1]]), c.slice().reverse().map(p => [p[0] - 9, p[1]])], matP); }
  w.names = D.buildings.filter(b => b[3] && !/^\d+\s*#?号?楼|^[A-Z]?\d+#|车库|车间|入口/.test(b[3])).map(b => { const r = b[4][0]; let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; } return { n: b[3], x: x / r.length / 5, z: z / r.length / 5, y: b[1] / 10 + 5 }; });
  w.signs2 = new Map(); for (const r of street) { const k = r[0] === STREET_KIND ? 1 : r[0] === STOP_KIND ? 4 : r[0] === 'gate' ? 5 : 0, g = k === 5 ? 1 : 0, n = k && names[g ? r[5] : r[4]]; if (n) { const q = k + n; (w.signs2.get(q) || w.signs2.set(q, []).get(q)).push([r[1] / 10, r[2] / 10]); } }
  w.mini = drawMini(D.network, 200, w.ext, 2); worlds[name] = w; bar(1, tr('Ready', '准备好了')); await frame(); return w;
}
// squares and lanes with people on them: centre x, z, half-width, half-depth, count
const kiteSq = (x, z) => { const u = x + 1451.8, r = Math.hypot(u, z - 244.8); return r < 31 || r < 46 && Math.abs(u) > .6 * r; };      // the raised terrace and its hedges
const CROWD = [[-1451.8, 244.8, 19, 19, 30, .32], [-1455, 222, 60, 60, 90], [-1400, 372, 60, 8, 30], [-1722, -66, 9, 20, 46], [2762, 330, 140, 120, 230], [-2272, -752, 34, 8, 14], [-2322, -806, 5, 14, 14], [-2330, -712, 60, 5, 40], [-2205, -690, 5, 60, 40], [-2835, 1095, 45, 30, 90], [2640, -790, 90, 90, 130], [2560, -626, 60, 6, 50], [8070, -5575, 50, 30, 40], [8088, -5690, 30, 14, 24], [-1800, -330, 6, 60, 50], [2590, 775, 20, 8, 20], [-5525, -2230, 80, 12, 40], [-2447, -739, 50, 2.4, 60], [-740, 5262, 12, 60, 26], [-2620, -766, 8, 18, 12], [-2038, 700, 30, 40, 26]];
const SHORE = [[-58, -15, 13, 34, 34], [66, 22, 14, 44, 46], [470, 380, 90, 90, 150], [470, 528, 60, 12, 60], [470, 190, 14, 30, 40], [330, 380, 9, 60, 46], [610, 380, 9, 60, 46]];
const BEACH = [[...FIELD, 70, 1], [...FIELD, 95], [...FIELD, 100, 1], [...FIELD, 110]];
function pts(p, c, size) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = new THREE.Points(g, glowPoints(size)); m.frustumCulled = false; return m; }
const META = fetch('data/meta.json').then(r => r.json()).catch(() => ({}));

async function show(name) {
  const veil = $('#load'); if (S.world === name) return; hideTip(); const fresh = !worlds[name]; veil.hidden = false; veil.classList.remove('gone'); if (S.world) { veil.classList.add('swap'); await new Promise(r => setTimeout(r, calm.matches ? 0 : 320)); }
  try { await loadWorld(name); } catch (e) { console.error(e); fail(tr('The map data did not load. Check the connection, then try again.', '地图数据没有加载成功。请检查网络后重试。')); throw e; }
  for (const k in worlds) worlds[k].g.visible = k === name; S.world = name; W = worlds[name]; meadow.setWorld(name, W.land_, W.skirts, name !== 'city', W.lg); ctl.maxDistance = name === 'city' ? 15000 : 7000; buildLabels(); drawMap(true); document.querySelectorAll('#worlds button').forEach(b => b.setAttribute('aria-pressed', b.value === name)); applyLayers(); cullAt = 0; if (fresh) await settle();
  veil.classList.add('gone'); setTimeout(() => { if (veil.classList.contains('gone')) veil.hidden = true; }, 700);
}
async function settle() { for (let i = 0; i < 3; i++) await frame(); }

// ------------------------------------------------------------------ camera
let nameAt = 0, W = null, fly = null, cullAt = 0, lift = 0; const lifted = () => small() && S.place && !$('#card').hidden ? .25 : 0;
function shiftView(dt) { const k = lifted(); if (lift === k) return; lift = Math.abs(lift - k) < .002 || calm.matches ? k : lift + (k - lift) * Math.min(1, dt * 4); if (lift) cam.setViewOffset(innerWidth, innerHeight, 0, lift * innerHeight, innerWidth, innerHeight); else cam.clearViewOffset(); }
 const V = new THREE.Vector3(), V2 = new THREE.Vector3(), keys = new Set(), look = { yaw: 0, pitch: 0 };
const poseOf = p => { const v = p.view, a = v.az * Math.PI / 180, e = v.el * Math.PI / 180, wide = small() ? (cam.aspect < .8 ? 1.55 : cam.aspect < 1.15 ? 1.22 : 1) : clamp(.95 / ((innerWidth - ($('#places').hidden ? 330 : 590)) / innerHeight), 1, 1.9), d = v.d * wide; return { T: new THREE.Vector3(p.pos[0], v.ty, p.pos[2]), d, az: a, el: e }; };
function poseNow() { const T = ctl.target.clone(), o = V.copy(cam.position).sub(T), d = Math.max(1, o.length()); return { T, d, az: Math.atan2(o.x, -o.z), el: Math.asin(clamp(o.y / d, -1, 1)) }; }
function setPose(p) { ctl.target.copy(p.T); cam.position.set(p.T.x + Math.sin(p.az) * Math.cos(p.el) * p.d, Math.max(1.7, p.T.y + Math.sin(p.el) * p.d), p.T.z - Math.cos(p.az) * Math.cos(p.el) * p.d); cam.lookAt(p.T); }
function flyTo(p, secs) { hideTip(); if (S.mode === 'fly') setMode('orbit'); const a = poseNow(), far = a.T.distanceTo(p.T); let da = (p.az - a.az) % (Math.PI * 2); if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2; ctl.autoRotate = false; return new Promise(done => { if (calm.matches) { setPose(p); done(true); return; } fly?.done(false); fly = { a, p, da, far, t: 0, T: secs || clamp(2 + far / 1300, 2.2, 6.5), done }; }); }
function stepFly(dt) { const f = fly; f.t = Math.min(1, f.t + dt / f.T); const e = ease(f.t), h = Math.sin(Math.PI * e), up = Math.min(1, f.far / 1500); setPose({ T: V2.lerpVectors(f.a.T, f.p.T, e), d: Math.exp(mix(Math.log(f.a.d), Math.log(f.p.d), e)) + f.far * .42 * h, az: f.a.az + f.da * e, el: mix(f.a.el, f.p.el, e) + .3 * h * up }); if (f.t >= 1) { fly = null; f.done(true); } }

function setMode(m) {
  if (m === S.mode) return; if (S.mode === 'ride') endRide(); hideTip(); const was = S.mode; S.mode = m; document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.value === m)); ctl.enabled = m !== 'fly' && m !== 'ride'; $('#pad').hidden = m !== 'fly'; document.body.classList.toggle('flying', m === 'fly'); $('#hint').textContent = hintText(); if (m !== 'ride') { showHint(); showRides(false); }
  if (m === 'fly') { fly?.done(false); fly = null; ctl.autoRotate = false; cam.getWorldDirection(V); look.yaw = Math.atan2(V.x, -V.z); look.pitch = Math.asin(V.y); }
  if (was === 'fly' || was === 'ride') { cam.getWorldDirection(V); const d = V.y < -.02 ? clamp(-cam.position.y / V.y, 20, 1600) : 160; ctl.target.copy(cam.position).addScaledVector(V, d); if (ctl.target.y < 0) ctl.target.y = 0; }
  if (was === 'ride' && m === 'orbit') { const p = poseNow(), y = cam.position.y; flyTo({ T: new THREE.Vector3(cam.position.x + V.x * 24, y < 40 ? 4 : y * .8, cam.position.z + V.z * 24), d: Math.max(90, y * .9), az: p.az, el: .4 }, 1.8); }       // step back from the vehicle
  if (m === 'tour') startTour(); else if (was === 'tour') stopTour();
}
function board(r) { stopAuto(); return (async () => { if (S.world !== r.world) { closeCard(); await show(r.world); if (r.world === 'binhai') setPose({ T: new THREE.Vector3(0, 60, 0), d: 700, az: .4, el: .3 }); } if (S.mode === 'fly' || S.mode === 'tour') setMode('orbit'); closeCard(); if (small()) closePanels(); S.on.traffic = true; if (S.ride) endRide(); S.ride = r; setMode('ride'); rider.start(r, W, T, calm.matches); showRides(false); $('#hint').textContent = hintText(); showHint(); markRides(); })(); }
function endRide() { S.ride = null; rider.stop(); markRides(); }
const HINT = { orbit: coarse ? ['Drag to turn, two fingers to move and zoom, tap a building', '拖动旋转，双指移动和缩放，点按建筑查看信息'] : ['Drag to turn, right-drag to move, scroll to zoom, click a building', '拖动旋转，右键拖动平移，滚轮缩放，点击建筑查看信息'], fly: coarse ? ['Drag to look, use the pad to move', '拖动转头，用按键移动'] : ['Drag to look, W A S D to move, Q and E for height, Shift to go faster', '拖动转头，W A S D 移动，Q、E 升降，Shift 加速'], tour: ['Touch the scene to stop the tour', '点一下画面可停止导览'], ride: coarse ? ['Drag to look around, Ride to change or leave', '拖动环顾四周，点“乘坐”更换或离开'] : ['Drag to look around, Esc to leave', '拖动环顾四周，按 Esc 离开'] };
const hintText = () => S.mode === 'ride' && S.ride ? tr(S.ride.name + '. ', S.ride.zh + '：') + tr(...HINT.ride) : S.mode === 'tour' && tour ? tr(`Tour, stop ${tour.i + 1} of ${TOUR.length}. Touch the scene to stop.`, `导览：第${tour.i + 1}站，共${TOUR.length}站。点一下画面可停止。`) : HINT[S.mode] ? tr(...HINT[S.mode]) : '';
let hintT; function showHint() { const h = $('#hint'); h.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('on'), 6500); }

const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'Escape') { if (document.body.classList.contains('bare')) { bare(false); return; } if (S.mode === 'ride') { setMode('orbit'); return; } showRides(false); closePanels(); closeCard(); hideTip(); return; } if (typing()) return; const k = e.key.toLowerCase(); if (/^(w|a|s|d|q|e|shift|arrow(up|down|left|right))$/.test(k)) { keys.add(k); if (k.startsWith('arrow') && (document.activeElement === canvas || document.activeElement === document.body)) e.preventDefault(); else if (k.startsWith('arrow')) keys.delete(k); } });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
const held = (...k) => k.some(x => keys.has(x)) ? 1 : 0;
function move(dt) {
  if (S.mode === 'ride') return; const f = held('w', 'arrowup') - held('s', 'arrowdown'), r = held('d', 'arrowright') - held('a', 'arrowleft'), u = held('e') - held('q'); if (!f && !r && !u && S.mode !== 'fly') return;
  if (S.mode === 'fly') {
    const p = cam.position, sp = clamp(7 + p.y * .85, 7, 1400) * (held('shift') ? 3 : 1) * dt, cp = Math.cos(look.pitch), sy = Math.sin(look.yaw), cy = Math.cos(look.yaw), x = p.x + (sy * cp * f + cy * r) * sp, z = p.z + (-cy * cp * f + sy * r) * sp, y = clamp(p.y + (Math.sin(look.pitch) * f + u) * sp, 1.7, 9000), hit = W.index.at(x, z, S.on.inferred);
    if (!hit || y > hit.h + 1) p.set(x, y, z); else if (y > p.y) p.y = y; const e = W.lim; p.x = clamp(p.x, e[0] - 2500, e[2] + 2500); p.z = clamp(p.z, e[1] - 2500, e[3] + 2500); cam.rotation.set(look.pitch, -look.yaw, 0, 'YXZ'); ctl.target.set(p.x + sy * 60, Math.max(0, p.y - 10), p.z - cy * 60);
  } else { stopAuto(); const o = V.copy(cam.position).sub(ctl.target), d = o.length(), h = Math.hypot(o.x, o.z) || 1, k = d * .75 * dt, fx = -o.x / h, fz = -o.z / h, dx = (fx * f - fz * r) * k, dz = (fz * f + fx * r) * k; ctl.target.x += dx; ctl.target.z += dz; cam.position.x += dx; cam.position.z += dz; if (u) cam.position.addScaledVector(o.normalize(), u * k); }
}
const stopAuto = () => { if (S.mode === 'ride') return; ctl.autoRotate = false; if (fly) { const f = fly; fly = null; f.done(false); } if (S.mode === 'tour') setMode('orbit'); };

// pointer: distinguish a click from a drag; drive looking around in fly mode
let down = null; canvas.addEventListener('pointerdown', e => { canvas.focus({ preventScroll: true }); stopAuto(); hideTip(); down = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY, id: e.pointerId }; if (S.mode === 'fly' || S.mode === 'ride') canvas.setPointerCapture(e.pointerId); showRides(false); if (small()) closePanels(); });
canvas.addEventListener('pointermove', e => { if (!down || (S.mode !== 'fly' && S.mode !== 'ride') || e.pointerId !== down.id) return; const k = .0032; if (S.mode === 'ride') { rider.look.yaw -= (e.clientX - down.lx) * k; rider.look.pitch = clamp(rider.look.pitch + (e.clientY - down.ly) * k, -1.2, 1.2); down.lx = e.clientX; down.ly = e.clientY; return; } look.yaw -= (e.clientX - down.lx) * k; look.pitch = clamp(look.pitch + (e.clientY - down.ly) * k, -1.5, 1.35); down.lx = e.clientX; down.ly = e.clientY; });
canvas.addEventListener('pointerup', e => { if (down && e.button === 0 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && performance.now() - down.t < 450) pick(e.clientX, e.clientY); down = null; }); canvas.addEventListener('pointercancel', () => { down = null; });
canvas.addEventListener('wheel', e => { if (S.mode === 'ride') return; if (S.mode === 'tour' || fly) stopAuto(); ctl.autoRotate = false; if (S.mode === 'fly') { cam.getWorldDirection(V); cam.position.addScaledVector(V, -Math.sign(e.deltaY) * clamp(cam.position.y * .12, 2, 200)); cam.position.y = Math.max(1.7, cam.position.y); } }, { passive: true });
canvas.addEventListener('dblclick', e => { ndc(e.clientX, e.clientY); const o = ray.ray.origin, d = ray.ray.direction; if (d.y >= -.01 || S.mode === 'ride') return; const t = -o.y / d.y, n = poseNow(); if (t > 20000) return; if (S.mode !== 'fly') flyTo({ ...n, T: new THREE.Vector3(o.x + d.x * t, 4, o.z + d.z * t), d: Math.max(120, n.d * .45) }, 1.6); });
for (const b of document.querySelectorAll('#pad button')) { const k = b.value, on = e => { e.preventDefault(); keys.add(k); }, off = () => keys.delete(k); b.addEventListener('pointerdown', on); for (const n of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(n, off); b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') on(e); }); b.addEventListener('keyup', off); }

const ray = new THREE.Raycaster(); function ndc(x, y) { const r = canvas.getBoundingClientRect(); ray.setFromCamera({ x: (x - r.left) / r.width * 2 - 1, y: 1 - (y - r.top) / r.height * 2 }, cam); }
// names float over the scene but let drags through; a tap or click finds the name under the pointer
const labelAt = (x, y) => S.on.names ? labels.find(l => { if (!l.id || l.e.style.visibility === 'hidden') return false; const r = l.e.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }) : null; let hot = null, hotAt = 0;
canvas.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons || e.timeStamp < hotAt) return; hotAt = e.timeStamp + 60; const l = labelAt(e.clientX, e.clientY); if (l !== hot) { hot?.e.classList.remove('hot'); l?.e.classList.add('hot'); hot = l; canvas.style.cursor = l ? 'pointer' : ''; } });
function pick(x, y) { const l = labelAt(x, y); if (l) { stopAuto(); goto(l.id); return; }
 
  ndc(x, y); const b = W.index.ray(ray.ray.origin, ray.ray.direction, S.on.inferred), h = ray.intersectObject(W.lg, true).filter(i => !i.object.userData.sign)[0], o = cam.position, db = b ? Math.hypot(b.x - o.x, b.y - o.y, b.z - o.z) : 1e9;
  if (h && h.distance < db) { let m = null, d = 1e9; for (const p of PLACES) if ((p.world || 'city') === W.name) { const k = Math.hypot(p.pos[0] - h.point.x, p.pos[2] - h.point.z) - (p.id === 'culture' ? 60 : 0); if (k < d) { d = k; m = p; } } if (m && d < 260) { openCard(m); return; } }
  if (b) tip(b, x, y);
}
const KIND_ZH = { 'Walk-up apartments': '多层住宅', 'Apartment tower': '高层住宅', Offices: '办公楼', 'Glass tower': '玻璃幕墙高楼', Shops: '商铺', 'Industrial hall': '厂房', 'School or public building': '学校或公共建筑', 'Village house': '民房', 'Traditional building': '传统建筑', Building: '建筑', 'Under construction': '在建', Villa: '别墅' };
function tip(b, x, y) { const t = $('#tip'); t.replaceChildren(); if (b.name) { const n = el('strong', 'zh', b.name); n.lang = 'zh'; t.append(n); } t.append(el('span', '', tr(`${b.kind}, ${b.mapped && b.doc ? '' : 'about '}`, `${KIND_ZH[b.kind] || b.kind}，${b.mapped && b.doc ? '高' : '高约'}`) + (b.h < 20 ? b.h.toFixed(1) : Math.round(b.h)) + tr(' m', '米'))); t.append(el('small', b.mapped ? 'm' : b.traced ? 'a' : 'i', b.traced ? tr('Outline traced from satellite photos, height estimated from them', '轮廓取自卫星影像，高度据影像估计') : b.mapped ? (b.doc ? tr('Footprint from OpenStreetMap, height on record', '轮廓来自 OpenStreetMap，高度有记录') : tr('Footprint from OpenStreetMap, height estimated', '轮廓来自 OpenStreetMap，高度为估计')) : tr('Inferred: fills an unmapped block, not a surveyed building', '推断：用来填补地图空白，不对应实际建筑'))); t.hidden = false; const w = t.offsetWidth, h = t.offsetHeight; t.style.left = clamp(x + 12, 8, innerWidth - w - 8) + 'px'; t.style.top = clamp(y - h - 12, 8, innerHeight - h - 8) + 'px'; }
function hideTip() { $('#tip').hidden = true; }

// ------------------------------------------------------------------ a link to exactly this view: letters, digits and hyphens only
const WX = Object.keys(WEATHER), b36 = n => Math.max(0, Math.round(n)).toString(36); let linkId = '';
function viewId() { const deg = 180 / Math.PI; let p; if (S.mode === 'fly' || S.mode === 'ride') { cam.getWorldDirection(V); const d = Math.min(300, 40 + cam.position.y); p = { T: cam.position.clone().addScaledVector(V, d), d, az: Math.atan2(-V.x, V.z), el: Math.asin(clamp(-V.y, -1, 1)) }; } else p = poseNow(); return 'v-' + [S.world === 'city' ? 'c' : 'b', b36(p.T.x + 3e4), b36(p.T.y + 500), b36(p.T.z + 3e4), b36(p.d), b36(((p.az * deg) % 360 + 360) % 360 * 10), b36(p.el * deg * 10 + 900), b36(S.t * 10), WX.indexOf(S.wx)].join('-'); }
function readView(id) { const m = /^v-([cb])-(\w+)-(\w+)-(\w+)-(\w+)-(\w+)-(\w+)-(\w+)-(\d)$/.exec(id); if (!m) return null; const n = m.slice(2, 9).map(s => parseInt(s, 36)), r = Math.PI / 1800; if (n.some(v => !Number.isFinite(v) || v > 1e5)) return null; return { world: m[1] === 'c' ? 'city' : 'binhai', pose: { T: new THREE.Vector3(n[0] - 3e4, n[1] - 500, n[2] - 3e4), d: Math.max(5, n[3]), az: n[4] * r, el: (n[5] - 900) * r }, t: n[6] / 10 % 24, wx: WX[+m[9]] || 'clear' }; }
async function openLink(v) { if (S.mode !== 'orbit') setMode('orbit'); fly?.done(false); fly = null; closeCard(); dropPin(); S.t = v.t; S.wx = v.wx; $('#weather').value = S.wx; wx.set(S.wx, true); if (S.world !== v.world) await show(v.world); setPose(v.pose); sky.setTime(S.t, true); }
$('#link').onclick = async () => { linkId = viewId(); let framed = true, ok = false; try { framed = self.top !== self; } catch { /* another origin */ } try { location.replace('#' + linkId); } catch { /* sandboxed */ } if (!framed) try { await navigator.clipboard.writeText(location.href); ok = true; } catch { /* refused */ } $('#linked').textContent = ok ? tr('Link copied.', '链接已复制。') : tr('This view is now in the page’s address. Copy the address to share it.', '当前视角已写入网址，复制网址即可分享。'); };

const bare = on => { if (small()) closePanels(); document.body.classList.toggle('bare', on); (on ? $('#back') : $('#b-layers')).focus({ preventScroll: true }); }; $('#bare').onclick = () => bare(true); $('#back').onclick = () => bare(false);

// ------------------------------------------------------------------ sound, off until asked for
const sound = new Sound(), HALLS = PLACES.filter(p => ['chenghuang', 'jinquan', 'guandi', 'yuqing'].includes(p.id)).map(p => [p.pos[0], p.pos[2]]); fire.hear = d => sound.boom(d);
$('#sound').onchange = async e => { const ok = await sound.set(e.target.checked); if (!ok) { e.target.checked = false; $('#linked').textContent = tr('This browser did not allow sound.', '浏览器没有允许播放声音。'); } };
document.addEventListener('visibilitychange', () => { if (sound.c && sound.on) document.hidden ? sound.c.suspend() : sound.c.resume(); });
function hear(now) { const p = cam.position, city = S.world === 'city'; let crowd = 0; for (const a of city ? CROWD : SHORE) crowd = Math.max(crowd, 1.3 - Math.hypot(a[0] - p.x, a[1] - p.z) / 150); sound.update(now, { x: p.x, y: p.y, z: p.z, h: S.t, night: sky.night, rain: wx.now.rain, coast: !city, water: W.wet, roads: W.roadsNear, trees: W.treesNear, crowd: S.on.traffic ? crowd : 0, temples: city ? HALLS : [[1e6, 1e6]] }); }

// ------------------------------------------------------------------ cards, list, tour
const TAG = { src: [['on the source page', '见来源页面'], ['Read on the linked page', '已在所附网页上核对']], rep: [['reported', '据报道'], ['Seen in search results, not checked on the page itself', '仅见于搜索结果，未打开原网页核对']], map: [['from the map', '地图数据'], ['Measured from OpenStreetMap', '取自 OpenStreetMap']], est: [['estimate', '估计'], ['Judged from photographs', '根据照片判断']] };
function openCard(p) {
  S.place = p; const c = $('#card'), b = $('#cardbody'); b.replaceChildren(); const h = el('h2', 'zh', p.zh); h.lang = 'zh'; const z = isZh() ? ZH[p.id] : null, en = el('p', 'en', p.en); en.lang = 'en'; b.append(h, en, el('p', 'txt', z ? z[0] : p.text)); const d = el('dl'); for (const [i, [ke, ve, s]] of p.facts.entries()) { const [k, v] = z?.[1][i] || [ke, ve]; const r = el('div'); r.append(el('dt', '', k)); const dd = el('dd', '', v), t = el('span', 'tag t-' + s, tr(...TAG[s][0])); t.title = tr(...TAG[s][1]); dd.append(t); r.append(dd); d.append(r); } b.append(d);
  if (p.src.length) { const s = el('p', 'src', tr('Sources: ', '来源：')); p.src.forEach(([n, u], i) => { const a = el('a', '', tr(n, SRC_ZH[n] || n)); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; if (i) s.append(tr(', ', '、')); s.append(a); }); b.append(s); }
  if (S.mode !== 'tour' && !q.has('still') && location.hash !== '#' + p.id) try { location.replace('#' + p.id); } catch { /* sandboxed */ }
  c.hidden = false; document.body.classList.add('carded'); b.scrollTop = 0; document.querySelectorAll('#list button').forEach(x => x.toggleAttribute('aria-current', x.value === p.id));
}
function closeCard() { $('#card').hidden = true; S.place = null; document.body.classList.remove('carded'); document.querySelectorAll('#list button').forEach(x => x.removeAttribute('aria-current')); if (S.mode === 'tour') setMode('orbit'); }
async function goto(id, o = {}) { const p = PLACES.find(q => q.id === id); if (!p) return; dropPin(); const w = p.world || 'city'; if ((S.mode === 'tour' && !o.tour) || S.mode === 'ride') setMode('orbit'); if (S.world !== w) { await show(w); setPose({ ...poseOf(p), d: 1500, el: .5 }); } if (S.mode === 'fly') setMode('orbit'); openCard(p); if (small()) closePanels(); if (o.jump) { setPose(poseOf(p)); return; } const ok = await flyTo(poseOf(p), o.secs); if (ok && !calm.matches) ctl.autoRotate = true; return ok; }
addEventListener('hashchange', () => { const id = location.hash.slice(1), v = readView(id); if (W && v && id !== linkId) { openLink(v); return; } if (W && id !== S.place?.id && PLACES.some(p => p.id === id)) goto(id); });
$('#cardx').onclick = closeCard; $('#cardgo').onclick = () => S.place && goto(S.place.id);

function buildList() { $('#list').replaceChildren(); for (const [g, n, nz] of GROUPS) { const s = el('section'), u = el('ul'); s.append(el('h3', '', tr(n, nz)), u); for (const p of PLACES.filter(p => p.g === g)) { const b = el('button'); b.type = 'button'; b.value = p.id; const z = el('span', 'zh', p.zh); z.lang = 'zh'; b.append(z, el('span', 'en', p.en)); b.onclick = () => goto(p.id); const li = el('li'); li.append(b); u.append(li); } $('#list').append(s); } }
buildList();

// search over places, named buildings and streets, in Chinese, pinyin or English
let bookOf = null; const flat = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.\s·-]/g, '');
async function book() {
  if (bookOf) return bookOf; const en = await fetch('data/city-names.json').then(r => r.ok ? r.json() : {}).catch(() => ({})), o = [], c = worlds.city; for (const p of PLACES) o.push({ k: 0, zh: p.zh, en: p.en, py: en[p.zh], go: () => goto(p.id) });
  if (c) { const seen = new Set(PLACES.map(p => p.zh)); for (const [q, l] of c.signs2) { const n = q.slice(1); const [mx, mz] = l.reduce((a, q) => [a[0] + q[0] / l.length, a[1] + q[1] / l.length], [0, 0]); l.sort((a, b) => Math.hypot(a[0] - mx, a[1] - mz) - Math.hypot(b[0] - mx, b[1] - mz)); o.push({ k: +q[0], zh: n, en: en[n] || '', x: l[0][0], z: l[0][1], y: 7 }); } for (const n of c.names) if (!seen.has(n.n)) { seen.add(n.n); o.push({ k: 2, zh: n.n, en: en[n.n] || '', x: n.x, z: n.z, y: n.y }); } for (const [zh, e, x, z, y] of ART) o.push({ k: 7, zh, en: e, x, z, y, d: 42 }); const roads = o.filter(e => e.k === 1), by = (x, z) => roads.reduce((m, r) => { const d = Math.hypot(r.x - x, r.z - z); return d < m[0] ? [d, r] : m; }, [700, null])[1]; for (const b of c.biz) o.push({ k: 6, near: by(b[2] / 10, b[3] / 10), zh: b[1], en: en[b[1]] || '', x: b[2] / 10, z: b[3] / 10, y: 4, d: 36, az: Math.atan2(Math.cos(b[4]), -Math.sin(b[4])) }); for (const [zh, e, x, , z, r] of AREAS) if (r < 3.5) o.push({ k: 3, zh, en: e, x, z, y: 40, d: 2200 }); }
  for (const e of o) e.s = flat(e.zh + '|' + e.en + (e.py ? '|' + e.py : '')); return bookOf = o;
}
const find = $('#find'), found = $('#found'), WHAT = [['Place', '地点'], ['Street', '街道'], ['Building', '建筑'], ['District', '区域'], ['Bus stop', '公交站'], ['Estate or campus', '小区或校园'], ['Shop or service', '商店或服务'], ['Public art', '公共艺术']]; let pin = null, hits = [];
async function search() {
  const t = flat(find.value); if (!t) { found.hidden = true; $('#list').hidden = false; find.removeAttribute('aria-activedescendant'); return; } const b = await book(); if (flat(find.value) !== t) return;
  hits = b.map(e => { const i = e.s.indexOf(t); return i < 0 ? null : [(i === 0 || e.s[i - 1] === '|' ? 0 : 10) + e.k + e.s.length / 100, e]; }).filter(Boolean).sort((a, c) => a[0] - c[0]).slice(0, 40).map(a => a[1]); $('#list').hidden = true; found.hidden = false; found.replaceChildren(); if (!hits.length) { found.append(el('p', 'none', tr('Nothing on this map matches. Try a street or building name in Chinese or pinyin.', '地图上没有找到。可以换个街道或建筑名称，也可以输入拼音。'))); return; }
  const u = el('ul'); for (const h of hits) { const li = el('li'), bt = el('button'), z = el('span', 'zh', h.zh); bt.type = 'button'; z.lang = 'zh'; bt.append(z, el('span', 'en', isZh() ? WHAT[h.k][1] + (h.near ? `，近${h.near.zh}` : '') : (h.en ? `${h.en}, ` : '') + (h.near ? `near ${h.near.en || h.near.zh}` : h.en ? WHAT[h.k][0].toLowerCase() : WHAT[h.k][0]))); bt.onclick = () => pickHit(h); li.append(bt); u.append(li); } found.append(u);
}
async function pickHit(h) {
  dropPin(); if (h.go) { if (small()) closePanels(); h.go(); return; } if (S.mode !== 'orbit') setMode('orbit'); if (S.world !== 'city') await show('city'); closeCard(); if (small()) closePanels(); const zh = el('span', 'zh', h.zh), e = el('div', 'lb pin'); zh.lang = 'zh'; e.append(zh); if (h.en) e.append(el('span', 'en', h.en)); e.style.visibility = 'hidden'; box.append(e); pin = { e, pos: [h.x, h.y + 3, h.z], r: 0, w: 0, h: 0, on: false }; labels.push(pin);
  const n = poseNow(), d = h.d || clamp(h.y * 5, 130, 620); stopAuto(); const ok = await flyTo({ T: new THREE.Vector3(h.x, Math.min(60, h.y * .4), h.z), d, ...openView(h, d, n.az) }); if (ok && !calm.matches) ctl.autoRotate = true;
}
function openView(h, d, az) {      // turn or climb until no building stands between the camera and the find
  if (h.az != null) {       // a shop front: stand in the street before it, closer or higher if something is in the way
    const nx = Math.sin(h.az), nz = -Math.cos(h.az), o = new THREE.Vector3(h.x + nx * 1.6, h.y, h.z + nz * 1.6), v = new THREE.Vector3(); for (const D of [34, 22, 14, 9]) for (const el of [.12, .3, .5]) for (const k of [.3, -.3, .7, -.7, 0, 1.05, -1.05]) { const z = h.az + k; v.set(Math.sin(z) * Math.cos(el), Math.sin(el), -Math.cos(z) * Math.cos(el)); const t = W.index.ray(o, v, S.on.inferred); if (!t || Math.hypot(t.x - o.x, t.z - o.z) > D + 3) return { az: z, el, d: D }; } return { az: h.az, el: .9, d: 16 };
  }
  if (h.d > 1000) return { az, el: .6 }; const a = new THREE.Vector3(), b = new THREE.Vector3(h.x, h.y + 1.5, h.z); for (const el of [.36, .52, .75]) for (const k of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.2, -2.2, 3.1]) { const z = az + k; a.set(Math.sin(z) * Math.cos(el), Math.sin(el), -Math.cos(z) * Math.cos(el)); const t = W.index.ray(b, a, S.on.inferred); if (!t || Math.hypot(t.x - b.x, t.z - b.z) > d || Math.hypot(t.x - b.x, t.z - b.z) < 1) return { az: z, el }; } return { az, el: 1 };
}
function dropPin() { if (!pin) return; pin.e.remove(); labels = labels.filter(l => l !== pin); pin = null; }
find.oninput = search; find.onfocus = () => { book(); }; find.onkeydown = e => { if (e.key === 'Enter' && hits[0] && find.value) { e.preventDefault(); pickHit(hits[0]); } else if (e.key === 'Escape' && find.value) { e.stopPropagation(); find.value = ''; search(); } else if (e.key === 'ArrowDown') { e.preventDefault(); (found.hidden ? $('#list') : found).querySelector('button')?.focus(); } };

let tour = null; async function startTour() { const my = tour = { i: 0 }; for (; my.i < TOUR.length; my.i++) { if (tour !== my) return; const p = PLACES.find(q => q.id === TOUR[my.i]); $('#hint').textContent = hintText(); showHint(); my.t0 = S.t; my.t1 = p.t < S.t - .2 && my.i ? p.t + 24 : p.t; my.k = 0; const ok = await goto(p.id, { tour: true }); if (tour !== my) return; if (!ok && !calm.matches) { setMode('orbit'); return; } my.k = 1; await new Promise(r => setTimeout(r, 8500)); } if (tour === my) setMode('orbit'); }
function stopTour() { tour = null; }

// ------------------------------------------------------------------ labels
let labels = [], pool = []; const box = $('#labels');
function buildLabels() {
  box.replaceChildren(); labels = []; pin = null; const mk = (tag, c, zh, en, pos, r) => { const e = el(tag, c), z = el('span', 'zh', zh); z.lang = 'zh'; e.append(z); if (en) e.append(el('span', 'en', en)); e.style.visibility = 'hidden'; box.append(e); return { e, pos, r, w: 0, h: 0, on: false }; };
  for (const p of PLACES) if ((p.world || 'city') === W.name) { const l = mk('button', 'lb r' + p.r, p.zh, p.en, p.pos, p.r); l.id = p.id; l.e.type = 'button'; l.e.tabIndex = -1; labels.push(l); }
  if (W.name === 'city') for (const [z, e, x, y, k, r] of AREAS) labels.push(mk('div', 'ar' + (/河/.test(z) ? ' wt' : ''), z, e, [x, y, k], r + .5)); pool = []; for (let i = 0; i < 26; i++) { const l = mk('div', 'bn', '', '', [0, 0, 0], 4); l.free = true; pool.push(l); labels.push(l); }
  for (const l of labels) { l.w = l.e.offsetWidth; l.h = l.e.offsetHeight; }
}
const REACH = r => r <= 1 ? 13000 : r <= 2 ? 4200 : r <= 2.5 ? 16000 : r <= 3 ? 1500 : r <= 3.5 ? 6000 : 620; let walls = []; const taken = [], UI = ['#sign', '#worlds', '#places', '#tools', '#layers', '#about', '#card', '#corner', '#bar', '#rides'];
function placeLabels(now) {
  if (!S.on.names) return; const w = innerWidth, h = innerHeight, p = cam.position;
  if (now > nameAt) { nameAt = now + 450; walls = UI.map(s => $(s).getBoundingClientRect()).filter(r => r.width).map(r => [r.left, r.top, r.right, r.bottom]); const near = p.y > 420 ? [] : W.names.map(n => [Math.hypot(n.x - p.x, n.z - p.z), n]).filter(a => a[0] < 620).sort((a, b) => a[0] - b[0]).slice(0, pool.length); pool.forEach((l, i) => { const n = near[i]?.[1]; l.free = !n; if (n && l.n !== n) { l.n = n; l.pos = [n.x, n.y, n.z]; l.e.firstChild.textContent = n.n; l.w = 0; } }); }
  const c = []; for (const l of labels) { if (l.free) { l.v = null; continue; } V.set(...l.pos); const d = V.distanceTo(p); V.project(cam); l.v = null; if (V.z > 1 || V.z < -1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.05 || d > REACH(l.r) * clamp(p.y / 150, l.id && l.id === S.place?.id ? 1 : .11, 1) || (l.r === 2.5 && d < 1500) || (l.r === 3.5 && d < 700)) continue; l.v = [(V.x + 1) / 2 * w, (1 - V.y) / 2 * h, d]; l.key = (l.id && l.id === S.place?.id ? 0 : l.r * 1e5) + d - (l.on ? 900 : 0); c.push(l); }
  c.sort((a, b) => a.key - b.key); taken.length = 0; taken.push(...walls); const max = small() ? 14 : 34; let n = 0;
  for (const l of c) { if (!l.w) { l.w = l.e.offsetWidth; l.h = l.e.offsetHeight; } const [x, y] = l.v, b = [x - l.w / 2 - 5, y - l.h - 12, x + l.w / 2 + 5, y + 2]; if (n >= max || b[0] < -12 || b[2] > w + 12 || taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) { l.v = null; continue; } taken.push(b); n++; }
  for (const l of labels) { const v = !!l.v; if (v) l.e.style.transform = `translate(${(l.v[0] - l.w / 2).toFixed(1)}px,${(l.v[1] - l.h - 10).toFixed(1)}px)`; if (v !== l.on) { l.on = v; l.e.style.visibility = v ? 'visible' : 'hidden'; } }
}

// ------------------------------------------------------------------ minimap
const mini = $('#mini'), mc = mini.getContext('2d'); let mapAt = 0;
function drawMap(force) { if (!W || (!force && mini.offsetParent === null)) return; const c = W.mini; if (mini.width !== c.width) { mini.width = c.width; mini.height = c.height; mini.style.aspectRatio = c.width + '/' + c.height; } mc.drawImage(c, 0, 0); const e = W.ext, k = c.width / (e[2] - e[0]), T = ctl.target, px = (cam.position.x - e[0]) * k, pz = (cam.position.z - e[1]) * k; cam.getWorldDirection(V); const a = Math.atan2(V.z, V.x), r = clamp(cam.position.distanceTo(T) * k * 1.3, 26, 90);
  mc.fillStyle = 'rgba(195,52,31,.28)'; mc.beginPath(); mc.moveTo(px, pz); mc.arc(px, pz, r, a - .42, a + .42); mc.fill(); mc.fillStyle = '#c3341f'; mc.strokeStyle = '#fffaf0'; mc.lineWidth = 3; mc.beginPath(); mc.arc(px, pz, 8, 0, 7); mc.stroke(); mc.fill(); if (S.place) { mc.fillStyle = '#e2b243'; mc.strokeStyle = '#3a2a08'; mc.lineWidth = 2; mc.beginPath(); mc.arc((S.place.pos[0] - e[0]) * k, (S.place.pos[2] - e[1]) * k, 6, 0, 7); mc.fill(); mc.stroke(); } }
mini.onclick = e => { const r = mini.getBoundingClientRect(), x = mix(W.ext[0], W.ext[2], (e.clientX - r.left) / r.width), z = mix(W.ext[1], W.ext[3], (e.clientY - r.top) / r.height), n = poseNow(); if (S.mode === 'ride') setMode('orbit'); if (S.mode === 'fly') { cam.position.x = x; cam.position.z = z; cam.position.y = Math.max(cam.position.y, 160); return; } stopAuto(); flyTo({ T: new THREE.Vector3(x, 0, z), d: clamp(n.d, 700, 2600), az: n.az, el: clamp(n.el, .4, 1) }); };

// ------------------------------------------------------------------ interface
const clock = t => { t = ((t % 24) + 24) % 24; const m = Math.floor(t * 60 / 5) * 5; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const range = $('#time'); let shown = ''; function syncTime() { const c = clock(S.t); if (document.activeElement !== range || S.play || tour) range.value = S.t; if (c !== shown) { shown = c; $('#clock').textContent = c; range.setAttribute('aria-valuetext', c); } }
range.oninput = () => { S.t = parseFloat(range.value); setPlay(false); syncTime(); }; const setPlay = v => { S.play = v; $('#play').setAttribute('aria-pressed', v); $('#play').setAttribute('aria-label', v ? tr('Stop time', '停止时间') : tr('Run time forward', '播放时间')); }; $('#play').onclick = () => setPlay(!S.play);
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => b.value === 'ride' ? showRides($('#rides').hidden) : setMode(b.value === S.mode && S.mode === 'tour' ? 'orbit' : b.value));
const rideBtn = $('#modes button[value=ride]'); function showRides(v) { $('#rides').hidden = !v; rideBtn.setAttribute('aria-expanded', v); nameAt = 0; if (v) { hideTip(); if (small()) closePanels(); } }
function markRides() { document.querySelectorAll('#rides button[value]').forEach(b => b.toggleAttribute('aria-current', b.value === S.ride?.id)); $('#leave').hidden = !S.ride; }
function buildRides() { $('#ridelist').replaceChildren(); for (const r of RIDES) { const b = el('button'), z = el('span', 'zh', r.zh); z.lang = 'zh'; b.type = 'button'; b.value = r.id; b.append(...isZh() ? [el('strong', '', r.zh), el('small', '', r.noteZh)] : [el('strong', '', r.name), z, el('small', '', r.note)]); b.onclick = () => board(r); $('#ridelist').append(b); } markRides(); }
buildRides(); $('#leave').onclick = () => { setMode('orbit'); showRides(false); }; $('#ridex').onclick = () => { showRides(false); rideBtn.focus(); }; document.querySelectorAll('#worlds button').forEach(b => b.onclick = async () => { if (S.mode !== 'orbit') setMode('orbit'); if (b.value === S.world) return; b.value === 'binhai' ? goto('eye') : (closeCard(), await show('city'), setPose(HOME), ctl.update()); });
const panels = { places: $('#places'), layers: $('#layers'), about: $('#about') }; function toggle(k, v) { for (const n in panels) { const on = n === k ? (v ?? panels[n].hidden) : (small() || (n !== 'places' && k !== 'places') ? false : !panels[n].hidden); panels[n].hidden = !on; $(`#b-${n}`).setAttribute('aria-expanded', on); } paneled(); } function closePanels() { for (const n in panels) if (small() || n !== 'places') { panels[n].hidden = true; $(`#b-${n}`).setAttribute('aria-expanded', 'false'); } paneled(); }
function paneled() { document.body.classList.toggle('paneled', Object.values(panels).some(p => !p.hidden)); nameAt = 0; }
for (const n in panels) { $(`#b-${n}`).onclick = () => toggle(n); panels[n].querySelector('.x').onclick = () => { toggle(n, false); $(`#b-${n}`).focus(); }; }
document.querySelectorAll('#layers input[value]').forEach(i => { i.checked = S.on[i.value]; i.onchange = () => { S.on[i.value] = i.checked; applyLayers(); }; });
function applyLayers() { if (!W) return; box.hidden = !S.on.names; for (const m of W.fab.i) m.visible = S.on.inferred; U.uTint.value = S.on.source ? 1 : 0; $('#key').hidden = !S.on.source; W.roads.visible = S.on.names; cullAt = 0; }
$('#weather').value = S.wx; $('#weather').onchange = e => { S.wx = e.target.value; wx.set(S.wx, calm.matches); };
$('#quality').value = S.auto ? 'auto' : S.level; $('#quality').onchange = e => { S.auto = e.target.value === 'auto'; setLevel(S.auto ? S.level : e.target.value); slow = 0; };
function setLevel(l) { S.level = l; L = LEVELS[l]; sky.sun.shadow.mapSize.set(L.shadow, L.shadow); sky.sun.shadow.map?.dispose(); sky.sun.shadow.map = null; cullAt = 0; resize(); }
function resize() { const w = innerWidth, h = innerHeight; R.setPixelRatio(Math.min(devicePixelRatio || 1, L.pr)); R.setSize(w, h, false); cam.aspect = w / h; cam.clearViewOffset(); lift = 0; cam.updateProjectionMatrix(); nameAt = 0; } addEventListener('resize', resize);
const showStat = () => META.then(m => { if (!m.buildingsMapped) return; const k = v => (v / 1e4).toFixed(1), t = v => (Math.round(v / 1000) * 1000).toLocaleString('en'); for (const e of document.querySelectorAll('.stat')) e.textContent = e.closest('[data-lang=zh]') ? `${m.buildingsMapped}栋建筑采用 OpenStreetMap 的轮廓，约${k(m.buildingsTraced)}万处轮廓按卫星影像描出，另有约${k(m.buildingsInferred)}万栋是推断出来的。` : `${m.buildingsMapped.toLocaleString('en')} buildings use footprints from OpenStreetMap, about ${t(m.buildingsTraced)} outlines were traced from satellite photos, and about ${t(m.buildingsInferred)} buildings are inferred.`; }); showStat();

// ------------------------------------------------------------------ language
const langBtn = $('#b-lang'), markLang = () => { langBtn.textContent = tr('中文', 'English'); langBtn.lang = tr('zh-CN', 'en'); }; markLang(); setPlay(S.play); langBtn.onclick = () => setLang(isZh() ? 'en' : 'zh');
onLang(() => { markLang(); buildList(); buildRides(); setPlay(S.play); hideTip(); $('#linked').textContent = ''; $('#hint').textContent = hintText(); if (find.value) search(); if (S.place) openCard(S.place); for (const l of labels) l.w = 0; nameAt = 0; });

// ------------------------------------------------------------------ frame loop
function cull() {
  const p = cam.position, d = (m, r) => Math.hypot(m.userData.cx - p.x, m.userData.cz - p.z, p.y * .7) < r + 700; for (const m of W.marks) m.visible = d(m, L.detail * 1.7); for (const m of W.near) m.visible = d(m, L.furn); for (const m of W.yards || []) m.visible = S.on.inferred && d(m, L.detail * .8); for (const m of W.skirts) m.visible = S.on.inferred && d(m, L.detail); for (const m of W.cars) { m.visible = S.on.traffic && !m.userData.near && d(m, L.furn * .5); if (m.visible) { m.geometry = d(m, -60) ? m.userData.lo : m.userData.far; m.castShadow = d(m, L.fine ? 80 : -250); } } for (const m of W.fab.d) m.visible = d(m, L.detail) && (S.on.inferred || true); for (const m of W.fab.m) m.visible = d(m, L.far); for (const m of W.fab.i) m.visible = S.on.inferred && d(m, L.far); if (!S.on.inferred) for (const m of W.fab.d) m.visible = false;
}
const focus = new THREE.Vector3(-1470, 0, 40); let wxN = 0;
function movers(dt) { const p = cam.position; animateLandmarks(W.spin, T, dt); W.traffic.update(dt, p, sky.night, S.on.traffic, focus, T); parkedNear(W.cars, p, S.on.traffic, L.fine > 100 ? 130 : L.fine ? 90 : 0); W.trains.update(dt); W.kites.update(dt, S.on.kites || S.ride?.id === 'kite', sky.night); W.boats?.update(dt, T); W.people.update(dt, p, S.on.traffic); W.walk.update(dt, p, S.on.traffic, L.close ? 330 : 0); }
let last = performance.now(), T = 0, busy = false, slow = 0, fN = 0, fT = 0, shadowTick = 0;
function tick(now) {
  requestAnimationFrame(tick); if (!W || document.hidden || S.hold) { last = now; return; } draw(now);
}
function draw(now) {
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(.1, raw); last = now; T += dt;
  if (S.play) S.t = (S.t + dt * .4) % 24; if (tour && tour.t1 != null) { if (fly) S.t = mix(tour.t0, tour.t1, ease(fly.t)) % 24; else if (tour.k) S.t = tour.t1 % 24; }
  if (wx.update(dt, cam, sky, sky.night, R.domElement.height) && ++wxN % 9 === 0) sky.setTime(S.t, true);
  shiftView(dt); if (S.mode === 'ride') { movers(dt); rider.update(dt, W, T); } else if (fly) stepFly(dt); else { move(dt); if (S.mode !== 'fly') { ctl.update(dt); const e = W.lim, t = ctl.target, ox = clamp(t.x, e[0], e[2]) - t.x, oz = clamp(t.z, e[1], e[3]) - t.z; if (ox || oz) { t.x += ox; t.z += oz; cam.position.x += ox; cam.position.z += oz; } if (t.y < 0) t.y = 0; if (cam.position.y < 1.7) cam.position.y = 1.7; } }
  const y = cam.position.y, nr = clamp((y - 2) * .03, .35, 40), clr = S.mode === 'ride' ? Math.min(nr, .7) : S.mode === 'fly' ? nr : Math.min(nr, cam.position.distanceTo(ctl.target) * .05); if (Math.abs(cam.near - clr) > clr * .06) { cam.near = clr; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  sky.setTime(S.t); sky.u.uTime.value = T; const n = sky.night, h = S.t; U.uNight.value = n; U.uTime.value = T; U.uLate.value = h > 21.5 ? clamp((h - 21.5) / 3, 0, .85) : h < 5 ? .85 : h < 7 ? .85 - (h - 5) * .35 : 0; scene.fog.density = 1.12e-4 / (1 + y / 1900) * (1 + n * .35) * (1 + (wx.now.fog - 1) / (1 + y / 2600));
  const D = cam.position.distanceTo(ctl.target); if (S.mode === 'fly' || S.mode === 'ride') { cam.getWorldDirection(V); V2.set(cam.position.x + V.x * Math.min(300, 60 + y), 0, cam.position.z + V.z * Math.min(300, 60 + y)); } else V2.copy(ctl.target); focus.copy(V2); sky.follow(V2, clamp((S.mode === 'fly' || S.mode === 'ride' ? 160 + y * 1.4 : D * .95), 110, 3400));
  if (now > cullAt) { cullAt = now + 180; cull(); W.forest.fineAt = L.fine; busy = W.forest.update(cam.position, L.tree, S.on.trees); }
  meadow.update(cam, S.on.trees ? L.grass : 0); W.detail.update(cam.position, L.close, S.on.inferred, fly ? 2 : 4); if (S.mode !== 'ride') movers(dt); hear(now); W.birds.update(T, n, S.on.traffic && wx.now.rain < .3, cam.position.y, scene.fog); W.smoke?.update(T, n, R.domElement.height, scene.fog); fire.update(T, S.on.fireworks && S.t >= 20 && S.t < 21, R.domElement.height, cam.position); { const k = .16 + .84 * (1 - n); W.roads.material.color.setRGB(.86 * k, .84 * k, .76 * k); } for (const s of W.signs) s.material.emissiveIntensity = .12 + n * s.userData.sign;
  W.pools.visible = n > .03; W.pools.material.uniforms.uOn.value = n; W.lampPts.visible = n > .03; W.lampPts.material.opacity = n * .5 / (1 + y / 900); W.beacon.visible = n > .1; W.beacon.material.opacity = n * (.35 + .65 * Math.pow(.5 + .5 * Math.sin(T * 2.6), 3));
  R.shadowMap.autoUpdate = false; if (L.shadow > 2048 || ++shadowTick % 2 === 0 || fly) R.shadowMap.needsUpdate = true; post.render(scene, cam, n, L.post); placeLabels(now); syncTime(); if (now > mapAt) { mapAt = now + 90; drawMap(); }
  if (S.auto && raw < 1 && !busy) { fT += raw; if (++fN >= 80) { const a = fT / fN; fN = fT = 0; if (a > .036) { if (++slow >= 2 && S.level !== 'low') { slow = 0; setLevel(S.level === 'high' ? 'medium' : 'low'); } } else slow = 0; } }
}

// ------------------------------------------------------------------ start
const HOME = { T: new THREE.Vector3(-1470, 30, 40), d: 760, az: 214 * Math.PI / 180, el: .3 };
(async () => {
  resize(); sky.setTime(S.t, true); syncTime(); if (small()) toggle('places', false); else toggle('places', true); $('#pad').hidden = true;
  await Promise.race([Promise.all([document.fonts?.load('900 40px "Noto Serif SC"', '潍坊世界风筝博物馆奎文门鸢飞鱼跃通济潍县战役胜利纪念国际金融大厦大酒店纪环球中心剧院富华市泰华城杨家埠民间艺术观园'), document.fonts?.load('40px "Ma Shan Zheng"', '潍坊')]).catch(() => 0), new Promise(r => setTimeout(r, 3000))]);
  requestAnimationFrame(tick); const id = q.get('place') || location.hash.slice(1), p = PLACES.find(a => a.id === id), v = readView(id); await show(p?.world || v?.world || 'city'); if (v) { linkId = id; await openLink(v); } else if (p) { await goto(id, { jump: true }); } else if (calm.matches || q.has('still')) setPose(HOME); else { setPose({ ...HOME, d: 3600, el: .62, az: HOME.az - .7 }); flyTo(HOME, 5.5).then(ok => { if (ok) ctl.autoRotate = true; }); }
  ctl.update(); $('#hint').textContent = hintText(); showHint(); window.weifang = { sound, S, board, RIDES, rider, wx, fire, get T() { return T; }, goto, setPose, poseOf, HOME, ctl, cam, scene, R, THREE, U, setMode, show, draw, get W() { return W; }, ready: true };
})();
