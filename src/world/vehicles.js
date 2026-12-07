// Low-poly car and ambulance meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14); wheelGeo.rotateZ(Math.PI / 2);
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x1b2a38, roughness: 0.15, metalness: 0.6 });
const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff2c0, emissiveIntensity: 1.2 });
const tailMat = new THREE.MeshStandardMaterial({ color: 0x8a0d12, emissive: 0xff2020, emissiveIntensity: 0.6 });

function box(w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; }

/** Car facing +z. Returns { group, wheels[] }. */
export function makeCar(color = 0xd8432f, kind = 'sedan') {
  const g = new THREE.Group(), body = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.35 });
  const L = kind === 'van' ? 5 : 4.3, W = 1.9;
  g.add(box(W, 0.6, L, body, 0, 0.62, 0));
  if (kind === 'van') g.add(box(W - 0.05, 1.3, L * 0.62, body, 0, 1.55, -L * 0.15));
  else {
    const cab = box(W - 0.2, 0.55, L * 0.5, glassMat, 0, 1.2, -0.15); g.add(cab);
    g.add(box(W - 0.24, 0.08, L * 0.46, body, 0, 1.5, -0.15));
  }
  g.add(box(0.4, 0.15, 0.05, lightMat, -0.6, 0.7, L / 2), box(0.4, 0.15, 0.05, lightMat, 0.6, 0.7, L / 2));
  g.add(box(0.4, 0.15, 0.05, tailMat, -0.6, 0.75, -L / 2), box(0.4, 0.15, 0.05, tailMat, 0.6, 0.75, -L / 2));
  const wheels = [];
  for (const [x, z] of [[-W / 2, L * 0.32], [W / 2, L * 0.32], [-W / 2, -L * 0.32], [W / 2, -L * 0.32]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat); w.position.set(x, 0.38, z); w.castShadow = true; g.add(w); wheels.push(w);
  }
  return { group: g, wheels, length: L };
}

/** Ambulance with flashing light bar and red/white livery. */
export function makeAmbulance() {
  const g = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.4 });
  const red = new THREE.MeshStandardMaterial({ color: 0xd82f2f, roughness: 0.4 }), L = 6;
  g.add(box(2.2, 2.3, L * 0.68, white, 0, 1.75, -L * 0.14));
  g.add(box(2.1, 1.2, L * 0.34, white, 0, 1.15, L * 0.32));
  g.add(box(2.0, 0.6, 0.05, glassMat, 0, 1.55, L * 0.49));
  g.add(box(2.24, 0.25, L * 0.68, red, 0, 1.3, -L * 0.14));
  const cross = new THREE.Group();
  cross.add(box(0.02, 0.9, 0.3, red, 0, 0, 0), box(0.02, 0.3, 0.9, red, 0, 0, 0));
  for (const s of [-1, 1]) { const c = cross.clone(); c.position.set(s * 1.12, 2.2, -0.9); g.add(c); }
  const blue = new THREE.MeshStandardMaterial({ color: 0x1040ff, emissive: 0x2060ff, emissiveIntensity: 2 });
  const redL = new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff2020, emissiveIntensity: 2 });
  const bars = [box(0.7, 0.2, 0.3, blue, -0.5, 2.98, L * 0.18), box(0.7, 0.2, 0.3, redL, 0.5, 2.98, L * 0.18)];
  g.add(...bars);
  const lamp = new THREE.PointLight(0x3060ff, 0, 18); lamp.position.set(0, 3.4, L * 0.18); g.add(lamp);
  const wheels = [];
  for (const [x, z] of [[-1.1, L * 0.3], [1.1, L * 0.3], [-1.1, -L * 0.3], [1.1, -L * 0.3]]) { const w = new THREE.Mesh(wheelGeo, wheelMat); w.position.set(x, 0.38, z); g.add(w); wheels.push(w); }
  return {
    group: g, wheels, length: L,
    flash(t) { const on = Math.floor(t * 6) % 2; blue.emissiveIntensity = on ? 3 : 0.2; redL.emissiveIntensity = on ? 0.2 : 3; lamp.color.setHex(on ? 0x3060ff : 0xff3030); lamp.intensity = 25; }
  };
}

export function spinWheels(wheels, speed, dt) { for (const w of wheels) w.rotation.x += (speed * dt) / 0.38; }

// ---------------------------------------------------------------------------
// Instanced fleet: every traffic or parked car of a city drawn in 5 draw calls
// (body + lights per kind, all wheels together) instead of 13 meshes per car.
const KINDS = ['sedan', 'van'];
function coloredBoxes(parts) {
  const geos = parts.map(([w, h, d, x, y, z, c]) => {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z);
    const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  });
  return mergeGeometries(geos, false);
}
function kindGeometry(kind) {
  const L = kind === 'van' ? 5 : 4.3, W = 1.9, P = 0xffffff, G = 0x223040;
  const body = [[W, 0.6, L, 0, 0.62, 0, P]];
  if (kind === 'van') body.push([W - 0.05, 1.3, L * 0.62, 0, 1.55, -L * 0.15, P], [W - 0.02, 0.5, 0.05, 0, 1.6, L * 0.16 + 0.02, G]);
  else body.push([W - 0.2, 0.55, L * 0.5, 0, 1.2, -0.15, G], [W - 0.24, 0.08, L * 0.46, 0, 1.5, -0.15, P]);
  const lights = [[0.4, 0.15, 0.05, -0.6, 0.7, L / 2, 0xfff2c0], [0.4, 0.15, 0.05, 0.6, 0.7, L / 2, 0xfff2c0],
    [0.4, 0.15, 0.05, -0.6, 0.75, -L / 2, 0xff2a2a], [0.4, 0.15, 0.05, 0.6, 0.75, -L / 2, 0xff2a2a]];
  return { body: coloredBoxes(body), lights: coloredBoxes(lights), L, W };
}
export class CarFleet {
  constructor(parent, max = 64) {
    this.cars = []; this.max = max;
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.35 });
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.kinds = {};
    for (const k of KINDS) {
      const g = kindGeometry(k);
      const body = new THREE.InstancedMesh(g.body, paint, max), lights = new THREE.InstancedMesh(g.lights, glow, max);
      body.castShadow = true; body.receiveShadow = true;
      for (const m of [body, lights]) { m.count = 0; m.frustumCulled = false; parent.add(m); }
      this.kinds[k] = { ...g, body, lights, n: 0 };
    }
    this.wheels = new THREE.InstancedMesh(wheelGeo, wheelMat, max * 4); this.wheels.count = 0; this.wheels.frustumCulled = false; parent.add(this.wheels);
  }
  /** Same shape as makeCar's result; group is a transform proxy (not drawn). */
  add(color, kind = 'sedan') {
    const K = this.kinds[kind], group = new THREE.Group(), wheels = [];
    for (const [x, z] of [[-K.W / 2, K.L * 0.32], [K.W / 2, K.L * 0.32], [-K.W / 2, -K.L * 0.32], [K.W / 2, -K.L * 0.32]]) {
      const w = new THREE.Object3D(); w.position.set(x, 0.38, z); group.add(w); wheels.push(w);
    }
    const car = { group, wheels, length: K.L, kind, slot: K.n++, wslot: this.wheels.count };
    this.wheels.count += 4; K.body.count = K.lights.count = K.n;
    K.body.setColorAt(car.slot, new THREE.Color(color));
    this.cars.push(car); this.update(); return car;
  }
  /** Copy every proxy transform into the instance buffers (call once per frame for moving traffic). */
  update() {
    for (const c of this.cars) {
      const K = this.kinds[c.kind]; c.group.updateMatrixWorld(true);
      K.body.setMatrixAt(c.slot, c.group.matrixWorld); K.lights.setMatrixAt(c.slot, c.group.matrixWorld);
      c.wheels.forEach((w, i) => this.wheels.setMatrixAt(c.wslot + i, w.matrixWorld));
    }
    for (const K of Object.values(this.kinds)) { K.body.instanceMatrix.needsUpdate = K.lights.instanceMatrix.needsUpdate = true; if (K.body.instanceColor) K.body.instanceColor.needsUpdate = true; }
    this.wheels.instanceMatrix.needsUpdate = true;
  }
}
