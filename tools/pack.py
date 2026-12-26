"""Generate lossless browser data from the editable JSON files. Requires Python 3."""
import collections
import gzip
import math
import json
from pathlib import Path
import struct
import sys

REGION = 8  # eight 500-m tree cells per side


def boxes(records):
    # Polygon outlines use variable-length rings. Only the regular boxes are
    # packed into fixed-width records. Keep absent fields distinct from zero.
    regular, polygons = [], []
    for row in records:
        (polygons if isinstance(row[4], list) else regular).append(row)
    data = bytearray(struct.pack('<4sI', b'BOX1', len(regular)))
    for row in regular:
        style, x, z, width, depth, angle, height, *extra = row
        milliradians = round(angle * 1000)
        if milliradians / 1000 != angle or len(extra) > 3:
            raise ValueError(f'Unsupported building record {row}')
        if angle == 0 and math.copysign(1, angle) < 0:
            milliradians = -32768  # Preserve negative zero for signed orientation.
        values = [-1 if v is None else v for v in extra] + [-1] * (3 - len(extra))
        data.extend(struct.pack('<BBiiHHhHhhh', style, len(extra), x, z, width, depth,
                                milliradians, height, *values))
    data.extend(json.dumps(polygons, separators=(',', ':'), ensure_ascii=False).encode())
    return bytes(data)


def trees(records):
    data = bytearray(b'TRE1')
    for a, b, *entries in records:
        if len(entries) % 3:
            raise ValueError('Incomplete tree cell')
        data.extend(struct.pack('<hhI', a, b, len(entries) // 3))
        for i in range(0, len(entries), 3):
            x, z, kind = entries[i:i + 3]
            if not (0 <= x <= 500 and 0 <= z <= 500 and 0 <= kind <= 255):
                raise ValueError('Tree value outside packed range')
            data.extend(struct.pack('<I', x | (z << 9) | (kind << 18)))
    return bytes(data)


def pack(root):
    root = Path(root)
    dest = root / 'packed'
    dest.mkdir(exist_ok=True)
    meta = json.loads((root / 'meta.json').read_text())
    sizes = {}
    def write(name, raw):
        payload = gzip.compress(raw, compresslevel=6, mtime=0)
        (dest / (name + '.bin')).write_bytes(payload)
        sizes[name] = len(payload)

    for name in meta['bytes']:
        if name.endswith(('-names', '-pinyin', '-trees')):
            continue
        data = (root / (name + '.json')).read_bytes()
        if name.endswith(('-atlas', '-infill')):
            data = boxes(json.loads(data))
        write(name, data)

    regions = {}
    for world in ('city', 'binhai'):
        cells = collections.defaultdict(list)
        for row in json.loads((root / (world + '-trees.json')).read_bytes()):
            cells[row[0] // REGION, row[1] // REGION].append(row)
        regions[world] = []
        for (x, z), rows in sorted(cells.items()):
            name = f'{world}-trees-{x}_{z}'
            write(name, trees(rows))
            regions[world].append([x, z, name])
    meta['packed'] = dict(version=1, size=REGION * 500, regions=regions, bytes=sizes)
    (root / 'meta.json').write_text(json.dumps(meta))
    print(len(sizes), 'packs,', sum(sizes.values()), 'bytes')


if __name__ == '__main__':
    pack(sys.argv[1] if len(sys.argv) > 1 else 'data')
