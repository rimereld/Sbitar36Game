// Draw-call reduction: bake many small meshes into a few big ones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const inv = new THREE.Matrix4(), mm = new THREE.Matrix4();

/** Geometry of `mesh` (one material group, or all) moved into the space of `root`, position+normal+uv only. */
function extract(mesh, root, group) {
  let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  if (group) {
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const a = g.attributes[name]; if (!a) continue;
      out.setAttribute(name, new THREE.BufferAttribute(a.array.slice(group.start * a.itemSize, (group.start + group.count) * a.itemSize), a.itemSize));
    }
    g = out;
  } else for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  // quantized (meshopt) attributes → plain floats so every piece merges
  for (const n of Object.keys(g.attributes)) {
    const a = g.attributes[n]; if (a.array instanceof Float32Array && !a.normalized && !a.isInterleavedBufferAttribute) continue;
    const f = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent ? a.getComponent(i, k) : [a.getX, a.getY, a.getZ, a.getW][k].call(a, i);
    g.setAttribute(n, new THREE.BufferAttribute(f, a.itemSize));
  }
  inv.copy(root.matrixWorld).invert(); mm.multiplyMatrices(inv, mesh.matrixWorld);
  g.applyMatrix4(mm);
  return g;
}

/** Replace all plain meshes under `root` with one merged mesh per material. */
const matKey = m => [m.type, m.name, m.color?.getHex(), m.emissive?.getHex(), m.map?.uuid, m.normalMap?.uuid, m.roughnessMap?.uuid, m.transparent, m.opacity, m.metalness, m.roughness, m.side, m.vertexColors].join('|');
export function mergeByMaterial(root, { castShadow = true, receiveShadow = true } = {}) {
  root.updateMatrixWorld(true);
  const buckets = new Map(), olds = [], canon = new Map();
  const same = m => { const k = matKey(m); if (!canon.has(k)) canon.set(k, m); return canon.get(k); };
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.keep) return;
    olds.push(o);
    if (!o.visible) return;
    const mats = [].concat(o.material).map(same);
    if (Array.isArray(o.material) && o.geometry.groups.length) {
      const nonIdx = o.geometry.index ? null : o.geometry;
      for (const gr of o.geometry.groups) {
        const mat = mats[gr.materialIndex];
        // groups index into indexed geometry: expand via index ranges
        const src = nonIdx || o.geometry.toNonIndexed();
        const tmp = new THREE.Mesh(src, mat); tmp.matrixWorld.copy(o.matrixWorld);
        (buckets.get(mat) || buckets.set(mat, []).get(mat)).push(extract(tmp, root, gr));
      }
    } else (buckets.get(mats[0]) || buckets.set(mats[0], []).get(mats[0])).push(extract(o, root));
  });
  for (const o of olds) o.parent.remove(o);
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false); if (!merged) continue;
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = castShadow; m.receiveShadow = receiveShadow; root.add(m);
  }
  return root;
}

const vcMats = {};
/** Bake everything under `obj` into ONE vertex-coloured geometry (in `root` space). */
export function bakeColored(obj, root = obj) {
  root.updateMatrixWorld(true);
  const geos = [];
  obj.traverse(o => {
    if (!o.isMesh || o.userData.keep) return;
    const g = extract(o, root), c = [].concat(o.material)[0].color || new THREE.Color(1, 1, 1), n = g.attributes.position.count;
    const col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv');
    geos.push(g);
  });
  return geos.length ? mergeGeometries(geos, false) : null;
}
export function vertexColorMaterial(kind = 'paint') {
  return vcMats[kind] ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === 'paint' ? 0.35 : 0.85, metalness: kind === 'paint' ? 0.3 : 0 });
}
