// Sbitar 36 from the street: a white 1930s Art Deco public hospital with a Moorish entrance pavilion,
// zellige, a green-tiled roof, a bilingual plaque, the national flag, a cobbled forecourt with palms
// and lanterns, and an ambulance at the Urgences door. Everything static is merged into few meshes.
import * as THREE from 'three';
import { canvasTex, signMesh } from './env.js';
import { facadeMaterials, SHOP_H, TILE_H, BAY } from './facades.js';
import { mergeByMaterial } from './merge.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Artlist image-to-3D model of the building (slimmed into src/hospital/hospital.glb). When it is there it
// replaces the boxy wing and tower; the entrance pavilion, signs, forecourt and flag stay. HOSPITAL_FIT turns
// and fits the model to the block (the model's front must face the street, +z).
const HGLB = Object.values(import.meta.glob('../hospital/hospital.glb', { eager: true, query: '?url', import: 'default' }))[0];
export const HOSPITAL_FIT = { rotY: 0 };

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
function bx(p, w, h, d, m, x, y, z) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y + h / 2, z); b.castShadow = true; b.receiveShadow = true; p.add(b); return b; }
function boxBays(w, h, d, tileH) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, nrm = g.attributes.normal;
  const bw = Math.max(1, Math.round(w / BAY)) / 4, bd = Math.max(1, Math.round(d / BAY)) / 4;
  for (let i = 0; i < uv.count; i++) { const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)); if (ny > 0.5) continue; uv.setXY(i, uv.getX(i) * (nx > 0.5 ? bd : bw), uv.getY(i) * h / tileH); }
  return g;
}

const zellige = canvasTex(256, 256, (c, W) => {
  const cols = ['#0f6b5e', '#f1e7d2', '#1d4f8a', '#f1e7d2', '#c08a2e'];
  c.fillStyle = '#f1e7d2'; c.fillRect(0, 0, W, W);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    c.save(); c.translate(x * 32 + 16, y * 32 + 16); c.rotate(Math.PI / 4); c.fillStyle = cols[(x + y * 2) % 5]; c.fillRect(-9, -9, 18, 18); c.restore();
    c.fillStyle = cols[(x * 3 + y) % 5]; c.beginPath(); c.arc(x * 32, y * 32, 6, 0, 7); c.fill();
  }
}, [6, 1]);
const greenTiles = canvasTex(256, 256, (c, W, H) => {
  for (let y = 0; y < H; y += 16) for (let x = (y / 16) % 2 ? -8 : 0; x < W; x += 16) { const l = 40 + Math.random() * 20; c.fillStyle = `hsl(150,55%,${l * 0.6}%)`; c.beginPath(); c.arc(x + 8, y + 8, 9, 0, Math.PI); c.fill(); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(x + 3, y + 9, 10, 2); }
}, [8, 2]);
const cobbles = canvasTex(256, 256, (c, W, H) => {
  c.fillStyle = '#6f645a'; c.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 20) for (let x = (y / 20) % 2 ? -10 : 0; x < W; x += 22) { const l = 120 + Math.random() * 50; c.fillStyle = `rgb(${l},${l * 0.9 | 0},${l * 0.78 | 0})`; c.beginPath(); c.roundRect ? c.roundRect(x + 1, y + 1, 20, 18, 5) : c.rect(x + 1, y + 1, 20, 18); c.fill(); }
}, [24, 8]);
// horseshoe arch portal: zellige frame, carved plaster, warm-lit wrought-iron door
const portalTex = canvasTex(512, 640, (c, W, H) => {
  c.fillStyle = '#f3ede1'; c.fillRect(0, 0, W, H);
  const zg = c.createPattern(zellige.image, 'repeat'); c.fillStyle = zg; c.fillRect(0, 0, W, H);
  c.fillStyle = '#f3ede1'; c.fillRect(30, 30, W - 60, H - 30);
  for (let i = 0; i < 60; i++) { c.strokeStyle = `rgba(160,140,110,${0.15 + Math.random() * 0.15})`; c.beginPath(); const x = 40 + Math.random() * (W - 80), y = 40 + Math.random() * 150; c.arc(x, y, 6 + Math.random() * 10, 0, 7); c.stroke(); } // carved stucco
  const ax = W / 2, ay = 260, r = 170;
  c.fillStyle = '#0f6b5e'; c.beginPath(); c.arc(ax, ay, r + 18, Math.PI * 0.85, Math.PI * 2.15); c.lineTo(ax + r + 18, H); c.lineTo(ax - r - 18, H); c.closePath(); c.fill();
  const g = c.createLinearGradient(0, ay - r, 0, H); g.addColorStop(0, '#ffd28a'); g.addColorStop(1, '#ff9f45');
  c.fillStyle = g; c.beginPath(); c.arc(ax, ay, r, Math.PI * 0.85, Math.PI * 2.15); c.lineTo(ax + r, H); c.lineTo(ax - r, H); c.closePath(); c.fill();
  c.strokeStyle = '#1d1a16'; c.lineWidth = 5; // wrought-iron lattice
  for (let x = ax - r; x <= ax + r; x += 34) { c.beginPath(); c.moveTo(x, ay - r); c.lineTo(x, H); c.stroke(); }
  for (let y = ay - r + 30; y < H; y += 40) for (let x = ax - r + 17; x < ax + r; x += 34) { c.beginPath(); c.arc(x, y, 12, 0, 7); c.stroke(); }
  c.lineWidth = 9; c.beginPath(); c.moveTo(ax, ay - r); c.lineTo(ax, H); c.stroke();
});
const flagTex = canvasTex(300, 200, (c, W, H) => {
  c.fillStyle = '#c1272d'; c.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2, R = 52, pts = [];
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 4 / 5; pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); }
  c.strokeStyle = '#006233'; c.lineWidth = 9; c.lineJoin = 'miter'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.stroke();
});

export function buildHospital(group, city, roofMat) {
  const H = city.hospital, tw = H.tower, wg = H.wing, st = new THREE.Group();
  const white = facadeMaterials(0, 0, 0xf7f3ea).upper, ground = new THREE.MeshStandardMaterial({ color: 0xf3ede1, roughness: 0.6 });
  const fx = H.entrance.x, fz = wg.z1;
  // wing: arcaded ground floor (zellige dado) + two Art Deco floors; tower: deco floors all the way up
  const ww = wg.x1 - wg.x0, wd = wg.z1 - wg.z0, wcx = (wg.x0 + wg.x1) / 2, wcz = (wg.z0 + wg.z1) / 2;
  const box3d = !!HGLB, body = new THREE.Group(); if (!box3d) st.add(body); // procedural body only without the 3D model
  bx(body, ww, SHOP_H, wd, ground, wcx, 0, wcz);
  const wingUp = new THREE.Mesh(boxBays(ww, TILE_H * 1.5, wd, TILE_H), [white, white, roofMat, roofMat, white, white]); wingUp.position.set(wcx, SHOP_H + TILE_H * 0.75, wcz); wingUp.castShadow = wingUp.receiveShadow = true; body.add(wingUp);
  const wingTop = SHOP_H + TILE_H * 1.5;
  const tH = Math.max(tw.h, wingTop + 12), twW = tw.x1 - tw.x0, twD = tw.z1 - tw.z0;
  const towerM = new THREE.Mesh(boxBays(twW, tH, twD, TILE_H), [white, white, roofMat, roofMat, white, white]); towerM.position.set((tw.x0 + tw.x1) / 2, tH / 2, (tw.z0 + tw.z1) / 2); towerM.castShadow = towerM.receiveShadow = true; body.add(towerM);
  const cornice = mat(0xe8e1d2);
  for (const [cx, cz, w, d, y] of [[wcx, wcz, ww + 0.8, wd + 0.8, wingTop], [(tw.x0 + tw.x1) / 2, (tw.z0 + tw.z1) / 2, twW + 0.8, twD + 0.8, tH], [wcx, wcz, ww + 0.5, wd + 0.5, SHOP_H]]) bx(body, w, 0.5, d, cornice, cx, y - 0.1, cz);
  // ground-floor arcade along the street front: arches with dark glazing and a zellige dado
  const arch = canvasTex(256, 256, (c, W, Hh) => { c.fillStyle = '#f3ede1'; c.fillRect(0, 0, W, Hh); c.fillStyle = '#2b3640'; c.beginPath(); c.moveTo(48, Hh); c.lineTo(48, 110); c.arc(128, 110, 80, Math.PI, 0); c.lineTo(208, Hh); c.fill(); c.fillStyle = 'rgba(255,210,140,.35)'; c.fillRect(60, 150, 136, 106); c.strokeStyle = '#d9cfbd'; c.lineWidth = 8; c.beginPath(); c.arc(128, 110, 86, Math.PI, 0); c.stroke(); }, [Math.round(ww / 4.2), 1]);
  const arcade = new THREE.Mesh(new THREE.PlaneGeometry(ww, SHOP_H - 1), new THREE.MeshStandardMaterial({ map: arch, roughness: 0.55 })); arcade.position.set(wcx, (SHOP_H - 1) / 2 + 1, fz + 0.02); body.add(arcade);
  const dado = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.2, 1.0, 0.12), new THREE.MeshStandardMaterial({ map: zellige, roughness: 0.3 })); dado.position.set(wcx, 0.5, fz + 0.06); body.add(dado);
  if (box3d) new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(HGLB, g => {
    const o = g.scene; o.rotation.y = HOSPITAL_FIT.rotY; o.updateMatrixWorld(true);
    let b = new THREE.Box3().setFromObject(o); const d = b.getSize(new THREE.Vector3());
    const W = wg.x1 - wg.x0 + 2, D = wg.z1 - tw.z0, k = Math.min(W / d.x, D / d.z); o.scale.setScalar(k); o.updateMatrixWorld(true);
    b = new THREE.Box3().setFromObject(o); const c = b.getCenter(new THREE.Vector3());
    o.position.set(wcx - c.x, -b.min.y, (tw.z0 + wg.z1) / 2 - c.z);
    o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
    group.add(o);
  });
  // entrance pavilion
  const pw = 13, pd = 3.2, ph = 10.5, pz = fz + pd / 2;
  bx(st, pw, ph, pd, ground, fx, 0, pz);
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(8, 10), new THREE.MeshStandardMaterial({ map: portalTex, roughness: 0.5, emissive: 0xffffff, emissiveMap: portalTex, emissiveIntensity: 0.18 })); portal.position.set(fx, 5, fz + pd + 0.02); st.add(portal);
  for (const s of [-1, 1]) { bx(st, 0.9, ph + 0.4, 0.9, cornice, fx + s * (pw / 2 - 0.45), 0, fz + pd - 0.2); const lan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.6, 8), new THREE.MeshStandardMaterial({ color: 0x3a2a18, emissive: 0xffb050, emissiveIntensity: 1.4 })); lan.position.set(fx + s * 4.6, 3.6, fz + pd + 0.45); st.add(lan); }
  // green glazed-tile roof over the pavilion (four-sided pyramid) and a tiled awning
  const roof = new THREE.Mesh(new THREE.ConeGeometry(9.4, 3.2, 4, 1), new THREE.MeshStandardMaterial({ map: greenTiles, roughness: 0.35, metalness: 0.15 })); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.35); roof.position.set(fx, ph + 1.6, pz); roof.castShadow = true; st.add(roof);
  const awn = new THREE.Mesh(new THREE.BoxGeometry(pw + 1.2, 0.35, 1.6), new THREE.MeshStandardMaterial({ map: greenTiles, roughness: 0.35 })); awn.position.set(fx, 4.4 + 5.6, fz + pd + 0.6); awn.rotation.x = 0.35; st.add(awn);
  // facade signs: bilingual plaque + "HÔPITAL PUBLIC" frieze + Urgences
  const plaque = signMesh('SBITAR 36', { w: 9, h: 2.4, bg: '#efe2c4', fg: '#2a2116', font: '700 170px Georgia, serif', sub: 'المستشفى العمومي ٣٦' }); plaque.position.set(fx, ph + 4.2, pz - 0.6); group.add(plaque);
  const frieze = signMesh('HÔPITAL PUBLIC', { w: 7.2, h: 0.9, bg: '#0f6b5e', fg: '#f3e6c6', font: '700 130px Georgia, serif' }); frieze.position.set(fx, 9.0, fz + pd + 0.05); group.add(frieze);
  const er = signMesh('URGENCES · المستعجلات', { w: 10, h: 1.6, bg: '#ffffff', fg: '#d82f2f', font: '800 105px Rubik, Arial, sans-serif' }); er.position.set(wg.x0 + 8, 4.4, fz + 0.2); group.add(er);
  // forecourt: cobbles, kerbs, palms, lantern posts, benches
  const fcD = (H.rect.z1 - fz) - 0.4;
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(H.rect.x1 - H.rect.x0 - 0.6, fcD), new THREE.MeshStandardMaterial({ map: cobbles, roughness: 0.85 })); plaza.rotation.x = -Math.PI / 2; plaza.position.set((H.rect.x0 + H.rect.x1) / 2, 0.19, fz + fcD / 2); plaza.receiveShadow = true; st.add(plaza);
  const lampM = mat(0x1d1f22, { metalness: 0.6, roughness: 0.4 }), glowM = new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc070, emissiveIntensity: 1.6 });
  for (const dx of [-16, -8, 8, 16]) { bx(st, 0.14, 4.2, 0.14, lampM, fx + dx, 0.18, fz + 9); const gl = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), glowM); gl.position.set(fx + dx, 4.6, fz + 9); st.add(gl); }
  for (const dx of [-12, 12]) { bx(st, 2.2, 0.45, 0.6, mat(0x8a5a36), fx + dx, 0.18, fz + 5.5); }
  // flag pole + flag (the cloth waves in tick)
  bx(st, 0.12, 13, 0.12, mat(0xd9dde0, { metalness: 0.8, roughness: 0.3 }), fx - 9, 0.18, fz + 6);
  const flagGeo = new THREE.PlaneGeometry(2.4, 1.6, 16, 6), base = flagGeo.attributes.position.array.slice();
  const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.8 })); flag.position.set(fx - 9 + 1.25, 12.2, fz + 6); flag.castShadow = true; group.add(flag);
  group.add(mergeByMaterial(st));
  return {
    tick(t) {
      const p = flagGeo.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = base[i * 3], k = (x + 1.2) / 2.4; p.setZ(i, Math.sin(t * 4 + x * 2.6) * 0.18 * k); p.setY(i, base[i * 3 + 1] - k * k * 0.12); }
      p.needsUpdate = true; flagGeo.computeVertexNormals();
    }
  };
}
