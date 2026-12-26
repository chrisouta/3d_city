import { generateTile } from './tile-geometry.js';

self.onmessage = ({ data }) => {
  const parts = generateTile(data);
  const buffers = [];
  for (const p of parts) {
    buffers.push(p.index.buffer);
    for (const [, array] of p.attributes) buffers.push(array.buffer);
  }
  self.postMessage({ id: data.id, near: data.near, parts }, buffers);
};
