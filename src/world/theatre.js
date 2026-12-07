// Theatre 1 in 3D: tiled room, two LED surgical lights, the draped patient on the table, anesthesia
// machine with a live vitals monitor, instrument trolley, staff. The operating field is a canvas
// texture on the patient, drawn every frame by SurgeryRenderer.renderField.
import * as THREE from 'three';
import { canvasTex, signMesh, addReflections } from './env.js';
import { makePerson } from './character.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Artlist text-to-3D patient (slimmed into src/theatre/patient.glb): a real body on the table instead of a
// draped box. The operating field canvas stays on top of it. PATIENT_FIT: turn so the head points to -x.
const PGLB = Object.values(import.meta.glob('../theatre/patient.glb', { eager: true, query: '?url', import: 'default' }))[0];
export const PATIENT_FIT = { rotY: 0, rotX: 0, rotZ: 0 };

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
function bx(p, w, h, d, m, x, y, z, cast = true) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y + h / 2, z); b.castShadow = cast; b.receiveShadow = true; p.add(b); return b; }
function cyl(p, rt, rb, h, m, x, y, z, seg = 20) { const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); c.position.set(x, y + h / 2, z); c.castShadow = true; p.add(c); return c; }

export const FIELD = { w: 0.9, h: 0.818, y: 1.07 }; // field plane on the patient (aspect 1.1, like the canvas)

export function buildTheatre(renderer, fieldCanvas) {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x0d1517);
  addReflections(s, renderer, 0.45);
  s.add(new THREE.HemisphereLight(0xdff4f2, 0x26302f, 0.55));
  const steel = mat(0xc9ced2, { metalness: 0.85, roughness: 0.25 }), teal = mat(0x1e8c86, { roughness: 0.9 }), dark = mat(0x22282b, { roughness: 0.6 });
  // ---- room
  const tiles = canvasTex(256, 256, (c, W, H) => { c.fillStyle = '#9fb3b0'; c.fillRect(0, 0, W, H); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const l = 196 + Math.random() * 14; c.fillStyle = `rgb(${l - 18},${l},${l - 6})`; c.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); } }, [12, 4]);
  const floorT = canvasTex(256, 256, (c, W, H) => { c.fillStyle = '#7d8a88'; c.fillRect(0, 0, W, H); for (let i = 0; i < 3000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.08})`; c.fillRect(Math.random() * W, Math.random() * H, 2, 2); } }, [6, 6]);
  const R = 4.5, Hh = 3.2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), mat(0xffffff, { map: floorT, roughness: 0.35, metalness: 0.05 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
  const wallM = mat(0xffffff, { map: tiles, roughness: 0.4 });
  for (const [x, z, ry] of [[0, -R, 0], [0, R, Math.PI], [-R, 0, Math.PI / 2], [R, 0, -Math.PI / 2]]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, Hh), wallM); w.position.set(x, Hh / 2, z); w.rotation.y = ry; w.receiveShadow = true; s.add(w); }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), mat(0xe9eeee)); ceil.rotation.x = Math.PI / 2; ceil.position.y = Hh; s.add(ceil);
  const panelM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe8fbff, emissiveIntensity: 1.2 });
  for (const [x, z] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), panelM); p.rotation.x = Math.PI / 2; p.position.set(x, Hh - 0.01, z); s.add(p); const l = new THREE.PointLight(0xe8fbff, 3, 7, 1.8); l.position.set(x, Hh - 0.3, z); s.add(l); }
  // door with a round window, sign, clock, X-ray viewer
  bx(s, 1.4, 2.2, 0.06, mat(0x6f8f8c, { roughness: 0.5 }), 2.6, 0, -R + 0.03, false);
  const porthole = new THREE.Mesh(new THREE.CircleGeometry(0.18, 24), new THREE.MeshStandardMaterial({ color: 0xbfe0e6, emissive: 0x9fc6cc, emissiveIntensity: 0.6 })); porthole.position.set(2.6, 1.55, -R + 0.07); s.add(porthole);
  const sign = signMesh('THEATRE 1', { w: 1.4, h: 0.34, bg: '#0e2a28', fg: '#5dffa8', sub: 'بلوك العمليات' }); sign.position.set(2.6, 2.5, -R + 0.05); s.add(sign);
  const xray = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9, map: canvasTex(256, 160, (c, W, H) => { c.fillStyle = '#0c0f12'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(220,235,240,.85)'; c.lineWidth = 6; for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(W / 2, H * 0.2 + i * 18, 70 - i * 3, 12, 0, Math.PI, 0); c.stroke(); } c.lineWidth = 10; c.beginPath(); c.moveTo(W / 2, 10); c.lineTo(W / 2, H - 10); c.stroke(); }) }));
  xray.position.set(-1.2, 1.7, -R + 0.02); s.add(xray);
  const clockT = canvasTex(256, 96, () => { }); const clockM = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.22), new THREE.MeshBasicMaterial({ map: clockT })); clockM.position.set(0.6, 2.55, -R + 0.03); s.add(clockM);
  // ---- operating table + draped patient (head toward -x)
  cyl(s, 0.16, 0.24, 0.72, dark, 0, 0, 0); bx(s, 0.7, 0.06, 0.5, dark, 0, 0, 0);
  bx(s, 2.1, 0.09, 0.62, mat(0x1b1d20, { roughness: 0.5 }), 0, 0.72, 0);
  const proc = new THREE.Group(); s.add(proc); // the stand-in body; hidden once the 3D patient loads
  bx(proc, 1.95, 0.2, 0.72, teal, 0.08, 0.81, 0);
  if (PGLB) new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(PGLB, g => {
    const o = g.scene; o.rotation.set(PATIENT_FIT.rotX, PATIENT_FIT.rotY, PATIENT_FIT.rotZ); o.updateMatrixWorld(true);
    let b = new THREE.Box3().setFromObject(o); const d = b.getSize(new THREE.Vector3()); o.scale.setScalar(1.78 / Math.max(d.x, d.z)); o.updateMatrixWorld(true);
    b = new THREE.Box3().setFromObject(o); const c = b.getCenter(new THREE.Vector3());
    o.position.set(0.02 - c.x, 0.765 - b.min.y, -c.z);
    o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
    s.add(o); proc.visible = false;
  });
  for (const sx of [-1, 1]) bx(s, 1.95, 0.32, 0.03, teal, 0.08, 0.5, sx * 0.375); // drapes hanging over the sides
  // the field window: the canvas texture, on a slightly raised plane in the middle of the drapes
  const fieldTex = new THREE.CanvasTexture(fieldCanvas); fieldTex.colorSpace = THREE.SRGBColorSpace; fieldTex.anisotropy = 8;
  const field = new THREE.Mesh(new THREE.PlaneGeometry(FIELD.w, FIELD.h), new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.7, metalness: 0, envMapIntensity: 0.2 }));
  field.rotation.x = -Math.PI / 2; field.position.set(0.1, FIELD.y, 0); field.receiveShadow = true; s.add(field);
  // head: anesthesia screen, cap, mask, breathing tube
  const screen = bx(s, 0.05, 0.4, 0.9, teal, -0.62, 1.01, 0, false); void screen;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), mat(0xc99779, { roughness: 0.6 })); head.scale.set(1, 0.85, 0.9); head.position.set(-0.86, 0.98, 0); proc.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x4f8fb0)); cap.rotation.z = Math.PI / 2; cap.position.set(-0.9, 0.98, 0); proc.add(cap);
  const mask = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xdff2f2, transparent: true, opacity: 0.7 })); mask.position.set(-0.84, 1.07, 0); proc.add(mask);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.84, 1.1, 0), new THREE.Vector3(-1.0, 1.2, 0.1), new THREE.Vector3(-1.35, 1.05, 0.3), new THREE.Vector3(-1.55, 1.0, 0.45)]), 24, 0.018, 8), mat(0xcfe3ea, { transparent: true, opacity: 0.85 })); s.add(tube);
  const pillow = bx(proc, 0.35, 0.08, 0.5, mat(0xeaf2f2), -0.88, 0.81, 0, false); void pillow;
  // ---- surgical lights (LED discs) with spotlights on the field
  const ledTex = canvasTex(256, 256, (c, W) => { c.fillStyle = '#d8dde0'; c.beginPath(); c.arc(W / 2, W / 2, W / 2, 0, 7); c.fill(); c.fillStyle = '#ffffff'; for (let r = 18; r < W / 2 - 6; r += 14) for (let a = 0; a < Math.PI * 2; a += 14 / r) { c.beginPath(); c.arc(W / 2 + Math.cos(a) * r, W / 2 + Math.sin(a) * r, 4, 0, 7); c.fill(); } });
  const lamps = [];
  for (const [x, z] of [[-0.35, -0.55], [0.55, -0.45]]) {
    const g = new THREE.Group(); g.position.set(x, 2.25, z); s.add(g);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.1, 40), mat(0xe9ecee, { metalness: 0.4, roughness: 0.35 })); g.add(disc);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.29, 40), new THREE.MeshStandardMaterial({ map: ledTex, emissive: 0xffffff, emissiveMap: ledTex, emissiveIntensity: 2.2 })); face.rotation.x = Math.PI / 2; face.position.y = -0.051; g.add(face);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 10), mat(0xf0f0f0)); handle.position.y = -0.12; g.add(handle);
    g.lookAt(0.1, FIELD.y, 0); g.rotateX(-Math.PI / 2);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, Hh - 2.3, 10), steel); arm.position.set(x, 2.3 + (Hh - 2.3) / 2, z); s.add(arm);
    const sp = new THREE.SpotLight(0xfffaf0, 6, 4, 0.42, 0.6, 1.4); sp.position.set(x, 2.2, z); sp.target.position.set(0.1, FIELD.y, 0); sp.castShadow = lamps.length === 0; sp.shadow.mapSize.set(1024, 1024); sp.shadow.bias = -0.0005; s.add(sp, sp.target);
    lamps.push(g);
  }
  // ---- anesthesia machine with the vitals monitor
  bx(s, 0.7, 1.1, 0.55, mat(0xe7ecee, { roughness: 0.4 }), -1.6, 0, 0.55); bx(s, 0.72, 0.08, 0.57, mat(0xcfd6d9), -1.6, 1.1, 0.55);
  for (let k = 0; k < 3; k++) bx(s, 0.62, 0.02, 0.02, dark, -1.6, 0.3 + k * 0.28, 0.83, false);
  cyl(s, 0.05, 0.05, 0.35, mat(0x3a9a4a), -1.75, 1.18, 0.4); cyl(s, 0.05, 0.05, 0.35, mat(0xe8e8e8), -1.62, 1.18, 0.4);
  const monT = canvasTex(512, 320, () => { });
  const monitor = new THREE.Group(); monitor.position.set(-1.45, 1.75, 0.55); s.add(monitor);
  bx(monitor, 0.62, 0.42, 0.06, dark, 0, -0.21, 0, false);
  const mon = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.35), new THREE.MeshBasicMaterial({ map: monT, toneMapped: false })); mon.position.set(0, 0, 0.032); monitor.add(mon);
  monitor.lookAt(0.6, 1.8, 0.9);
  const pole = cyl(s, 0.015, 0.015, 0.7, steel, -1.45, 1.1, 0.55, 8); void pole;
  // IV pole + bag
  cyl(s, 0.012, 0.012, 2.0, steel, -0.9, 0, -0.55, 8); const bag = bx(s, 0.14, 0.22, 0.04, new THREE.MeshStandardMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.75, roughness: 0.2 }), -0.9, 1.72, -0.55, false); void bag;
  // ---- instrument trolley
  bx(s, 0.9, 0.04, 0.55, steel, 1.25, 0.9, -0.75); bx(s, 0.95, 0.03, 0.6, mat(0x2a9b93, { roughness: 0.9 }), 1.25, 0.94, -0.75, false);
  for (const [x, z] of [[0.85, -0.5], [1.65, -0.5], [0.85, -1.0], [1.65, -1.0]]) cyl(s, 0.015, 0.015, 0.9, steel, x, 0, z, 8);
  for (let k = 0; k < 9; k++) bx(s, 0.02, 0.008, 0.18, steel, 0.95 + k * 0.07, 0.97, -0.8, false);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), steel); dish.scale.set(1.4, 0.4, 1); dish.position.set(1.45, 1.0, -0.6); s.add(dish);
  // ---- staff
  const nurse = makePerson('khadija'); nurse.root.position.set(1.35, 0, -1.35); nurse.root.rotation.y = -0.6; s.add(nurse.root);
  const chief = makePerson('chief'); chief.root.position.set(-1.25, 0, 1.25); chief.root.rotation.y = Math.PI * 0.8; s.add(chief.root);
  const staff = [nurse, chief];

  // live monitor + wall clock
  let ecg = [], ph = 0;
  function drawMonitor(v, dt) {
    const c = monT.image.getContext('2d'), W = 512, H = 320;
    c.fillStyle = '#050a0c'; c.fillRect(0, 0, W, H);
    const gs = (p, cc, w, a) => a * Math.exp(-(((p - cc) / w) ** 2)), wave = p => gs(p, 0.18, 0.04, 0.12) + gs(p, 0.33, 0.014, 1) + gs(p, 0.36, 0.014, -0.28) + gs(p, 0.6, 0.06, 0.28);
    const n = Math.max(1, Math.round(dt * 120)); for (let i = 0; i < n; i++) { if (v.alive) { ph += v.hr / 60 / 120; if (ph >= 1) ph -= 1; } ecg.push(v.alive ? wave(ph) : 0); }
    if (ecg.length > 340) ecg = ecg.slice(-340);
    c.strokeStyle = v.alive ? '#3dff9a' : '#ff4757'; c.lineWidth = 3; c.beginPath(); ecg.forEach((y, i) => { const X = 10 + i, Y = 110 - y * 70; i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.stroke();
    c.strokeStyle = '#3fc1ff'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 340; i++) { const Y = 215 - Math.max(0, Math.sin((i / 340) * Math.PI * 6 + ph * 6)) * 30; i ? c.lineTo(10 + i, Y) : c.moveTo(10, Y); } c.stroke();
    c.textAlign = 'right'; c.font = '700 58px monospace'; c.fillStyle = v.alive ? '#3dff9a' : '#ff4757'; c.fillText(v.alive ? v.hr : '---', 500, 80);
    c.font = '700 40px monospace'; c.fillStyle = '#ffe066'; c.fillText(v.bp, 500, 160); c.fillStyle = '#3fc1ff'; c.fillText(v.alive ? v.sp + '%' : '--', 500, 230);
    c.font = '500 18px monospace'; c.fillStyle = '#8fa9a0'; c.textAlign = 'left'; c.fillText('HR', 360, 30); c.fillText('NIBP', 360, 118); c.fillText('SpO2', 360, 190);
    c.fillStyle = v.S > 60 ? '#3dff9a' : v.S > 35 ? '#ffc145' : '#ff4757'; c.fillRect(10, 290, Math.max(0, v.S) * 4.9, 14);
    monT.needsUpdate = true;
  }
  function drawClock(text) { const c = clockT.image.getContext('2d'); c.fillStyle = '#060808'; c.fillRect(0, 0, 256, 96); c.fillStyle = '#ff5a4a'; c.font = '700 64px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 128, 50); clockT.needsUpdate = true; }

  return { scene: s, field, fieldTex, lamps, staff, drawMonitor, drawClock };
}
