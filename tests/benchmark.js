// Three independent contexts, with the site's usual animated opening view.
// Count CPU-side typed arrays only. Driver memory and GPU textures are separate.
export async function benchmark(browser, root, ready) {
  const samples = [];
  for (let i = 0; i < 3; i++) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.addInitScript(() => {
      let current;
      Object.defineProperty(window, 'weifang', {
        get() {
          return current;
        },
        set(w) {
          current = w;
          window.readyTime = performance.now();
        },
      });
    });
    await p.goto(root + '#q=high');
    await ready(p);
    await p.waitForTimeout(500);
    const measure = () =>
      p.evaluate(() => {
        const attributes = new Set();
        let bytes = 0;
        weifang.scene.traverse((o) => {
          if (!o.geometry) return;
          for (const a of [
            o.geometry.index,
            ...Object.values(o.geometry.attributes),
            o.instanceMatrix,
            o.instanceColor,
          ]) {
            if (a?.array && !attributes.has(a)) {
              attributes.add(a);
              bytes += a.array.byteLength;
            }
          }
        });
        return Math.round(bytes / 1e6);
      });
    const firstMB = await measure();
    await p.waitForFunction(
      () => {
        const t = weifang.W.tiles;
        return !t.queue.length && !t.pending.size && t.nearbyReady;
      },
      null,
      { timeout: 60000 }
    );
    await p.waitForTimeout(1400);
    const sample = await p.evaluate(() => ({
      readyMs: Math.round(window.readyTime),
      packedMB: +(
        performance
          .getEntriesByType('resource')
          .filter((e) => e.name.includes('/data/packed/'))
          .reduce((n, r) => n + r.encodedBodySize, 0) / 1e6
      ).toFixed(2),
      blocks: [...weifang.W.tiles.tiles.values()].filter((t) => t.loaded).length,
    }));
    samples.push({ ...sample, firstMB, settledMB: await measure() });
    await p.close();
  }
  console.table(samples);
  console.log('Median ready time', samples.map((s) => s.readyMs).sort((a, b) => a - b)[1], 'ms');
}
