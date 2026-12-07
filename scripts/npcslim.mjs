// NPC diet: 1024px base colour only (drop normal + metal/rough maps), JPEG; keeps skin + animations.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup } from '@gltf-transform/functions';
import sharp from 'sharp';
const [inp, out, size = '1024', keepNormal] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inp);
for (const m of doc.getRoot().listMaterials()) {
  if (!keepNormal) m.setNormalTexture(null);
  m.setMetallicRoughnessTexture(null); m.setMetallicFactor(0); m.setRoughnessFactor(0.85);
}
await doc.transform(prune(), dedup());
for (const t of doc.getRoot().listTextures()) {
  const buf = await sharp(Buffer.from(t.getImage())).resize(+size, +size, { fit: 'inside' }).jpeg({ quality: 80 }).toBuffer();
  t.setImage(new Uint8Array(buf)).setMimeType('image/jpeg');
}
await io.write(out, doc);
