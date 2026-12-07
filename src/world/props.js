// Doors that move: lift doors, hinged doors, the garage roller shutter.
import * as THREE from 'three';
import { canvasTex } from './env.js';

import { art } from '../core/art.js';
// photo textures for the lift (AI-generated); plain materials when they're missing
export function artTex(name, repeat = [1, 1]) {
  const u = art(name); if (!u) return null;
  const t = new THREE.TextureLoader().load(u); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8; return t;
}
const steelMap = artTex('lift-steel', [1, 2]);
const steel = new THREE.MeshStandardMaterial({ color: steelMap ? 0xffffff : 0xb9c0c6, map: steelMap, metalness: 0.85, roughness: 0.28 });
const frameMat = new THREE.MeshStandardMaterial({ color: 0x3a3f44, metalness: 0.6, roughness: 0.4 });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);

/** Two sliding steel panels in a frame, with a floor display and call button. Faces +z. */
export function makeLiftDoors({ label = 'B1', hole: withHole = true } = {}) {
  const g = new THREE.Group(), W = 1.8, H = 2.3;
  const fr = box(W + 0.4, H + 0.3, 0.12, frameMat); fr.position.set(0, (H + 0.3) / 2, -0.06); g.add(fr);
  const hole = box(W, H, 0.14, new THREE.MeshBasicMaterial({ color: 0x111316 })); hole.position.set(0, H / 2, -0.05); if (withHole) g.add(hole);
  const L = box(W / 2, H, 0.05, steel), R = box(W / 2, H, 0.05, steel);
  L.position.set(-W / 4, H / 2, 0.04); R.position.set(W / 4, H / 2, 0.04); g.add(L, R);
  let shown = '';
  const disp = canvasTex(256, 96, () => { });
  const dm = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.22), new THREE.MeshBasicMaterial({ map: disp, toneMapped: false }));
  dm.position.set(0, H + 0.2, 0.01); g.add(dm);
  const setDisplay = t => {
    if (t === shown) return; shown = t;
    const c = disp.image.getContext('2d'); c.fillStyle = '#060808'; c.fillRect(0, 0, 256, 96);
    c.fillStyle = '#ff9a3c'; c.font = '700 64px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 128, 50); disp.needsUpdate = true;
  };
  setDisplay(label);
  const btnMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x000000 });
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 16), btnMat); btn.rotation.x = Math.PI / 2;
  const plate = box(0.14, 0.24, 0.02, steel); plate.position.set(W / 2 + 0.45, 1.15, 0.01); btn.position.set(W / 2 + 0.45, 1.15, 0.03); g.add(plate, btn);
  let open = 0, target = 0;
  return {
    group: g, W, setDisplay,
    get open() { return open; },
    set(t) { target = t; },
    light(on) { btnMat.emissive.setHex(on ? 0xff9a3c : 0); },
    update(dt) {
      open += Math.sign(target - open) * Math.min(Math.abs(target - open), dt / 1.3);
      const e = open * open * (3 - 2 * open);
      L.position.x = -W / 4 - e * W * 0.48; R.position.x = W / 4 + e * W * 0.48;
    }
  };
}

/** Hinged door (opens away from the viewer when `side` = 1). Pivot at the hinge. */
export function makeHingedDoor({ w = 0.95, h = 2.1, color = 0x8a5a3a, sign = null } = {}) {
  const g = new THREE.Group(), pivot = new THREE.Group(); g.add(pivot);
  const wood = new THREE.MeshStandardMaterial({ color, roughness: 0.55, map: canvasTex(128, 256, (c, W, H) => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 3; c.strokeRect(14, 14, W - 28, H / 2 - 22); c.strokeRect(14, H / 2 + 8, W - 28, H / 2 - 22); }) });
  const leaf = box(w, h, 0.05, wood); leaf.position.set(w / 2, h / 2, 0); pivot.add(leaf);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), steel); knob.position.set(w - 0.09, 1.0, 0.05); pivot.add(knob);
  const k2 = knob.clone(); k2.position.z = -0.05; pivot.add(k2);
  const fr = new THREE.MeshStandardMaterial({ color: 0xf1ece4, roughness: 0.6 });
  for (const [x, y, ww, hh] of [[-0.04, h / 2, 0.08, h + 0.08], [w + 0.04, h / 2, 0.08, h + 0.08], [w / 2, h + 0.04, w + 0.16, 0.08]]) { const f = box(ww, hh, 0.14, fr); f.position.set(x, y, 0); g.add(f); }
  if (sign) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.2), new THREE.MeshBasicMaterial({ map: canvasTex(256, 72, (c, W, H) => { c.fillStyle = '#1b7f3a'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.font = '700 34px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(sign, W / 2, H / 2); }) })); s.position.set(w / 2, h + 0.3, 0.08); g.add(s); }
  let open = 0, target = 0;
  return {
    group: g, w,
    get open() { return open; },
    set(t) { target = t; },
    update(dt, dir = 1) { open += Math.sign(target - open) * Math.min(Math.abs(target - open), dt * 1.6); pivot.rotation.y = -dir * open * Math.PI * 0.55; }
  };
}

/** Garage roller shutter: slats that roll up into a drum. Faces +z; daylight behind it. */
export function makeRollerDoor({ w = 7, h = 3.6 } = {}) {
  const g = new THREE.Group();
  const slatTex = canvasTex(64, 256, (c, W, H) => { c.fillStyle = '#c9ced2'; c.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 16) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, y, W, 2); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(0, y + 3, W, 1); } }, [1, h / 1.2]);
  const shutter = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: slatTex, metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide }));
  shutter.position.y = h / 2; g.add(shutter);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, w + 0.3, 20), frameMat); drum.rotation.z = Math.PI / 2; drum.position.set(0, h + 0.3, -0.25); g.add(drum);
  for (const s of [-1, 1]) { const rail = box(0.14, h + 0.5, 0.2, frameMat); rail.position.set(s * (w / 2 + 0.07), (h + 0.5) / 2, 0); g.add(rail); }
  // daylight beyond: a bright ramp going up
  const day = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xfff1d6, toneMapped: false }));
  day.position.set(0, h / 2, -6); g.add(day);
  const ramp = new THREE.Mesh(new THREE.PlaneGeometry(w, 6.5), new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.9 })); ramp.rotation.x = -Math.PI / 2 + 0.12; ramp.position.set(0, 0.35, -3); g.add(ramp);
  for (const s of [-1, 1]) { const wall = box(0.2, h, 6.5, new THREE.MeshStandardMaterial({ color: 0x77797c })); wall.position.set(s * (w / 2 + 0.1), h / 2, -3); g.add(wall); }
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.15, 0.1), new THREE.MeshStandardMaterial({ color: 0xff8c1a, emissive: 0xff8c1a, emissiveIntensity: 0 }));
  lamp.position.set(w / 2 + 0.4, h + 0.2, 0.1); g.add(lamp);
  let open = 0, target = 0, t = 0;
  return {
    group: g,
    get open() { return open; },
    set(v) { target = v; },
    update(dt) {
      t += dt;
      open += Math.sign(target - open) * Math.min(Math.abs(target - open), dt / 2.4);
      shutter.scale.y = Math.max(0.02, 1 - open); shutter.position.y = h - (h * shutter.scale.y) / 2;
      drum.rotation.x += (target !== open ? 1 : 0) * dt * 3 * Math.sign(target - open);
      lamp.material.emissiveIntensity = target !== open ? (Math.floor(t * 3) % 2 ? 3 : 0.2) : 0;
      return target !== open;
    }
  };
}
