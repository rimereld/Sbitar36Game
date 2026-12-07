// OBJ (SketchUp export, cm) → GLB merged per material (few draw calls) + colliders.json per building group.
import { readFileSync, writeFileSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
const S = 0.01; // cm → m
const src = readFileSync(process.argv[2], 'utf8').split('\n');
const V = [], T = [], N = [];
const mats = {}; let mat = 'default', group = 'g0';
const groups = {};
for (const line of src) {
  const p = line.trim().split(/\s+/);
  switch (p[0]) {
    case 'v': V.push([+p[1] * S, +p[2] * S, +p[3] * S]); break;
    case 'vt': T.push([+p[1], 1 - +p[2]]); break;
    case 'vn': N.push([+p[1], +p[2], +p[3]]); break;
    case 'usemtl': mat = p[1]; break;
    case 'g': case 'o': group = p.slice(1).join(' '); break;
    case 'f': {
      if (/V_Ray|Light|Camera/i.test(group)) break;
      const idx = p.slice(1).map(t => t.split('/').map(x => +x - 1));
      const m = (mats[mat] ||= { pos: [], uv: [], nrm: [] });
      const gb = (groups[group] ||= [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
      for (let k = 1; k < idx.length - 1; k++) for (const q of [idx[0], idx[k], idx[k + 1]]) {
        const v = V[q[0]]; m.pos.push(...v); m.uv.push(...(T[q[1]] || [0, 0])); m.nrm.push(...(N[q[2]] || [0, 1, 0]));
        for (let a = 0; a < 3; a++) { gb[a] = Math.min(gb[a], v[a]); gb[a + 3] = Math.max(gb[a + 3], v[a]); }
      }
    }
  }
}
// recentre: footprint centred on x/z origin, ground at y=0
for (const k of Object.keys(groups)) if (/V_Ray|Light|Camera/i.test(k) || !isFinite(groups[k][0])) delete groups[k];
const all = Object.values(groups);
const bx0 = Math.min(...all.map(b => b[0])), bx1 = Math.max(...all.map(b => b[3])), bz0 = Math.min(...all.map(b => b[2])), bz1 = Math.max(...all.map(b => b[5])), by0 = Math.min(...all.map(b => b[1]));
const ox = (bx0 + bx1) / 2, oz = (bz0 + bz1) / 2;
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('district');
for (const [name, m] of Object.entries(mats)) {
  for (let i = 0; i < m.pos.length; i += 3) { m.pos[i] -= ox; m.pos[i + 1] -= by0; m.pos[i + 2] -= oz; }
  const acc = (arr, type) => doc.createAccessor().setArray(new Float32Array(arr)).setType(type).setBuffer(buf);
  const material = doc.createMaterial(name).setRoughnessFactor(0.85).setMetallicFactor(0);
  const prim = doc.createPrimitive().setAttribute('POSITION', acc(m.pos, 'VEC3')).setAttribute('NORMAL', acc(m.nrm, 'VEC3')).setAttribute('TEXCOORD_0', acc(m.uv, 'VEC2')).setMaterial(material);
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
}
await MeshoptEncoder.ready;
await doc.transform(weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await io.write(process.argv[3], doc);
// colliders: 1 m occupancy grid of everything taller than 2.5 m, merged into rectangles
const G = 1, W = Math.ceil((bx1 - bx0) / G) + 1, Hh = Math.ceil((bz1 - bz0) / G) + 1, occ = new Uint8Array(W * Hh);
for (const m of Object.values(mats)) for (let i = 0; i < m.pos.length; i += 9) {
  const ys = [m.pos[i + 1], m.pos[i + 4], m.pos[i + 7]];
  if (Math.max(...ys) < 2.5) continue;
  const xs = [m.pos[i], m.pos[i + 3], m.pos[i + 6]], zs = [m.pos[i + 2], m.pos[i + 5], m.pos[i + 8]];
  const c0 = Math.floor((Math.min(...xs) + ox - bx0) / G), c1 = Math.floor((Math.max(...xs) + ox - bx0) / G);
  const r0 = Math.floor((Math.min(...zs) + oz - bz0) / G), r1 = Math.floor((Math.max(...zs) + oz - bz0) / G);
  if ((c1 - c0) * (r1 - r0) > 4000) continue; // skip huge planes
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) occ[r * W + c] = 1;
}
const cols = [];
const used = new Uint8Array(W * Hh);
for (let r = 0; r < Hh; r++) for (let c = 0; c < W; c++) {
  if (!occ[r * W + c] || used[r * W + c]) continue;
  let w = 1; while (c + w < W && occ[r * W + c + w] && !used[r * W + c + w]) w++;
  let h = 1; outer: while (r + h < Hh) { for (let k = 0; k < w; k++) if (!occ[(r + h) * W + c + k] || used[(r + h) * W + c + k]) break outer; h++; }
  for (let rr = r; rr < r + h; rr++) for (let k = 0; k < w; k++) used[rr * W + c + k] = 1;
  if (w * h >= 2) cols.push({ x0: bx0 + c * G - ox, x1: bx0 + (c + w) * G - ox, z0: bz0 + r * G - oz, z1: bz0 + (r + h) * G - oz });
}
writeFileSync(process.argv[4], JSON.stringify({ size: [bx1 - bx0, bz1 - bz0], colliders: cols.map(c => [c.x0, c.z0, c.x1, c.z1].map(v => +v.toFixed(1))) }));
console.log('materials', Object.keys(mats).length, 'groups', all.length, 'colliders', cols.length, 'size', (bx1 - bx0).toFixed(0), (bz1 - bz0).toFixed(0), 'height', Math.max(...all.map(b => b[4] - by0)).toFixed(0));

