// Artlist text-to-3D pieces come in at ~1.4M triangles and three 2K maps each.
// This simplifies them to a game budget, shrinks the maps to 1024 JPEG and meshopt-compresses.
//   node scripts/slim-furniture.mjs src/home/raw/bed.glb src/home/bed.glb 40000
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [inp, out, target = '30000'] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
const count = () => { let n = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) n += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3; return n | 0; };
const before = count();
await doc.transform(weld({ tolerance: 0.0001 }), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, +target / before), error: 0.01 }), prune(), dedup());
for (const t of doc.getRoot().listTextures()) {
  const size = /normal/i.test(t.getName()) ? 1024 : 1024;
  const buf = await sharp(Buffer.from(t.getImage())).resize(size, size, { fit: 'inside' }).jpeg({ quality: 82 }).toBuffer();
  t.setImage(new Uint8Array(buf)).setMimeType('image/jpeg');
}
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, doc);
console.log(out, 'tris', before, '->', count());
