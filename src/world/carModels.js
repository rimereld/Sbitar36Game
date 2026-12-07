// Realistic player cars, chosen at character select.
// Any model works: it is scaled to real length, its wheels are found by shape and position
// and put on pivots so they spin and steer.
import * as THREE from 'three';
import { mergeByMaterial } from './merge.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const files = import.meta.glob('../cars/*', { eager: true, query: '?url', import: 'default' });
const F = name => Object.entries(files).find(([k]) => k.endsWith('/' + name))?.[1];

export const CARS = [
  { id: 'gtr', name: 'Nissan GT-R R35 Nismo', file: 'gtr.glb', length: 4.69, mods: { speed: 1.18 } },
  { id: 'w126', name: 'Mercedes-Benz 560 SEL', file: 'mercedes.glb', length: 5.16, mods: { speed: 1.0 } },
  { id: 'chiron', name: 'Bugatti Chiron', file: 'bugatti.glb', length: 4.54, mods: { speed: 1.32 } },
  { id: 'p1', name: 'McLaren P1 GTR', file: 'mclaren.fbx', length: 4.6, mods: { speed: 1.25 },
    textures: { grizly: 'mclaren-scifi.jpg', 'material_basecolor.jpeg': 'mclaren-wheel.jpg', 'material.036_basecolor.png': 'mclaren-tyre.png', '': 'mclaren-carbon.jpg' } }
];
const LOADED = {};
export const carById = id => CARS.find(c => c.id === id && LOADED[c.id]);
export const availableCars = () => CARS.filter(c => LOADED[c.id]);

function loadOne(def) {
  const url = F(def.file); if (!url) return Promise.resolve(null);
  return new Promise((res) => {
    const mgr = new THREE.LoadingManager();
    if (def.textures) mgr.setURLModifier(u => {
      if (u === url || u.startsWith('data:') || u.startsWith('blob:')) return u;
      const low = decodeURIComponent(u).toLowerCase();
      for (const [k, v] of Object.entries(def.textures)) if (k && low.includes(k)) return F(v) || u;
      return F(def.textures['']) || u;
    });
    const done = o => res(o.scene || o), fail = e => { console.warn('car', def.id, e); res(null); };
    if (def.file.endsWith('.fbx')) new FBXLoader(mgr).load(url, done, undefined, fail);
    else { const l = new GLTFLoader(mgr); l.setMeshoptDecoder(MeshoptDecoder); l.load(url, done, undefined, fail); }
  });
}

export async function preloadCars(onProgress = () => {}) {
  let n = 0;
  for (const def of CARS) {
    const obj = await loadOne(def);
    if (obj) LOADED[def.id] = normalise(obj, def);
    onProgress(++n / CARS.length, def.name);
  }
}

/** Scale to real length, face +z, sit on the ground, tag wheels. */
function normalise(obj, def) {
  obj.updateMatrixWorld(true);
  obj.traverse(o => {
    if (!o.isMesh) return;
    if (/референс|reference|^plane$|ground|shadow/i.test(o.name)) { o.visible = false; return; }
    o.castShadow = true; o.receiveShadow = true;
    o.material = [].concat(o.material).map(m => {
      if (m.isMeshStandardMaterial) return m;
      // the McLaren's windows come as a neon-green placeholder material (#00ff99): treat that as glass too
      const glass = m.opacity < 0.95 || /glass|стекл|window/i.test(m.name) || m.color?.getHex?.() === 0x00ff99;
      if (glass) return new THREE.MeshStandardMaterial({ name: m.name, color: 0x18232b, transparent: true, opacity: 0.62, metalness: 0.9, roughness: 0.04, envMapIntensity: 1.6, depthWrite: false });
      return new THREE.MeshStandardMaterial({ name: m.name, color: m.color, map: m.map, transparent: m.transparent || glass, opacity: glass ? Math.min(m.opacity, 0.45) : m.opacity, metalness: glass ? 0.1 : 0.55, roughness: glass ? 0.05 : 0.32 });
    });
    if (o.material.length === 1) o.material = o.material[0];
  });
  const box = new THREE.Box3();
  obj.traverse(o => { if (o.isMesh && o.visible) box.expandByObject(o); });
  const size = box.getSize(new THREE.Vector3());
  const wrap = new THREE.Group(), inner = new THREE.Group();
  inner.add(obj); wrap.add(inner);
  if (size.x > size.z) inner.rotation.y = Math.PI / 2; // long axis must be z
  const s = def.length / Math.max(size.x, size.z);
  inner.scale.setScalar(s);
  wrap.updateMatrixWorld(true);
  const b2 = new THREE.Box3(); obj.traverse(o => { if (o.isMesh && o.visible) b2.expandByObject(o); });
  inner.position.y -= b2.min.y; inner.position.x -= (b2.min.x + b2.max.x) / 2; inner.position.z -= (b2.min.z + b2.max.z) / 2;
  wrap.updateMatrixWorld(true);
  return { wrap, def };
}

/** A fresh instance with spinning, steering wheels. Same shape as makeCar(): { group, wheels, steer, length }. */
export function makeRealCar(id) {
  const L = LOADED[id];
  L.proto ||= buildProto(id);
  const group = L.proto.clone(true), wheels = [], steer = [];
  group.traverse(o => { if (o.userData.spin) wheels.push(o); if (o.userData.steer) steer.push(o); });
  return { group, wheels, steer, length: L.def.length, real: true };
}
/** Find the wheels once, then merge everything else into one mesh per material (90+ meshes → ~10). */
function buildProto(id) {
  const L = LOADED[id];
  const group = L.wrap.clone(true); group.updateMatrixWorld(true);
  const full = new THREE.Box3(); group.traverse(o => { if (o.isMesh && o.visible) full.expandByObject(o); });
  const W = full.max.x - full.min.x, H = full.max.y - full.min.y;
  // wheel parts: round in side view, low, near the outer edge
  const quads = {};
  group.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    const round = sz.y > 0.25 && sz.y < 0.95 && sz.z / sz.y > 0.75 && sz.z / sz.y < 1.3;
    const named = /wheel|tire|tyre|rim|jante/i.test(o.name) && !/brake|caliper/i.test(o.name);
    if ((round || named) && c.y < full.min.y + H * 0.45 && Math.abs(c.x) > W * 0.22 && sz.x < W * 0.35) {
      const k = (c.x > 0 ? 'L' : 'R') + (c.z > 0 ? 'F' : 'B');
      (quads[k] ||= []).push({ o, c });
    }
  });
  const wheels = [], steer = [];
  for (const [k, parts] of Object.entries(quads)) {
    const c = parts.reduce((a, p) => a.add(p.c), new THREE.Vector3()).divideScalar(parts.length);
    const steerPivot = new THREE.Group(); steerPivot.position.copy(c); group.add(steerPivot);
    const spin = new THREE.Group(); steerPivot.add(spin); steerPivot.updateMatrixWorld(true);
    for (const p of parts) spin.attach(p.o);
    spin.userData.spin = true; if (k.endsWith('F')) steerPivot.userData.steer = true;
    wheels.push(spin);
  }
  for (const w of wheels) { w.traverse(o => { if (o.isMesh) o.userData.keep = true; }); }
  mergeByMaterial(group);
  for (const w of wheels) { w.traverse(o => { if (o.isMesh) o.userData.keep = false; }); mergeByMaterial(w); }
  return group;
}
