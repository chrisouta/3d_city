// One kilometre tiles. Keep the compact source records for picking and context
// restoration. Uploaded meshes may drop their CPU buffers and be regenerated.
import * as THREE from 'three';
import { skirtMat } from './buildings.js';
import { generateTile } from './tile-geometry.js';

function release() {
  this.array = null;
}
function geometry(part) {
  const g = new THREE.BufferGeometry();
  for (const [name, array, size, normalized] of part.attributes)
    g.setAttribute(name, new THREE.BufferAttribute(array, size, normalized).onUpload(release));
  g.setIndex(new THREE.BufferAttribute(part.index, 1).onUpload(release));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...part.center), part.radius);
  return g;
}

export class CityTiles {
  constructor(group, blds, boxes, street, materials, invalidate) {
    this.group = group;
    this.materials = { ...materials, apron: skirtMat() };
    this.mask = new THREE.Group();
    this.maskMaterial = skirtMat(true);
    this.invalidate = invalidate;
    this.tiles = new Map();
    this.beacons = [];
    this.pending = new Map();
    this.queue = [];
    const at = (X, Z) => {
      const x = Math.floor(X / 10000),
        z = Math.floor(Z / 10000),
        id = x + ',' + z;
      if (!this.tiles.has(id))
        this.tiles.set(id, {
          id,
          x: x * 1000 + 500,
          z: z * 1000 + 500,
          blds: [],
          boxes: [],
          yards: [],
          meshes: [],
        });
      return this.tiles.get(id);
    };
    for (const b of blds) {
      const [x, z] = b[4][0];
      at(x, z).blds.push(b);
      if (b[1] > 800) this.beacons.push(x / 10, b[1] / 10 + 5, z / 10);
    }
    for (const b of boxes) {
      at(b[1], b[2]).boxes.push(b);
      if (b[6] > 800) this.beacons.push(b[1] / 10, b[6] / 10 + 5, b[2] / 10);
    }
    for (const r of street) if (r[0] === 'yard') at(r[2], r[3]).yards.push(r);
    try {
      const entry = typeof __TILE_WORKER__ === 'string' ? __TILE_WORKER__ : './tile-worker.js';
      this.worker = new Worker(new URL(entry, import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => this.receive(e.data);
      this.worker.onerror = (e) => {
        e.preventDefault();
        this.worker.terminate();
        this.worker = null;
        this.queue.unshift(...this.pending.values());
        this.pending.clear();
        this.pump();
      };
    } catch {
      this.worker = null;
    }
  }

  update(p, level, inferred, loading = false) {
    this.inferred = inferred;
    const queue = [];
    for (const t of this.tiles.values()) {
      t.distance = Math.hypot(t.x - p.x, t.z - p.z, p.y * 0.7);
      // A small gap between entering and leaving a range prevents oscillation.
      t.near = t.distance < level.detail + 700 + (t.full ? 350 : 0);
      t.wanted = t.distance < level.far + 700 && (t.near || t.blds.length > 0 || t.boxes.length > 0);
      t.yardVisible = t.distance < level.detail * 0.8 + 700;
      if (!t.wanted) {
        if (t.loaded) this.remove(t);
        continue;
      }
      this.visibility(t);
      if ((!t.loaded || t.full !== t.near) && !this.pending.has(t.id)) queue.push(t);
    }
    this.queue = queue.sort((a, b) => a.distance - b.distance);
    this.loading = loading;
    this.pump();
  }

  pump(limit = this.loading ? 96 : 12) {
    while (this.queue.length && this.pending.size < (this.worker ? limit : 1)) {
      const t = this.queue.shift();
      if (!t.wanted || this.pending.has(t.id)) continue;
      const { id, blds, boxes, near } = t;
      const job = { id, blds, boxes, near, yards: near ? t.yards : [] };
      this.pending.set(id, t);
      if (this.worker) this.worker.postMessage(job);
      else
        setTimeout(() => {
          try {
            this.receive({ id, near, parts: generateTile(job) });
          } catch (error) {
            this.error = error;
          }
        }, 0);
    }
  }

  receive({ id, near, parts }) {
    const t = this.pending.get(id);
    this.pending.delete(id);
    if (t.wanted) {
      if (t.loaded) this.remove(t);
      for (const part of parts) {
        const k = part.kind,
          apron = k === 'apron' || k === 'apronI';
        const g = geometry(part),
          m = new THREE.Mesh(g, this.materials[apron ? 'apron' : k]);
        m.userData.kind = k;
        m.receiveShadow = true;
        m.castShadow = !apron && k !== 'd' && k !== 'di';
        if (apron) {
          m.renderOrder = -4.5;
          const copy = new THREE.Mesh(g, this.maskMaterial);
          copy.renderOrder = 9;
          this.mask.add(copy);
          m.userData.mask = copy;
          this.invalidate();
        }
        t.meshes.push(m);
        this.group.add(m);
      }
      t.full = near;
      t.loaded = true;
      this.visibility(t);
      if (near !== t.near) this.queue.push(t);
    }
    this.pump();
  }

  visibility(t) {
    for (const m of t.meshes) {
      const k = m.userData.kind;
      m.visible = k === 'yard' ? t.yardVisible : this.inferred || (k !== 'i' && k !== 'di' && k !== 'apronI');
      if (m.userData.mask && m.userData.mask.visible !== m.visible) {
        m.userData.mask.visible = m.visible;
        this.invalidate();
      }
    }
  }

  remove(t) {
    for (const m of t.meshes) {
      if (m.userData.mask) {
        this.mask.remove(m.userData.mask);
        this.invalidate();
      }
      this.group.remove(m);
      m.geometry.dispose();
    }
    t.meshes.length = 0;
    t.loaded = t.full = false;
  }

  clear() {
    this.queue.length = 0;
    for (const t of this.tiles.values()) {
      t.wanted = false;
      if (t.loaded) this.remove(t);
    }
  }

  get nearbyReady() {
    for (const t of this.tiles.values()) if (t.wanted && t.near && !t.full) return false;
    return true;
  }
}
