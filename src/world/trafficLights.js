// Traffic lights at every intersection. Phases alternate between the x-avenues and the
// z-avenues, with an offset per intersection so the city doesn't switch in lockstep.
import * as THREE from 'three';
import { N, ROAD, roadC } from './cityGen.js';

export const CYCLE = 22, GREEN = 9, AMBER = 2;
/** Which axis has green ('x' | 'z'), and whether it's amber, at node (i,j) at time t. */
export function lightState(i, j, t) {
  const p = ((t + (i * 7 + j * 5) % CYCLE) % CYCLE + CYCLE) % CYCLE;
  if (p < GREEN) return { axis: 'x', amber: false };
  if (p < GREEN + AMBER) return { axis: 'x', amber: true };
  if (p < GREEN * 2 + AMBER) return { axis: 'z', amber: false };
  return { axis: 'z', amber: true };
}
/** May a vehicle moving along `axis` enter the intersection now? */
export const canGo = (i, j, axis, t) => { const s = lightState(i, j, t); return s.axis === axis && !s.amber; };
/** May a pedestrian cross the road that runs along `roadAxis`? (Its cars must be stopped.) */
export const canWalk = (i, j, roadAxis, t) => { const s = lightState(i, j, t); return s.axis !== roadAxis && !s.amber; };

export class TrafficLights {
  constructor(scene) {
    const n = (N + 1) * (N + 1);
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 4.6, 6), new THREE.MeshStandardMaterial({ color: 0x2b2f33, metalness: 0.5 }), n * 2);
    const head = new THREE.BoxGeometry(0.42, 1.1, 0.35);
    this.lamps = new THREE.InstancedMesh(head, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.6, toneMapped: false }), n * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    this.slots = [];
    let k = 0;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      // one head facing x-traffic, one facing z-traffic, on opposite corners
      for (const ax of ['x', 'z']) {
        const x = roadC(i) + (ax === 'x' ? -1 : 1) * (ROAD / 2 + 0.6), z = roadC(j) + (ax === 'x' ? 1 : -1) * (ROAD / 2 + 0.6);
        m.makeTranslation(x, 2.3, z); pole.setMatrixAt(k, m);
        e.set(0, ax === 'x' ? Math.PI / 2 : 0, 0); q.setFromEuler(e); m.compose(new THREE.Vector3(x, 4.7, z), q, new THREE.Vector3(1, 1, 1)); this.lamps.setMatrixAt(k, m);
        this.slots.push({ i, j, ax }); k++;
      }
    }
    pole.castShadow = true; scene.add(pole, this.lamps);
    this.c = new THREE.Color(); this.t = 0;
  }
  update(t) {
    this.slots.forEach((s, k) => {
      const st = lightState(s.i, s.j, t);
      this.c.setHex(st.axis === s.ax ? (st.amber ? 0xffb020 : 0x20ff60) : 0xff2a2a);
      this.lamps.setColorAt(k, this.c);
    });
    this.lamps.instanceColor.needsUpdate = true;
  }
}
