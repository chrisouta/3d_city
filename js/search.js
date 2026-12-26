import { PLACES, AREAS } from './places.js';
import { ART } from './landmarks3.js';

export const flat = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’.\s·-]/g, '');
// Cache by the city object. A coast-only visit can search landmarks before
// the city is loaded, without poisoning the full index for subsequent visits.
export function createBook(worlds, goto) {
  let bookOf = null,
    nameTable = null;
  return async function book() {
    if (bookOf && bookOf.city === worlds.city) return bookOf.entries;
    const read = (file) =>
      fetch('data/city-' + file + '.json')
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));
    const [en, pinyin] = await (nameTable ??= Promise.all([read('names'), read('pinyin')]));
    const o = [],
      c = worlds.city;
    if (bookOf && bookOf.city === c) return bookOf.entries;
    for (const p of PLACES) o.push({ k: 0, zh: p.zh, en: p.en, py: en[p.zh], go: () => goto(p.id) });
    if (c) {
      const seen = new Set(PLACES.map((p) => p.zh));
      for (const [q, l] of c.signs2) {
        const n = q.slice(1);
        const [mx, mz] = l.reduce((a, q) => [a[0] + q[0] / l.length, a[1] + q[1] / l.length], [0, 0]);
        const ordered = [...l].sort((a, b) => Math.hypot(a[0] - mx, a[1] - mz) - Math.hypot(b[0] - mx, b[1] - mz));
        o.push({ k: +q[0], zh: n, en: en[n] || '', x: ordered[0][0], z: ordered[0][1], y: 7 });
      }
      for (const n of c.names)
        if (!seen.has(n.n)) {
          seen.add(n.n);
          o.push({ k: 2, zh: n.n, en: en[n.n] || '', x: n.x, z: n.z, y: n.y });
        }
      for (const [zh, e, x, z, y] of ART) o.push({ k: 7, zh, en: e, x, z, y, d: 42 });
      const roads = o.filter((e) => e.k === 1),
        by = (x, z) =>
          roads.reduce(
            (m, r) => {
              const d = Math.hypot(r.x - x, r.z - z);
              return d < m[0] ? [d, r] : m;
            },
            [700, null]
          )[1];
      for (const b of c.biz)
        o.push({
          k: 6,
          near: by(b[2] / 10, b[3] / 10),
          zh: b[1],
          en: en[b[1]] || '',
          x: b[2] / 10,
          z: b[3] / 10,
          y: 4,
          d: 36,
          az: Math.atan2(Math.cos(b[4]), -Math.sin(b[4])),
        });
      for (const [zh, e, x, , z, r] of AREAS) if (r < 3.5) o.push({ k: 3, zh, en: e, x, z, y: 40, d: 2200 });
    }
    for (const e of o) e.s = [e.zh, e.en, e.py || pinyin[e.zh]].filter(Boolean).map(flat).join('|');
    bookOf = { city: c, entries: o };
    return o;
  };
}
