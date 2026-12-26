// Fixed-width records written by tools/pack.py, little endian.
const decoder = new TextDecoder();

export function decodeBoxes(buffer) {
  const view = new DataView(buffer);
  const count = view.getUint32(4, true);
  if (view.getUint32(0) !== 0x424f5831 || buffer.byteLength < 8 + count * 24)
    throw new Error('Invalid building pack');
  const records = [];
  let i = 8;
  for (let n = 0; n < count; n++, i += 24) {
    const angle = view.getInt16(i + 14, true);
    const row = [
      view.getUint8(i),
      view.getInt32(i + 2, true),
      view.getInt32(i + 6, true),
      view.getUint16(i + 10, true),
      view.getUint16(i + 12, true),
      angle === -32768 ? -0 : angle / 1000,
      view.getUint16(i + 16, true),
    ];
    const extras = view.getUint8(i + 1);
    for (let k = 0; k < extras; k++) {
      const value = view.getInt16(i + 18 + k * 2, true);
      row.push(value < 0 ? null : value);
    }
    records.push(row);
  }
  return records.concat(JSON.parse(decoder.decode(new Uint8Array(buffer, i))));
}

export function decodeTrees(buffer) {
  const view = new DataView(buffer),
    rows = [];
  if (view.getUint32(0) !== 0x54524531) throw new Error('Invalid tree pack');
  let i = 4;
  while (i < view.byteLength) {
    const row = [view.getInt16(i, true), view.getInt16(i + 2, true)];
    const count = view.getUint32(i + 4, true);
    i += 8;
    for (let j = 0; j < count; j++, i += 4) {
      const v = view.getUint32(i, true);
      row.push(v & 511, (v >>> 9) & 511, v >>> 18);
    }
    rows.push(row);
  }
  return rows;
}
