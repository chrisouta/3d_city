// Run from the repo root. Set CHROME to a local Chromium executable if needed.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { once } from 'node:events';
import { chromium } from 'playwright-core';

const types = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    const filename = resolve('.' + (path === '/' ? '/index.html' : path));
    assert.ok(filename.startsWith(process.cwd() + sep));
    const data = await readFile(filename);
    res.writeHead(200, { 'content-type': types[extname(filename)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const root = 'http://127.0.0.1:' + server.address().port + '/';
const args =
  process.env.GPU === '1'
    ? [
        '--use-gl=angle',
        '--use-angle=vulkan',
        '--enable-features=Vulkan',
        '--disable-vulkan-surface',
        '--ignore-gpu-blocklist',
        '--enable-gpu-rasterization',
      ]
    : ['--enable-unsafe-swiftshader'];
const options = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };
let browser;
const errors = [];
const ready = async (p) => {
  await p.waitForFunction(() => window.weifang?.ready && document.querySelector('#retry').hidden, null, {
    timeout: 90000,
  });
  assert.equal(await p.evaluate(() => !!window.weifang?.ready), true, await p.locator('#loadmsg').textContent());
};
const waitTiles = async (p) =>
  p.waitForFunction(
    () => {
      const t = weifang.W.tiles;
      return !t.queue.length && !t.pending.size && t.nearbyReady && document.querySelector('#load').hidden;
    },
    null,
    { timeout: 60000 }
  );
async function page(mobile = false) {
  const p = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: 'reduce',
  });
  p.on('pageerror', (e) => {
    console.error(e.message);
    errors.push(e.stack);
  });
  p.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_|too many errors/.test(m.text())) errors.push(m.text().slice(0, 250));
  });
  p.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(root)) errors.push(r.url());
  });
  return p;
}
async function recover(p) {
  const before = await p.evaluate(() => {
    const w = weifang;
    w.R.forceContextLoss();
    return [w.cam.position.toArray(), w.S.t, w.S.world, w.S.level];
  });
  await p.waitForFunction(() => !document.querySelector('#retry').hidden);
  await p.evaluate(() => weifang.R.forceContextRestore());
  await p.waitForFunction(() => document.querySelector('#retry').hidden);
  await waitTiles(p);
  assert.equal(
    await p.evaluate(([pos, hour, world, quality]) => {
      const w = weifang;
      return (
        w.cam.position.distanceTo(new w.THREE.Vector3(...pos)) < 0.1 &&
        w.S.t === hour &&
        w.S.world === world &&
        w.S.level === quality &&
        !w.R.getContext().isContextLost() &&
        w.R.info.memory.geometries > 40
      );
    }, before),
    true
  );
}
try {
  browser = await chromium.launch({ ...options, args });
  if (process.env.GPU === '1') {
    // A compute-only Vulkan host can restart the GPU process on first use.
    const warm = await browser.newPage();
    await warm.evaluate(() => document.createElement('canvas').getContext('webgl2')?.clear(16384));
    await warm.waitForTimeout(2200);
    await warm.close();
  }
  if (process.argv.includes('--benchmark')) {
    const { benchmark } = await import('./benchmark.js');
    await benchmark(browser, root, ready);
  } else await regression();
} finally {
  await browser?.close();
  server.close();
}

async function regression() {
  const p = await page();
  const scripts = [];
  p.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (path.endsWith('.js')) scripts.push(path);
  });
  await p.goto(root + '#place=eye&t=0&q=low');
  await ready(p);
  assert.ok(await p.evaluate(() => !!weifang.W.tiles.worker));
  assert.equal(scripts.length, 2, scripts.join(', '));
  assert.match(scripts[0], /^\/assets\/main-[A-Z0-9]+\.js$/);
  assert.match(scripts[1], /^\/assets\/tile-worker-[A-Z0-9]+\.js$/);
  assert.equal(await p.locator('#clock').textContent(), '00:00');
  await p.locator('#find').fill('胜利东街');
  await p.waitForSelector('#found .none');
  await p.locator('#worlds button[value=city]').click();
  await p.waitForFunction(() => weifang.S.world === 'city', null, { timeout: 90000 });
  await waitTiles(p);
  assert.match(await p.locator('#found').textContent(), /胜利东街/);
  await p.locator('#find').fill('shènglì dōngjiē');
  await p.waitForFunction(() => document.querySelector('#found button')?.textContent.includes('胜利东街'));
  await p.locator('#find').fill('');
  console.log('Midnight and coast-first search passed');
  const density = () => p.evaluate(() => [weifang.W.traffic.all.length, weifang.W.walk.a.length]);
  assert.deepEqual(await density(), [611, 40]);
  assert.ok(
    await p.evaluate(() => {
      const t = weifang.W.tiles;
      return t.worker && [...t.tiles.values()].every((c) => !c.loaded || c.distance < 7200);
    })
  );
  const quality = async (q) => {
    await p.locator('#quality').selectOption(q, { force: true });
    await p.waitForFunction((q) => weifang.S.level === q, q);
    await p.waitForTimeout(300);
  };
  const startRegions = await p.evaluate(() => weifang.W.regions.requested.size);
  await p.evaluate(() => weifang.goto('steel', { jump: true }));
  await p.waitForFunction((n) => weifang.W.regions.requested.size > n, startRegions);
  await p.waitForFunction(() => weifang.W.forest.tiles.some((t) => t.x > 8500 && t.m?.visible));
  await waitTiles(p);
  assert.ok(
    await p.evaluate(() => {
      const w = weifang.W;
      const tiles = [...w.tiles.tiles.values()];
      return (
        tiles.some((t) => t.full && t.meshes.some((m) => m.userData.kind === 'yard')) &&
        tiles.every((t) => !t.loaded || t.distance < 7200) &&
        w.forest.tiles.some((t) => t.x > 8500 && t.m?.visible)
      );
    })
  );
  await quality('high');
  await waitTiles(p);
  assert.deepEqual(await density(), [1886, 320]);
  await p.evaluate(async () => {
    await weifang.goto('towers', { jump: true });
  });
  await p.waitForFunction(() => weifang.W.detail.cells.size > 0);
  const toggle = (key) => p.evaluate((key) => document.querySelector('#layers [value=' + key + ']').click(), key);
  await toggle('inferred');
  await p.waitForFunction(() => {
    const w = weifang.W;
    const active = [...w.tiles.tiles.values()].flatMap((t) =>
      t.meshes.filter((m) => m.visible).map((m) => m.userData.kind)
    );
    return (
      !w.tiles.inferred &&
      w.detail.on &&
      w.detail.cells.size &&
      active.includes('a') &&
      active.includes('d') &&
      active.includes('apron') &&
      !active.some((k) => ['i', 'di', 'apronI'].includes(k))
    );
  });
  await toggle('inferred');
  await toggle('traffic');
  const ride = async (id) =>
    p.evaluate(async (id) => {
      const w = weifang;
      await w.board(w.RIDES.find((r) => r.id === id));
    }, id);
  await ride('plane');
  assert.equal(
    await p.evaluate(() => weifang.S.on.traffic || document.querySelector('[value=traffic]').checked),
    false
  );
  await ride('bus');
  assert.ok(await p.locator('input[value=traffic]').isChecked());
  await quality('low');
  assert.deepEqual(await density(), [611, 40]);
  assert.ok(await p.evaluate(() => weifang.W.traffic.all.includes(weifang.S.ride.c)));
  await p.evaluate(() => weifang.setMode('orbit'));
  assert.equal(await p.locator('input[value=traffic]').isChecked(), false);
  await toggle('traffic');
  await quality('medium');
  assert.equal((await density())[1], 180);
  await quality('high');
  await p.evaluate(() => weifang.setPose(weifang.HOME));
  await waitTiles(p);
  console.log('Quality, inferred buildings, bus and plane rides passed');
  await recover(p);
  await recover(p);
  await p.evaluate(() => weifang.show('binhai'));
  await waitTiles(p);
  await p.evaluate(() => weifang.show('city'));
  await waitTiles(p);
  console.log('Repeated context recovery and cached world transfers passed');
  await p.close();
  const fallback = await page(true);
  await fallback.addInitScript(() => {
    Object.hasOwn = undefined;
    window.Worker = undefined;
    window.DecompressionStream = undefined;
  });
  await fallback.goto(root + '?lang=en#place=eye&q=low');
  await ready(fallback);
  await waitTiles(fallback);
  assert.ok(
    await fallback.evaluate(
      () =>
        weifang.S.world === 'binhai' &&
        !weifang.W.tiles.worker &&
        !weifang.W.regions &&
        document.documentElement.lang === 'en'
    )
  );
  await fallback.close();
  assert.deepEqual(errors.slice(0, 5), []);
  console.log('Mobile layout and JSON / main-thread fallback passed');
  // Two failed downloads should offer manual recovery. After clicking retry,
  // drop the first request again and let the automatic retry through.
  const interrupted = await browser.newPage();
  const entry = '**/assets/main-*.js*';
  const attempts = [];
  await interrupted.route(entry, (r) => {
    attempts.push(r.request().url());
    return attempts.length < 4 ? r.abort() : r.continue();
  });
  await interrupted.goto(root + '#place=eye&q=low');
  await interrupted.waitForSelector('#retry');
  assert.match(await interrupted.locator('#loadmsg').textContent(), /程序下载失败/);
  assert.equal(attempts.length, 2);
  assert.notEqual(attempts[0], attempts[1]);
  await interrupted.locator('#retry').click();
  await ready(interrupted);
  assert.equal(attempts.length, 4);
  assert.ok(await interrupted.evaluate(() => weifang.S.world === 'binhai' && !!weifang.W.tiles.worker));
  await interrupted.close();
  console.log('Interrupted download, retry button and automatic recovery passed');
  for (const test of ['startup', 'gl', 'map']) {
    const p = await browser.newPage();
    if (test === 'startup')
      await p.route(entry, (r) => r.fulfill({
        contentType: 'text/javascript',
        body: "export const ready = Promise.reject(new Error('startup test'));",
      }));
    if (test === 'gl')
      await p.addInitScript(() => {
        const old = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (t, ...args) {
          return t === 'webgl2' ? null : old.call(this, t, ...args);
        };
      });
    if (test === 'map') await p.route('**/data/binhai-network.json', (r) => r.abort());
    if (test === 'map') await p.route('**/data/packed/binhai-network.bin', (r) => r.abort());
    await p.goto(root + '#place=eye');
    await p.waitForSelector('#retry');
    await p.waitForTimeout(200);
    assert.ok(await p.evaluate(() => typeof document.querySelector('#retry').onclick === 'function'));
    const expected = { startup: /启动失败.*startup test/, gl: /WebGL 2/, map: /地图数据没有加载成功/ };
    assert.match(await p.locator('#loadmsg').textContent(), expected[test]);
    await p.close();
  }
  console.log('Startup, WebGL and data failure screens passed');
}
