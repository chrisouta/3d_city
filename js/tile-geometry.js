// Shared by the module worker and browsers that disallow workers.
import { buildFabric, skirts } from './buildings.js';
import { yardGeometry } from './yards.js';

export function generateTile({ blds, boxes, yards, near }) {
  const meshes = buildFabric(blds, boxes, near);
  if (near) {
    const traced = boxes.filter((b) => b[7] != null);
    const inferred = boxes.filter((b) => b[7] == null);
    if (blds.length || traced.length) meshes.apron = skirts(blds, traced);
    if (inferred.length) meshes.apronI = skirts([], inferred);
    if (yards.length) meshes.yard = yardGeometry(yards);
  }
  // Serialize only what the renderer needs. Leave all large typed arrays transferable.
  const parts = [];
  for (const [kind, g] of Object.entries(meshes)) {
    g.computeBoundingSphere();
    const { center, radius } = g.boundingSphere;
    const attributes = Object.entries(g.attributes).map(([name, a]) => [name, a.array, a.itemSize, a.normalized]);
    parts.push({ kind, attributes, index: g.index.array, center: center.toArray(), radius });
  }
  return parts;
}
