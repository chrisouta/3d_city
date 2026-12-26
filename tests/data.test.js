import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeBoxes, decodeTrees } from '../js/packed.js';
import { PLACES, TOUR, GROUPS } from '../js/places.js';
import { ZH } from '../js/places-zh.js';

const load = (name) => JSON.parse(readFileSync('data/' + name + '.json'));
const meta = load('meta'),
  pack = meta.packed;
function packed(id) {
  const b = readFileSync('data/packed/' + id + '.bin');
  assert.equal(pack.bytes[id], b.byteLength);
  const bytes = gunzipSync(b);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

test('map records survive packing, including optional shop masks and holes', () => {
  for (const [id, size] of Object.entries(meta.bytes)) {
    assert.equal(readFileSync('data/' + id + '.json').byteLength, size, id);
    if (id.endsWith('-names') || id.endsWith('-pinyin')) continue;
    let actual;
    if (id.endsWith('-trees')) {
      const world = id.split('-')[0];
      actual = pack.regions[world]
        .flatMap(([, , key]) => decodeTrees(packed(key)))
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    } else if (id.endsWith('-atlas') || id.endsWith('-infill')) actual = decodeBoxes(packed(id));
    else actual = JSON.parse(new TextDecoder().decode(packed(id)));
    const expected = load(id);
    assert.equal(actual.length, expected.length, id);
    for (let i = 0; i < actual.length; i++) assert.deepEqual(actual[i], expected[i], id + ' ' + i);
  }
});
test('all place, translation, group and tour references resolve', () => {
  const ids = new Set(PLACES.map((p) => p.id));
  assert.equal(ids.size, PLACES.length);
  for (const p of PLACES) {
    assert.ok(GROUPS.some((g) => g[0] === p.g));
    assert.equal(ZH[p.id][1].length, p.facts.length);
  }
  for (const id of TOUR) assert.ok(ids.has(id));
});
