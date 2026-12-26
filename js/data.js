import { decodeBoxes, decodeTrees } from './packed.js';
import { tr } from './i18n.js';

export const META = fetch('data/meta.json')
  .then((r) => r.json())
  .catch(() => ({}));

async function request(url, tick, packed) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + ' ' + response.status);
  if (!response.body || typeof TransformStream !== 'function') {
    const bytes = await response.arrayBuffer();
    tick?.(bytes.byteLength);
    if (!packed) return JSON.parse(new TextDecoder().decode(bytes));
    throw new Error('Streaming not available');
  }
  let stream = response.body;
  if (tick)
    stream = stream.pipeThrough(
      new TransformStream({
        transform(bytes, out) {
          tick(bytes.byteLength);
          out.enqueue(bytes);
        },
      })
    );
  if (packed) stream = stream.pipeThrough(new DecompressionStream('gzip'));
  const decoded = new Response(stream);
  if (packed === 'boxes') return decodeBoxes(await decoded.arrayBuffer());
  if (packed === 'trees') return decodeTrees(await decoded.arrayBuffer());
  return decoded.json();
}

// Load a small margin around the view. A pack that is already in flight must
// not be fetched again as the camera passes the same cell in consecutive frames.
class TreeRegions {
  constructor(name, pack) {
    this.name = name;
    this.size = pack.size;
    this.regions = pack.regions[name];
    this.requested = new Set();
  }
  nearby(p, range) {
    const s = this.size;
    return this.regions.filter(
      ([x, z, id]) =>
        !this.requested.has(id) &&
        Math.hypot(
          Math.max(0, Math.abs(p.x - (x + 0.5) * s) - s / 2),
          Math.max(0, Math.abs(p.z - (z + 0.5) * s) - s / 2)
        ) <
          range + 500
    );
  }
  async load(p, range, add, tick) {
    if (this.complete || this.requested.size === this.regions.length) return;
    const pending = this.nearby(p, range);
    await Promise.all(
      pending.map(async ([, , id]) => {
        this.requested.add(id);
        try {
          const rows = await request('data/packed/' + id + '.bin', tick, 'trees');
          if (!this.complete) add(rows);
        } catch {
          // The forest deduplicates cells already received from neighbouring files.
          try {
            this.fallback ??= request('data/' + this.name + '-trees.json');
            const rows = await this.fallback;
            if (!this.complete) {
              this.complete = true;
              add(rows);
            }
            this.fallback = null;
          } catch (e) {
            this.fallback = null;
            this.requested.delete(id);
            throw e;
          }
        }
      })
    );
  }
}

export async function loadData(name, center, range, bar) {
  const meta = await META;
  const pack =
    meta.packed?.version === 1 && typeof DecompressionStream === 'function' && typeof TransformStream === 'function'
      ? meta.packed
      : null;
  const files = [
    'ground',
    'network',
    'buildings',
    'atlas',
    'infill',
    ...(name === 'city' ? ['street', 'parking'] : ['coast']),
  ];
  const regions = pack ? new TreeRegions(name, pack) : null;
  if (!regions) files.push('trees');
  const names = files.map((f) => name + '-' + f);
  if (regions) for (const [, , id] of regions.nearby(center, range)) names.push(id);
  const total = names.reduce((s, k) => s + ((pack || meta).bytes?.[k] || 1e6), 0);
  let got = 0,
    last = -1;
  const tick = (n) => {
    got += n;
    const percent = Math.min(100, Math.floor((100 * got) / total));
    if (percent === last) return;
    last = percent;
    bar((0.72 * percent) / 100, tr('Loading map data, ' + percent + '%', '正在加载地图数据 ' + percent + '%'));
  };
  const D = { regions, trees: [] };
  const fetchLayer = async (f) => {
    const key = name + '-' + f;
    if (pack) {
      try {
        D[f] = await request(
          'data/packed/' + key + '.bin',
          tick,
          f === 'atlas' || f === 'infill' ? 'boxes' : 'json'
        );
        return;
      } catch (error) {
        console.warn('Using JSON for ' + key, error);
      }
    }
    D[f] = await request('data/' + key + '.json', tick);
  };
  await Promise.all([...files.map(fetchLayer), regions?.load(center, range, (r) => D.trees.push(...r), tick)]);
  for (const r of D.atlas) (Array.isArray(r[4]) ? D.buildings : D.infill).push(r);
  D.atlas = null;
  return D;
}
