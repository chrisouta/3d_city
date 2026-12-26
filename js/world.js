// Build one independent map, including the tile cache and simulated traffic.
import { SERVICE_CARS } from './service.js';
import * as THREE from 'three';
import { buildGround, loadLand, SHORE as SHORELAND } from './ground.js';
import { CityTiles } from './tiles.js';
import { loadData } from './data.js';
import { Forest, furniture } from './nature.js';
import {
  Traffic,
  Trains,
  Kites,
  Boats,
  People,
  Walkers,
  gaitMaterial,
  parked,
  parkedRows,
  squareLamps,
  glowPoints,
} from './life.js';
import { buildLandmarks, buildBohai } from './landmarks.js';
import { FIELD, coastGround, coastSheds, fieldCars } from './coast.js';
import {
  BuildingIndex,
  TextAtlas,
  roofSigns,
  shopBoards,
  roadNames,
  lampPools,
  drawMini,
  waterTest,
} from './city.js';
import { Detail, Quads, signAtlas, posterUV, STREET_KIND, STOP_KIND } from './detail.js';
import { GROUND_LINES, FLOODS } from './landmarks2.js';
import { Near } from './sound.js';
import { Smoke, PLUMES } from './smoke.js';
import { Birds, FLOCKS } from './birds.js';
import { inPond, stationGround } from './landmarks3.js';
import { tr } from './i18n.js';
import { SHOPS } from './mesher.js';

export const LEVELS = {
  high: {
    pr: 2,
    shadow: 4096,
    tree: 5200,
    detail: 2600,
    furn: 2000,
    cars: 1300,
    far: 1e9,
    fine: 110,
    close: 270,
    walk: 320,
    grass: 1,
    post: 1,
  },
  medium: {
    pr: 1.4,
    shadow: 2048,
    tree: 3400,
    detail: 1500,
    furn: 1300,
    cars: 850,
    far: 11000,
    fine: 50,
    close: 180,
    walk: 180,
    grass: 0.4,
    post: 1,
  },
  low: {
    pr: 1,
    shadow: 1024,
    tree: 1700,
    detail: 700,
    furn: 700,
    cars: 420,
    far: 6500,
    fine: 0,
    close: 0,
    walk: 40,
    grass: 0,
    post: 0,
  },
};

export function setDensity(w, level) {
  const city = w.name === 'city';
  w.traffic.setCount(city ? level.cars : Math.round(level.cars * 0.16));
  w.walk.setCount(city ? level.walk : 12);
}

export async function buildWorld({
  name,
  center,
  level,
  inferred,
  scene,
  mat,
  matI,
  matA,
  matP,
  frame,
  bar,
  invalidate,
}) {
  if (name === 'city') loadLand('data/city-land.jpg');
  if (name === 'binhai') loadLand('data/binhai-land.jpg', SHORELAND);
  const D = await loadData(name, center, level.tree, bar);
  const w = { name, g: new THREE.Group(), near: [], marks: [], spin: [], signs: [] },
    step = async (f, m) => {
      bar(f, m);
      await frame();
    },
    city = name === 'city';
  w.g.visible = false;
  scene.add(w.g);
  await step(0.74, tr('Laying out streets and rivers', '正在铺设街道和河流'));
  const cg = city ? null : coastGround(D.coast);
  if (cg) {
    D.infill = D.infill.concat(coastSheds(D.coast));
    D.network.push(...D.coast.filter((r) => r[0] === 'pylon' || r[0] === 'power'));
    D.ground.push(...cg.tiles);
  } else D.ground.push(stationGround());
  w.tiles = new CityTiles(
    w.g,
    D.buildings,
    D.infill,
    D.street || [],
    { m: mat, i: matI, a: matA, d: mat, di: matI, yard: matP },
    invalidate
  );
  w.tiles.update(center, level, inferred, true);
  const stops = (D.street || []).filter((r) => r[0] === 'stop' || r[0] === 'tact'),
    gr = buildGround(
      w.g,
      D.ground,
      D.network.concat(stops, city ? GROUND_LINES.map((l) => ['line', ...l]) : []),
      matP,
      60000,
      city ? null : 'north',
      cg?.box
    );
  w.ext = gr.ext;
  w.lim = cg ? [-9500, -11500, 9500, 9500] : gr.ext;
  w.marks = gr.marks;
  w.land_ = gr.land;
  D.ground = null;
  await step(
    0.8,
    tr(
      `Raising ${(D.buildings.length + D.infill.length).toLocaleString('en')} buildings`,
      `正在建造${(D.buildings.length + D.infill.length).toLocaleString('en')}座建筑`
    )
  );
  w.index = new BuildingIndex(D.buildings, D.infill);
  await step(0.9, tr('Building the landmarks', '正在建造地标'));
  const lg = new THREE.Group();
  w.g.add(lg);
  if (city) {
    w.shops = [];
    let budget = performance.now() + 35;
    const pause = async () => {
      if (performance.now() < budget) return;
      SHOPS.on = null;
      if (globalThis.scheduler?.yield) await scheduler.yield();
      else await new Promise((resolve) => setTimeout(resolve, 0));
      budget = performance.now() + 35;
      SHOPS.on = w.shops;
    };
    SHOPS.on = w.shops;
    try {
      w.land = await buildLandmarks(lg, mat, D.network, pause);
      w.spin = w.land.spin;
      w.signs = w.land.signs;
    } finally {
      SHOPS.on = null;
    }
  } else {
    const l = buildBohai(lg, mat, D.coast);
    w.spin = l.spin;
    w.signs = l.signs;
  }
  w.lg = lg;
  await step(0.93, tr('Planting trees and lighting streets', '正在种树、点亮路灯'));
  w.treesNear = new Near([]);
  w.regions = D.regions;
  w.forest = new Forest(w.g, D.trees, city, w.treesNear);
  const fu = furniture(w.g, D.network, matP);
  w.near = fu.near;
  const wet = waterTest(D.network),
    shut = (x, z) => wet(x, z) || !!w.index.at(x, z) || (city && (inPond(x, z) || kiteSq(x, z))),
    sites = (w.sites = city ? CROWD : SHORE),
    sq = squareLamps(
      w.g,
      sites.filter((a) => a[0] !== 470 && a[0] !== 330 && a[0] !== 610),
      matP,
      (x, z) => shut(x, z) || (city && x > -2314 && x < -2236 && z > -816 && z < -740)
    );
  if (city) w.smoke = new Smoke(w.g, PLUMES);
  w.birds = new Birds(w.g, FLOCKS[city ? 'city' : 'binhai']);
  w.wet = wet;
  w.roadsNear = new Near(fu.lamps);
  w.pools = lampPools(
    w.g,
    fu.lamps.concat(
      sq,
      city
        ? FLOODS.concat(
            (D.street || [])
              .filter((r) => r[0] === 'yard' && r[1] === 11)
              .map((r) => [r[2] / 10, r[3] / 10, 0, 24, 0.9])
          )
        : []
    )
  );
  const text = new TextAtlas(),
    street = D.street || [],
    names = (street[0] || []).slice(1);
  for (const n of names) text.id(n);
  w.roads = roadNames(w.g, D.network, text);
  await frame();
  w.detail = new Detail(w.g, w.index, matP, signAtlas(8), street, names.length ? text : null, w.shops);
  SHOPS.all = [];
  if (city) {
    const q = new Quads(),
      P = w.land.names.store.userData.posters;
    P.forEach((r, i) => q.add(...r, posterUV((i * 5 + 1) % 16)));
    w.land.names.store.add(new THREE.Mesh(q.geo(), w.detail.sign));
  }
  if (city) {
    w.biz = street.filter((r) => r[0] === 'biz');
    w.boards = shopBoards(
      w.g,
      w.biz,
      new TextAtlas({ h: 2048, cols: 5, row: 48, font: 36, gap: 40, weight: 800 }),
      Quads,
      matP
    );
    w.roof = roofSigns(
      w.g,
      D.buildings,
      new TextAtlas({ h: 2048, cols: 3, row: 64, font: 46, gap: 54, weight: 900 }),
      Quads,
      matP
    );
  }
  {
    const n = fu.lamps.length,
      p = new Float32Array(n * 3),
      c = new Float32Array(n * 3);
    fu.lamps.forEach(([x, z, a], i) => {
      p.set([x + Math.cos(a) * 2.2, 8.9, z + Math.sin(a) * 2.2], i * 3);
      c.set([1, 0.72, 0.4], i * 3);
    });
    w.lampPts = pts(p, c, 5);
    w.g.add(w.lampPts);
  }
  {
    const b = w.tiles.beacons,
      p = [],
      c = [];
    for (let i = 0; i < b.length; i += 9) {
      p.push(b[i], b[i + 1], b[i + 2]);
      c.push(1, 0.07, 0.04);
    }
    if (city)
      for (const [x, y, z] of [
        [2653, 137, 646],
        [2894, 137, 643],
        [1512, 169, -329],
        [-1385, 145, 17.5],
      ]) {
        p.push(x, y, z);
        c.push(1, 0.07, 0.04);
      }
    w.beacon = pts(new Float32Array(p), new Float32Array(c), 9);
    w.g.add(w.beacon);
  }
  await step(0.97, tr('Starting traffic and kites', '正在安排车流和风筝'));
  w.traffic = new Traffic(
    w.g,
    D.network,
    matP,
    city ? LEVELS.high.cars : Math.round(LEVELS.high.cars * 0.16),
    [0, 0],
    stops
  );
  w.trains = new Trains(w.g, D.network, matP);
  w.cars = parked(
    w.g,
    D.network.concat(
      street.filter((r) => r[0] === 'pcar'),
      city
        ? parkedRows(D.parking.concat(street.filter((r) => r[0] === 'kerb').map((r) => [...r.slice(1), 1]))).concat(
            SERVICE_CARS
          )
        : fieldCars()
    ),
    matP
  );
  const gait = gaitMaterial(matP);
  w.people = new People(w.g, sites, gait, (x, z) => shut(x, z) || w.traffic.road(x, z));
  w.walk = new Walkers(w.g, w.traffic, gait, city ? LEVELS.high.walk : 12, shut);
  Kites.facade = matP;
  const kg = new THREE.Group();
  w.g.add(kg);
  w.kites = new Kites(
    kg,
    city
      ? [
          [-1455, 222, 55, 1],
          [2762, 330, 105, 1],
          [-1455, 222, 60],
          [-1805, -560, 30],
          [2762, 330, 110],
          [-1455, 222, 70],
        ]
      : BEACH,
    city ? 66 : 54
  );
  const rv = D.network
    .filter((r) => r[0] === 'river')
    .map((r) => {
      const o = [];
      for (let i = 1; i + 1 < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]);
      return o;
    })
    .filter((r) => r.length > 1);
  if (city && rv[0]) {
    const c = rv[0].filter((p) => p[1] > -1100 && p[1] < 560);
    w.boats = new Boats(
      w.g,
      [
        c.map((p) => [p[0] + 9, p[1]]),
        c
          .slice()
          .reverse()
          .map((p) => [p[0] - 9, p[1]]),
      ],
      matP
    );
  }
  w.names = D.buildings
    .filter((b) => b[3] && !/^\d+\s*#?号?楼|^[A-Z]?\d+#|车库|车间|入口/.test(b[3]))
    .map((b) => {
      const r = b[4][0];
      let x = 0,
        z = 0;
      for (let i = 0; i < r.length; i += 2) {
        x += r[i];
        z += r[i + 1];
      }
      return { n: b[3], x: x / r.length / 5, z: z / r.length / 5, y: b[1] / 10 + 5 };
    });
  w.signs2 = new Map();
  for (const r of street) {
    const k = r[0] === STREET_KIND ? 1 : r[0] === STOP_KIND ? 4 : r[0] === 'gate' ? 5 : 0,
      g = k === 5 ? 1 : 0,
      n = k && names[g ? r[5] : r[4]];
    if (n) {
      const q = k + n;
      (w.signs2.get(q) || w.signs2.set(q, []).get(q)).push([r[1] / 10, r[2] / 10]);
    }
  }
  w.mini = drawMini(D.network, 200, w.ext, 2);
  while (!w.tiles.nearbyReady) {
    if (w.tiles.error) throw w.tiles.error;
    await frame();
  }
  setDensity(w, level);
  bar(1, tr('Ready', '准备好了'));
  await frame();
  return w;
}
// squares and lanes with people on them: centre x, z, half-width, half-depth, count
const kiteSq = (x, z) => {
  const u = x + 1451.8,
    r = Math.hypot(u, z - 244.8);
  return r < 31 || (r < 46 && Math.abs(u) > 0.6 * r);
}; // the raised terrace and its hedges
const CROWD = [
  [-1451.8, 244.8, 19, 19, 30, 0.32],
  [-1455, 222, 60, 60, 90],
  [-1400, 372, 60, 8, 30],
  [-1722, -66, 9, 20, 46],
  [2762, 330, 140, 120, 230],
  [-2272, -752, 34, 8, 14],
  [-2322, -806, 5, 14, 14],
  [-2330, -712, 60, 5, 40],
  [-2205, -690, 5, 60, 40],
  [-2835, 1095, 45, 30, 90],
  [2640, -790, 90, 90, 130],
  [2560, -626, 60, 6, 50],
  [8070, -5575, 50, 30, 40],
  [8088, -5690, 30, 14, 24],
  [-1800, -330, 6, 60, 50],
  [2590, 775, 20, 8, 20],
  [-5525, -2230, 80, 12, 40],
  [-2447, -739, 50, 2.4, 60],
  [-740, 5262, 12, 60, 26],
  [-2620, -766, 8, 18, 12],
  [-2038, 700, 30, 40, 26],
];
const SHORE = [
  [-58, -15, 13, 34, 34],
  [66, 22, 14, 44, 46],
  [470, 380, 90, 90, 150],
  [470, 528, 60, 12, 60],
  [470, 190, 14, 30, 40],
  [330, 380, 9, 60, 46],
  [610, 380, 9, 60, 46],
];
const BEACH = [
  [...FIELD, 70, 1],
  [...FIELD, 95],
  [...FIELD, 100, 1],
  [...FIELD, 110],
];
function pts(p, c, size) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.Points(g, glowPoints(size));
  m.frustumCulled = false;
  return m;
}
