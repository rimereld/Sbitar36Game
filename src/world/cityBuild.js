// Turns the pure city layout into three.js meshes.
import * as THREE from 'three';
import { N, BLOCK, ROAD, P, SIZE, roadC, blockRect } from './cityGen.js';
import { canvasTex, signMesh } from './env.js';
import { CarFleet } from './vehicles.js';
import { mergeByMaterial } from './merge.js';
import { lightFog } from './landmark.js';
import { buildHospital } from './hospital.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { facadeMaterials, STYLE_COUNT, BAY, FLOOR, SHOP_H, TILE_W, TILE_H } from './facades.js';
import { mulberry32 } from '../core/rng.js';

// Real photo textures from the city pack (src/district): asphalt, concrete paving, grass, high-rise facades.
const photos = import.meta.glob('../district/*.jpg', { eager: true, query: '?url', import: 'default' });
const PHOTO = n => Object.entries(photos).find(([k]) => k.endsWith('/' + n))?.[1];
const texLoader = new THREE.TextureLoader();
function photo(name, rx = 1, ry = 1) {
  const u = PHOTO(name); if (!u) return null;
  const t = texLoader.load(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const facadeTex = canvasTex(256, 256, (c, W, H) => {
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
  // two arched windows per tile, with a zellige-green frame
  for (const x of [40, 152]) {
    c.fillStyle = '#2a3d4a'; c.beginPath(); c.moveTo(x, 200); c.lineTo(x, 90); c.arc(x + 32, 90, 32, Math.PI, 0); c.lineTo(x + 64, 200); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(31,158,147,.55)'; c.lineWidth = 6; c.stroke();
    c.fillStyle = 'rgba(255,220,160,.25)'; c.fillRect(x + 6, 110, 52, 6);
  }
  c.fillStyle = 'rgba(0,0,0,.06)'; c.fillRect(0, 240, W, 16);
});
const plainTex = canvasTex(256, 256, (c, W, H) => {
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
  for (const x of [30, 140]) for (const y of [50, 150]) { c.fillStyle = '#2a3d4a'; c.fillRect(x, y, 80, 60); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(x, y + 28, 80, 4); }
});
const markTex = canvasTex(256, 256, (c, W, H) => {
  c.clearRect(0, 0, W, H);
  c.fillStyle = '#e8c547'; c.fillRect(W / 2 - 4, 0, 8, H * 0.55);
  c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(10, 0, 6, H); c.fillRect(W - 16, 0, 6, H);
});
const roadTex = canvasTex(256, 256, (c, W, H) => {
  c.fillStyle = '#3b3d42'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 2500; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; c.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  c.fillStyle = '#e8c547'; c.fillRect(W / 2 - 4, 0, 8, H * 0.55); // dashed centre line
  c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(10, 0, 6, H); c.fillRect(W - 16, 0, 6, H);
});
const zelligeTex = canvasTex(128, 128, (c, W) => {
  const cols = ['#1f9e93', '#f4efe6', '#2b5d8a', '#e8c547'];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    c.fillStyle = cols[(x + y) % 4]; c.fillRect(x * 32, y * 32, 32, 32);
    c.fillStyle = cols[(x + y + 2) % 4]; c.beginPath(); c.moveTo(x * 32 + 16, y * 32 + 3); c.lineTo(x * 32 + 29, y * 32 + 16); c.lineTo(x * 32 + 16, y * 32 + 29); c.lineTo(x * 32 + 3, y * 32 + 16); c.fill();
  }
}, [4, 1]);

/** Box whose side UVs hold a whole number of window bays across each face. */
function boxBays(w, h, d, tileH) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, nrm = g.attributes.normal;
  const bw = Math.max(1, Math.round(w / BAY)) / 4, bd = Math.max(1, Math.round(d / BAY)) / 4;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
    if (ny > 0.5) continue;
    uv.setXY(i, uv.getX(i) * (nx > 0.5 ? bd : bw), uv.getY(i) * h / tileH);
  }
  return g;
}
function boxUV(w, h, d, sx, sy) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, nrm = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
    if (ny > 0.5) continue;
    uv.setXY(i, uv.getX(i) * (nx > 0.5 ? d : w) / sx, uv.getY(i) * h / sy);
  }
  return g;
}

export function buildCity(scene, city) {
  const group = new THREE.Group(); scene.add(group);
  // ground, beach and sea
  // the land stops at the beach (it used to run 190 m out and hide the sea)
  const shore = SIZE + ROAD / 2 + 30, gz0 = -200;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE + 400, shore - gz0), new THREE.MeshStandardMaterial({ color: 0xcdb38f, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(SIZE / 2, -0.02, (gz0 + shore) / 2); ground.receiveShadow = true; group.add(ground);
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(SIZE + 400, 40), new THREE.MeshStandardMaterial({ color: 0xead2a0, roughness: 1 }));
  beach.rotation.x = -Math.PI / 2; beach.position.set(SIZE / 2, 0.01, SIZE + ROAD / 2 + 20); beach.receiveShadow = true; group.add(beach);
  const seaMat = new THREE.MeshStandardMaterial({ color: 0x1f6f92, roughness: 0.12, metalness: 0.45, envMapIntensity: 1.3 }); lightFog(seaMat); // keep the sea blue to the horizon
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(SIZE + 1600, 900), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.set(SIZE / 2, -0.3, SIZE + ROAD / 2 + 40 + 450); group.add(sea);

  // roads
  const asphalt = len => { const t = photo('Asphalt_A01_100cm.jpg', ROAD / 4, len / 4); return t ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, color: 0x9a9a9a }) : null; };
  for (let i = 0; i <= N; i++) {
    const len = SIZE + ROAD;
    const tz = roadTex.clone(); tz.needsUpdate = true; tz.repeat.set(1, len / 14);
    const mk = markTex.clone(); mk.needsUpdate = true; mk.repeat.set(1, len / 14);
    for (const along of ['z', 'x']) {
      const base = asphalt(len) || new THREE.MeshStandardMaterial({ map: tz, roughness: 0.95 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(ROAD, len), base);
      m.rotation.x = -Math.PI / 2; if (along === 'x') m.rotation.z = Math.PI / 2;
      m.position.set(along === 'z' ? roadC(i) : SIZE / 2, along === 'z' ? 0.02 : 0.03, along === 'z' ? SIZE / 2 : roadC(i)); m.receiveShadow = true; group.add(m);
      if (PHOTO('Asphalt_A01_100cm.jpg')) { const ov = new THREE.Mesh(m.geometry, new THREE.MeshStandardMaterial({ map: mk, transparent: true, roughness: 0.8, depthWrite: false })); ov.rotation.copy(m.rotation); ov.position.copy(m.position); ov.position.y += 0.004; ov.receiveShadow = true; group.add(ov); }
    }
  }
  const flat = new THREE.Group();
  // plain asphalt patches over intersections to hide crossing lines
  const xMat = PHOTO('Asphalt_A01_100cm.jpg') ? new THREE.MeshStandardMaterial({ map: photo('Asphalt_A01_100cm.jpg', ROAD / 4, ROAD / 4), roughness: 0.92, color: 0x9a9a9a }) : new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.95 });
  const zebraMat = new THREE.MeshStandardMaterial({ map: canvasTex(256, 64, (c, W, H) => { c.clearRect(0, 0, W, H); c.fillStyle = '#f2f2f2'; for (let x = 8; x < W; x += 32) c.fillRect(x, 0, 16, H); }), transparent: true, roughness: 0.9 });
  const zebraGeo = new THREE.PlaneGeometry(ROAD - 2, 3);
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ROAD, ROAD), xMat); m.rotation.x = -Math.PI / 2; m.position.set(roadC(i), 0.04, roadC(j)); m.receiveShadow = true; flat.add(m);
    // zebra crossings (one striped plane each)
    for (const [dx, dz, rot] of [[0, ROAD / 2 - 1.6, 0], [ROAD / 2 - 1.6, 0, Math.PI / 2]]) {
      const z = new THREE.Mesh(zebraGeo, zebraMat);
      z.rotation.x = -Math.PI / 2; z.rotation.z = rot; z.position.set(roadC(i) + dx, 0.05, roadC(j) + dz); flat.add(z);
    }
  }
  // sidewalks (raised block bases)
  const walkT = photo('Concrete_Flooring_H01_2m.jpg', BLOCK / 2, BLOCK / 2), grassT = photo('Grass_C_200cm.jpg', BLOCK / 3, BLOCK / 3);
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xbdb8ae, roughness: 0.8 });
  const walkMat = new THREE.MeshStandardMaterial({ color: walkT ? 0xe8dcc8 : 0xd8cbb5, map: walkT, roughness: 1 }), parkMat = new THREE.MeshStandardMaterial({ color: grassT ? 0xffffff : 0x6f9a4a, map: grassT, roughness: 1 });
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const r = blockRect(i, j), park = [[2, 2], [1, 4], [4, 0]].some(([a, b]) => a === i && b === j);
    const m = new THREE.Mesh(new THREE.BoxGeometry(BLOCK, 0.18, BLOCK), walkMat); m.position.set((r.x0 + r.x1) / 2, 0.09, (r.z0 + r.z1) / 2); m.receiveShadow = true; flat.add(m);
    for (const [w, d, x, z] of [[BLOCK, 0.35, 0, -BLOCK / 2 + 0.175], [BLOCK, 0.35, 0, BLOCK / 2 - 0.175], [0.35, BLOCK - 0.7, -BLOCK / 2 + 0.175, 0], [0.35, BLOCK - 0.7, BLOCK / 2 - 0.175, 0]]) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), kerbMat); k.position.set((r.x0 + r.x1) / 2 + x, 0.1, (r.z0 + r.z1) / 2 + z); k.receiveShadow = true; flat.add(k);
    }
    if (park) { const g2 = new THREE.Mesh(new THREE.BoxGeometry(BLOCK - 6, 0.2, BLOCK - 6), parkMat); g2.position.set((r.x0 + r.x1) / 2, 0.1, (r.z0 + r.z1) / 2); g2.receiveShadow = true; flat.add(g2); }
  }

  group.add(mergeByMaterial(flat, { castShadow: false }));

  // buildings: one streaming cell per block, two levels of detail per building
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xcfc2ad, roughness: 1 });
  const matCache = {}, farCache = {}, awnCache = {}, cells = {};
  const ledgeMat = new THREE.MeshStandardMaterial({ color: 0xe4dccd, roughness: 0.85 }), roofTopMat = new THREE.MeshStandardMaterial({ color: 0xb9ab95, roughness: 1 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.5 }), tankGeo = new THREE.CylinderGeometry(0.7, 0.7, 1.4, 12);
  const dishGeo = new THREE.SphereGeometry(0.55, 12, 6, 0, Math.PI * 2, 0, 0.9);
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  for (const b of city.buildings) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, key = b.color + (b.arches ? 'a' : 'p');
    const cx = b.x0 + w / 2, cz = b.z0 + d / 2, ck = Math.floor(cx / P) + ',' + Math.floor(cz / P);
    const cell = cells[ck] ||= { x: (Math.floor(cx / P) + 0.5) * P, z: (Math.floor(cz / P) + 0.5) * P, near: new THREE.Group(), far: new THREE.Group() };
    const tall = b.h > 22 && PHOTO('facade_5.jpg');
    const hash = Math.abs(Math.round(b.x0 * 7.3 + b.z0 * 3.1));
    const near = new THREE.Group();
    // storeys snap to real floor heights: a 4.2 m shop floor, then 3.2 m apartment floors
    const H = tall ? b.h : SHOP_H + Math.max(1, Math.round((b.h - SHOP_H) / FLOOR)) * FLOOR;
    if (tall) {
      const fac = (Math.round(b.x0 + b.z0) % 2) ? 'NEWFACADE.jpg' : 'facade_5.jpg';
      const wall = matCache[fac + b.color] ||= new THREE.MeshStandardMaterial({ color: new THREE.Color(b.color).lerp(new THREE.Color(0xffffff), 0.6), map: photo(fac), roughness: 0.55, metalness: 0.05 });
      const m = new THREE.Mesh(boxUV(w, H, d, fac === 'NEWFACADE.jpg' ? 15 : 12, fac === 'NEWFACADE.jpg' ? 14 : 7), [wall, wall, roofMat, roofMat, wall, wall]);
      m.position.y = H / 2; m.castShadow = true; m.receiveShadow = true; near.add(m);
    } else {
      // tall and wide blocks lean modern, small ones are older plaster buildings
      const style = H > 18 && hash % 3 === 0 ? 4 : hash % (STYLE_COUNT - 1);
      const M = facadeMaterials(style, hash % 3, b.color);
      const shop = new THREE.Mesh(boxBays(w + 0.24, SHOP_H, d + 0.24, SHOP_H), [M.shop, M.shop, roofMat, roofMat, M.shop, M.shop]);
      shop.position.y = SHOP_H / 2; shop.castShadow = true; shop.receiveShadow = true; near.add(shop);
      const up = new THREE.Mesh(boxBays(w, H - SHOP_H, d, TILE_H), [M.upper, M.upper, roofMat, roofMat, M.upper, M.upper]);
      up.position.y = SHOP_H + (H - SHOP_H) / 2; up.castShadow = true; up.receiveShadow = true; near.add(up);
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.22, d + 0.5), ledgeMat); ledge.position.y = SHOP_H + 0.05; ledge.castShadow = true; near.add(ledge);
    }
    // roof: parapet, stair housing, water tanks, dishes
    const par = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.8, d + 0.4), roofMat); par.position.y = H + 0.2; near.add(par);
    const parIn = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.82, d - 0.4), roofTopMat); parIn.position.y = H + 0.22; near.add(parIn);
    if (hash % 5 < 3) { const sh = new THREE.Mesh(new THREE.BoxGeometry(3, 2.6, 3.4), roofMat); sh.position.set(-w * 0.2, H + 1.3, d * 0.15); sh.castShadow = true; near.add(sh); }
    for (let k = 0; k < 1 + hash % 3; k++) { const tank = new THREE.Mesh(tankGeo, tankMat); tank.position.set(w * (0.25 - k * 0.12), H + 1.0, -d * 0.25); tank.castShadow = true; near.add(tank); }
    if (hash % 4 === 1) { const dish = new THREE.Mesh(dishGeo, tankMat); dish.position.set(w * 0.3, H + 1, d * 0.3); dish.rotation.set(-0.9, hash, 0); near.add(dish); }
    if (b.awning) { const a = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 0.12, 1.6), awnCache[b.awning] ||= new THREE.MeshStandardMaterial({ color: b.awning, roughness: 0.8 })); a.position.set(0, 3.05, d / 2 + 0.85); a.rotation.x = 0.25; a.castShadow = true; near.add(a); }
    // far level: one untextured box, no shadows
    const far = new THREE.Mesh(unitBox, farCache[b.color] ||= new THREE.MeshLambertMaterial({ color: b.color }));
    far.scale.set(w, H, d); far.position.y = H / 2;
    near.position.set(cx - cell.x, 0, cz - cell.z); far.position.x += cx - cell.x; far.position.z += cz - cell.z;
    cell.near.add(near); cell.far.add(far);
  }
  // each block becomes ONE level-of-detail object: merged textured buildings near, merged plain boxes far
  group.userData.cells = Object.values(cells).map(c => {
    const lod = new THREE.LOD(); lod.position.set(c.x, 0, c.z);
    lod.addLevel(mergeByMaterial(c.near), 0); lod.addLevel(mergeByMaterial(c.far, { castShadow: false }), 170);
    lod.userData.x = c.x; lod.userData.z = c.z; group.add(lod); return lod;
  });

  // palms (instanced trunks + fronds)
  const trunkG = new THREE.CylinderGeometry(0.22, 0.32, 1, 7); trunkG.translate(0, 0.5, 0);
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 1 }), city.palms.length);
  const frondG = new THREE.ConeGeometry(0.5, 4.2, 4); frondG.rotateX(Math.PI / 2); frondG.translate(0, 0, 2); frondG.scale(1, 0.25, 1);
  const fronds = new THREE.InstancedMesh(frondG, new THREE.MeshStandardMaterial({ color: 0x3f7a35, roughness: 0.9 }), city.palms.length * 8);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  city.palms.forEach((p, i) => {
    mtx.compose(new THREE.Vector3(p.x, 0, p.z), q.identity(), new THREE.Vector3(1, p.h, 1)); trunks.setMatrixAt(i, mtx);
    for (let k = 0; k < 8; k++) { e.set(0.35 + (k % 2) * 0.25, (k / 8) * Math.PI * 2, 0, 'YXZ'); q.setFromEuler(e); mtx.compose(new THREE.Vector3(p.x, p.h, p.z), q, new THREE.Vector3(1, 1, 1)); fronds.setMatrixAt(i * 8 + k, mtx); }
  });
  trunks.castShadow = fronds.castShadow = true; group.add(trunks, fronds);

  // Dar Lbida Mall: glass curtain wall over a stone base, a canopy, a lit sign, a car park
  if (city.mall) {
    const m = city.mall, w = m.x1 - m.x0, d = m.z1 - m.z0, cx = (m.x0 + m.x1) / 2, cz = (m.z0 + m.z1) / 2, mg = new THREE.Group();
    const glassM = new THREE.MeshStandardMaterial({ color: 0x9fc3d6, metalness: 0.85, roughness: 0.08, envMapIntensity: 1.6 });
    const finM = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.5 }), stoneM = new THREE.MeshStandardMaterial({ color: 0xd8ccb6, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, m.h, d), [glassM, glassM, roofMat, roofMat, glassM, glassM]); body.position.set(cx, m.h / 2, cz); body.castShadow = body.receiveShadow = true; mg.add(body);
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 5.5, d + 0.4), stoneM); base.position.set(cx, 2.75, cz); base.castShadow = true; mg.add(base);
    for (let x = m.x0; x <= m.x1 + 0.1; x += 4) for (const z of [m.z0 - 0.15, m.z1 + 0.15]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.35, m.h - 5.5, 0.3), finM); f.position.set(x, 5.5 + (m.h - 5.5) / 2, z); mg.add(f); }
    for (const y of [10.5, m.h]) { const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.5, d + 0.6), finM); band.position.set(cx, y, cz); mg.add(band); }
    const door = new THREE.Mesh(new THREE.BoxGeometry(10, 4.2, 0.3), new THREE.MeshStandardMaterial({ color: 0x223844, metalness: 0.7, roughness: 0.1, emissive: 0xffd9a0, emissiveIntensity: 0.25 })); door.position.set(cx, 2.1, m.z1 + 0.3); mg.add(door);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 0.35, 5), finM); canopy.position.set(cx, 5, m.z1 + 2.5); canopy.castShadow = true; mg.add(canopy);
    for (const sx of [-7.5, 7.5]) { const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 5, 10), finM); col.position.set(cx + sx, 2.5, m.z1 + 4.7); mg.add(col); }
    const sign = signMesh('DAR LBIDA MALL', { w: 22, h: 3.2, bg: '#2a1f3d', fg: '#ffffff', sub: 'مول الدار البيضاء · Shopping · Food court' }); sign.position.set(cx, 8.2, m.z1 + 0.45); mg.add(sign);
    // car park: lines on the asphalt between the mall and the street
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(w, 16), new THREE.MeshStandardMaterial({ color: 0x4a4c50, roughness: 0.95, map: canvasTex(512, 128, (c, W, H) => { c.fillStyle = '#4a4c50'; c.fillRect(0, 0, W, H); c.fillStyle = '#e8e8e8'; for (let x = 8; x < W; x += 32) { c.fillRect(x, 6, 3, 44); c.fillRect(x, H - 50, 3, 44); } }) }));
    lot.rotation.x = -Math.PI / 2; lot.position.set(cx, 0.2, m.z1 + 9.5); lot.receiveShadow = true; mg.add(lot);
    group.add(mergeByMaterial(mg));
  }
  // shop fronts that are places you can enter: a big lit sign and an awning in the shop's colour
  for (const pl of city.places || []) {
    if (!pl.face) continue;
    const f = pl.face;
    const sign = signMesh(pl.name.toUpperCase(), { w: Math.min(9, f.w), h: 1.3, bg: '#1b1b1f', fg: pl.color, font: `700 ${Math.min(150, Math.round(1500 / pl.name.length))}px Rubik, Arial, sans-serif`, sub: pl.sub });
    sign.position.set(f.x, 3.55, f.z + 0.32); group.add(sign);
    const aw = new THREE.Mesh(new THREE.BoxGeometry(Math.min(9, f.w), 0.12, 1.8), new THREE.MeshStandardMaterial({ color: pl.color, roughness: 0.8 }));
    aw.position.set(f.x, 2.75, f.z + 1.0); aw.rotation.x = 0.22; aw.castShadow = true; group.add(aw);
  }

  // street trees (instanced trunks + leafy crowns), tree pits, benches, bins
  if (city.trees?.length) {
    const T = city.trees, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.17, 1, 6); trunkGeo.translate(0, 0.5, 0);
    const crownParts = [];
    const rr = mulberry32(7);
    const hashN = (x, y, z) => { const v = Math.sin(x * 12.99 + y * 78.23 + z * 37.71) * 43758.5; return v - Math.floor(v); };
    for (let k = 0; k < 9; k++) {
      const g = new THREE.IcosahedronGeometry(0.75 + rr() * 0.4, 1), pos = g.attributes.position;
      // lumpy but watertight: displacement depends only on the vertex position
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), f = 0.88 + hashN(x, y, z) * 0.24; pos.setXYZ(i, x * f, y * f * 0.85, z * f); }
      const a = (k / 8) * Math.PI * 2, rad = k ? 0.9 + rr() * 0.4 : 0;
      g.translate(Math.cos(a) * rad, k ? rr() * 0.9 - 0.2 : 0.7, Math.sin(a) * rad);
      const c = new THREE.Color().setHSL(0.25 + rr() * 0.06, 0.42, 0.2 + rr() * 0.08).convertSRGBToLinear();
      const col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { const v = 0.75 + (pos.getY(i) + 1.5) * 0.12; col.set([c.r * v, c.g * v, c.b * v], i * 3); } // lighter on top
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); crownParts.push(g);
    }
    for (const g of crownParts) g.deleteAttribute('uv');
    const crownGeo = mergeGeometries(crownParts);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x6e5a48, roughness: 1 }), T.length);
    const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), T.length);
    const pits = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 0.03, 1.3), new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 1 }), T.length);
    T.forEach((t, i) => {
      M4.compose(V.set(t.x, 0.18, t.z), Q.identity(), S.set(1, t.h * 0.55, 1)); trunks.setMatrixAt(i, M4);
      Q.setFromEuler(new THREE.Euler(0, i * 2.4, 0)); M4.compose(V.set(t.x, 0.18 + t.h * 0.62, t.z), Q, S.set(t.s, t.s, t.s)); crowns.setMatrixAt(i, M4);
      M4.compose(V.set(t.x, 0.19, t.z), Q.identity(), S.set(1, 1, 1)); pits.setMatrixAt(i, M4);
    });
    trunks.castShadow = crowns.castShadow = true; crowns.receiveShadow = true; pits.receiveShadow = true;
    group.add(trunks, crowns, pits);
    // benches: slatted wood on cast-iron legs
    const benchParts = [];
    const bp = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); const col = new Float32Array(g.attributes.position.count * 3); const cc = new THREE.Color(c); for (let i = 0; i < col.length; i += 3) col.set([cc.r, cc.g, cc.b], i); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); benchParts.push(g); };
    for (const z of [-0.2, -0.05, 0.1]) bp(1.8, 0.05, 0.12, 0, 0.45, z, 0x8a5a36);
    for (const y of [0.65, 0.8]) bp(1.8, 0.1, 0.04, 0, y, 0.2, 0x8a5a36);
    for (const x of [-0.75, 0.75]) { bp(0.06, 0.45, 0.5, x, 0.225, 0, 0x2a2d30); bp(0.06, 0.5, 0.06, x, 0.7, 0.22, 0x2a2d30); }
    const benchGeo = mergeGeometries(benchParts), B = city.benches;
    const benches = new THREE.InstancedMesh(benchGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), B.length);
    B.forEach((b, i) => { M4.compose(V.set(b.x, 0.18, b.z), Q.setFromEuler(new THREE.Euler(0, b.yaw + Math.PI, 0)), S.set(1, 1, 1)); benches.setMatrixAt(i, M4); });
    benches.castShadow = true; group.add(benches);
    const binGeo = new THREE.CylinderGeometry(0.28, 0.24, 0.9, 10); binGeo.translate(0, 0.45, 0);
    const bins = new THREE.InstancedMesh(binGeo, new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.6, metalness: 0.2 }), city.bins.length);
    city.bins.forEach((b, i) => { M4.compose(V.set(b.x, 0.18, b.z), Q.identity(), S.set(1, 1, 1)); bins.setMatrixAt(i, M4); });
    bins.castShadow = true; group.add(bins);
    for (const m of [trunks, crowns, pits, benches, bins]) m.computeBoundingSphere();
  }

  // street lamps along the Corniche
  const poleM = new THREE.MeshStandardMaterial({ color: 0x2a3a3a, metalness: 0.5 }), bulbM = new THREE.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xffd890, emissiveIntensity: 1.5 });
  const corniche = new THREE.Group();
  for (const l of city.lamps) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6, 6), poleM); p.position.set(l.x, 3, l.z); corniche.add(p);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), bulbM); b.position.set(l.x, 6.1, l.z); corniche.add(b);
  }
  group.add(mergeByMaterial(corniche));

  // street lamps on every avenue (instanced) and cars parked along the kerbs
  const rng = mulberry32(99), lampPos = [];
  for (let i = 0; i <= N; i++) for (let k = 0; k < N; k++) for (const t of [0.25, 0.75]) for (const side of [-1, 1]) {
    const a = roadC(k) + t * P, o = roadC(i) + side * (ROAD / 2 + 0.6);
    lampPos.push([o, a], [a, o]);
  }
  const poleG = new THREE.CylinderGeometry(0.07, 0.1, 7, 6); poleG.translate(0, 3.5, 0);
  const headG = new THREE.BoxGeometry(0.5, 0.15, 0.9);
  const poles = new THREE.InstancedMesh(poleG, poleM, lampPos.length), heads = new THREE.InstancedMesh(headG, bulbM, lampPos.length);
  const mm = new THREE.Matrix4();
  lampPos.forEach(([x, z], k) => { mm.makeTranslation(x, 0.18, z); poles.setMatrixAt(k, mm); mm.makeTranslation(x, 7.1, z); heads.setMatrixAt(k, mm); });
  poles.castShadow = true; group.add(poles, heads);
  const parked = new CarFleet(group, 96);
  const PARK = [0xf2f2f2, 0x1b1b1b, 0xb0b8c0, 0x7a1f2b, 0x2b5d8a, 0xc8211f, 0xd9c6a0];
  for (let i = 0; i <= N; i++) for (let k = 0; k < N; k++) for (const side of [-1, 1]) {
    if (rng() > 0.35) continue;
    const along = rng() < 0.5 ? 'z' : 'x', a = roadC(k) + (0.3 + rng() * 0.4) * P, o = roadC(i) + side * 6.4;
    const car = parked.add(PARK[Math.floor(rng() * PARK.length)], rng() < 0.12 ? 'van' : 'sedan');
    const x = along === 'z' ? o : a, z = along === 'z' ? a : o;
    car.group.position.set(x, 0, z); car.group.rotation.y = along === 'z' ? (side > 0 ? Math.PI : 0) : (side > 0 ? Math.PI / 2 : -Math.PI / 2);
    parked.update();
    const hw = along === 'z' ? 1 : 2.3, hd = along === 'z' ? 2.3 : 1;
    city.colliders.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd, parked: true });
  }

  // ---- Sbitar 36 hospital (Art Deco + Moorish entrance, see hospital.js)
  group.userData.hospital = buildHospital(group, city, roofMat);
  group.userData.lampMat = bulbM; // the day/night cycle switches the street lamps on at dusk
  { const H = city.hospital, tw = H.tower, tH = Math.max(tw.h, 26);
    const cross = signMesh('+', { w: 5, h: 5, bg: '#d82f2f', font: '900 600px Arial' }); cross.position.set((tw.x0 + tw.x1) / 2, tH - 4, tw.z1 + 0.45); group.add(cross);
    // visitor parking on the west side of the forecourt
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshStandardMaterial({ color: 0x45474c, roughness: 0.9 })); lot.rotation.x = -Math.PI / 2; lot.position.set(H.parking.x - 2, 0.21, H.parking.z); lot.receiveShadow = true; group.add(lot);
    for (let k = -2; k <= 2; k++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 4.5), new THREE.MeshStandardMaterial({ color: 0xffffff })); l.rotation.x = -Math.PI / 2; l.position.set(H.parking.x - 2 + k * 3.2, 0.22, H.parking.z); group.add(l); } }
  return group;
}

/** Glowing objective marker (cylinder of light). */
export function makeMarker(color = 0x3dff9a) {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 3, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 1.5; g.add(beam);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.8, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.25; g.add(ring);
  g.userData.t = 0;
  g.tick = dt => { g.userData.t += dt; beam.material.opacity = 0.18 + Math.sin(g.userData.t * 3) * 0.08; ring.scale.setScalar(1 + Math.sin(g.userData.t * 3) * 0.06); };
  return g;
}
export { P };
