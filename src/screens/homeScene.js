// Home: every shift starts in your bedroom on the 4th floor. Walk out of the door, down the
// corridor, then take the lift (call it, ride it down) or the stairs to the underground garage.
import * as THREE from 'three';
import { makePerson } from '../world/character.js';
import { stepWalker } from '../world/physics.js';
import { canvasTex, addReflections } from '../world/env.js';
import { makeLiftDoors, makeHingedDoor, artTex } from '../world/props.js';
import { mergeByMaterial } from '../world/merge.js';
import { avatarById } from '../data/avatars.js';
import { clock } from '../core/career.js';
import { audio } from '../core/audio.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// luxury furniture (Artlist text-to-3D, slimmed by scripts/slim-furniture.mjs). Every model faces +x.
const FURN = import.meta.glob('../home/*.glb', { eager: true, query: '?url', import: 'default' });
const furnUrl = n => FURN[`../home/${n}.glb`];

// walkable floor (x0, x1, z0, z1) and furniture that blocks it
const ROOM = [-3.75, 3.75, -3.75, 3.75], HALL = [-3.75, 17.75, 4.25, 6.75], STAIRS = [18.25, 21.8, 4.25, 6.75];
const BED = [-4, -1.75, -2.75, -0.45], DESK = [0.6, 2.5, -4, -3.2], DRESSER = [3.2, 4, -1.15, 0.55], SOFA = [2.85, 4, 1.0, 3.4], PLANTS = [[-3.4, 3.3], [3.45, -3.45]];
const LIFT = { x: 11, z: 7 }, CALL = { x: 9.65, z: 6.6 }, DOOR = { x: 1.55, z: 4 }, SDOOR = { x: 18, z: 5.0 };
const inR = (x, z, [x0, x1, z0, z1], r = 0) => x > x0 + r && x < x1 - r && z > z0 + r && z < z1 - r;

function mat(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o }); }
function bx(parent, w, h, d, m, x, y, z, shadow = true) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y + h / 2, z); b.castShadow = shadow; b.receiveShadow = true; parent.add(b); return b; }
const plank = canvasTex(512, 512, (c, W, H) => {
  for (let i = 0; i < 8; i++) { const l = 150 + ((i * 37) % 40); c.fillStyle = `rgb(${l},${l * 0.68 | 0},${l * 0.44 | 0})`; c.fillRect(0, i * 64, W, 64); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, i * 64, W, 2); const off = (i * 173) % W; c.fillRect(off, i * 64, 2, 64);
    for (let k = 0; k < 40; k++) { c.fillStyle = `rgba(60,30,10,${0.05 + Math.random() * 0.06})`; c.fillRect(Math.random() * W, i * 64 + Math.random() * 64, 30 + Math.random() * 90, 1); } }
}, [3, 3]);
const marble = canvasTex(1024, 1024, (c, W, H) => {
  c.fillStyle = '#efeae2'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${150 + Math.random() * 60},${140 + Math.random() * 50},${120 + Math.random() * 50},${Math.random() * 0.05})`; c.fillRect(Math.random() * W, Math.random() * H, 3 + Math.random() * 10, 3 + Math.random() * 10); }
  for (let v = 0; v < 14; v++) { c.strokeStyle = `rgba(${90 + Math.random() * 40},${85 + Math.random() * 30},${80},${0.15 + Math.random() * 0.25})`; c.lineWidth = 0.6 + Math.random() * 2.2; c.beginPath(); let x = Math.random() * W, y = 0; c.moveTo(x, y); while (y < H) { x += (Math.random() - 0.5) * 60; y += 20 + Math.random() * 40; c.lineTo(x, y); } c.stroke(); }
  c.strokeStyle = 'rgba(120,110,95,.35)'; c.lineWidth = 2; for (let k = 0; k <= 2; k++) { c.beginPath(); c.moveTo(k * W / 2, 0); c.lineTo(k * W / 2, H); c.stroke(); c.beginPath(); c.moveTo(0, k * H / 2); c.lineTo(W, k * H / 2); c.stroke(); }
}, [4, 4]);
const panel = canvasTex(512, 512, (c, W, H) => {
  const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#3b2416'); g.addColorStop(0.5, '#4a2e1c'); g.addColorStop(1, '#3b2416'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(20,10,4,${Math.random() * 0.18})`; c.lineWidth = 1; c.beginPath(); const x = Math.random() * W; c.moveTo(x, 0); c.bezierCurveTo(x + 8, H * 0.3, x - 8, H * 0.6, x + 4, H); c.stroke(); }
  c.strokeStyle = '#b08a4a'; c.lineWidth = 4; c.strokeRect(40, 40, W - 80, H - 80); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 2; c.strokeRect(46, 46, W - 92, H - 92);
}, [8, 1]);
const silk = canvasTex(512, 512, (c, W, H) => {
  c.fillStyle = '#e8dcc6'; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(176,138,74,.22)'; c.lineWidth = 2;
  for (let y = 0; y < H + 64; y += 64) for (let x = 0; x < W + 64; x += 64) { const o = (y / 64) % 2 ? 32 : 0; c.beginPath(); c.moveTo(x + o, y - 24); c.lineTo(x + o + 18, y); c.lineTo(x + o, y + 24); c.lineTo(x + o - 18, y); c.closePath(); c.stroke(); }
}, [6, 2]);
const persian = canvasTex(512, 768, (c, W, H) => {
  c.fillStyle = '#5b1d24'; c.fillRect(0, 0, W, H); c.fillStyle = '#1f2f4a'; c.fillRect(30, 30, W - 60, H - 60); c.fillStyle = '#7a2530'; c.fillRect(60, 60, W - 120, H - 120);
  c.strokeStyle = '#c9a25a'; c.lineWidth = 5; c.strokeRect(45, 45, W - 90, H - 90); c.lineWidth = 3; c.strokeRect(70, 70, W - 140, H - 140);
  c.fillStyle = '#c9a25a'; c.beginPath(); c.ellipse(W / 2, H / 2, 110, 170, 0, 0, 7); c.fill(); c.fillStyle = '#1f2f4a'; c.beginPath(); c.ellipse(W / 2, H / 2, 80, 130, 0, 0, 7); c.fill();
  for (let i = 0; i < 6000; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; c.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
});
const carpet = canvasTex(256, 256, (c, W, H) => { c.fillStyle = '#5a2730'; c.fillRect(0, 0, W, H); c.strokeStyle = '#c9a25a'; c.lineWidth = 6; c.strokeRect(20, 20, W - 40, H - 40); for (let i = 0; i < 2000; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; c.fillRect(Math.random() * W, Math.random() * H, 2, 2); } }, [8, 1]);
const zellige = canvasTex(256, 256, (c, W, H) => { const cols = ['#1d6f73', '#f1e7d2', '#2b4f8a', '#f1e7d2']; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = cols[(x + y * 3) % 4]; c.fillRect(x * 32, y * 32, 31, 31); } }, [2, 1]);
const skyline = canvasTex(1024, 512, (c, W, H) => {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#7fb2e5'); g.addColorStop(0.55, '#f6c99a'); g.addColorStop(1, '#f3a679'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#fff4d6'; c.beginPath(); c.arc(W * 0.72, H * 0.62, 38, 0, 7); c.fill();
  for (let i = 0; i < 46; i++) { const w = 18 + Math.random() * 46, h = 60 + Math.random() * 230, x = Math.random() * W; c.fillStyle = `hsl(${25 + Math.random() * 15},${15 + Math.random() * 15}%,${62 + Math.random() * 18}%)`; c.fillRect(x, H - h, w, h); c.fillStyle = 'rgba(40,50,70,.35)'; for (let y = H - h + 8; y < H - 6; y += 14) for (let xx = x + 4; xx < x + w - 6; xx += 10) c.fillRect(xx, y, 5, 7); }
  c.fillStyle = '#e9e1d2'; c.fillRect(W * 0.28, H * 0.12, 26, H); c.fillRect(W * 0.28 - 6, H * 0.1, 38, 30); // Hassan II minaret
});

export class HomeScene {
  constructor(game) { this.game = game; }
  mount(root) {
    const g = this.game, sh = g.shift, s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(0x14171a);
    addReflections(s, g.renderer, 0.35);
    s.add(new THREE.HemisphereLight(0xfff4e6, 0x3a3026, 0.9));
    const sun = new THREE.DirectionalLight(0xffd9b0, 2.4); sun.position.set(2, 6, -9); sun.target.position.set(0, 0, 0); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); s.add(sun, sun.target);
    for (const [x, z, c, i] of [[0, 1.5, 0xffe2b8, 5], [-1, 5.5, 0xfff0d8, 7], [6, 5.5, 0xfff0d8, 7], [13, 5.5, 0xfff0d8, 7], [20, 5.5, 0xd8ecff, 6], [11, 8, 0xffffff, 4]]) { const p = new THREE.PointLight(c, i, 9, 1.6); p.position.set(x, 2.55, z); s.add(p); }
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.05, 80);
    this.build(s);
    root.append(g.renderer.domElement);
    root.insertAdjacentHTML('beforeend', `<div class="hud"><div class="hud-tl"><b>${sh.title}</b><span class="hclock">${clock(sh.clock - 6)} · shift at 08:00</span><p class="hobj">Leave your bedroom</p></div>
      <div class="prompt"></div><div class="keys">WASD move · Shift run · drag to look · <kbd>E</kbd> interact</div>
      <div class="fade" style="position:fixed;inset:0;background:#000;opacity:0;transition:opacity .8s;pointer-events:none"></div></div>`);
    this.hud = root.querySelector('.hud');
    this.mode = 'intro';
    // mission briefing first (once per day), then you're free to move
    const startPlay = () => { audio.unlock(); this.mode = 'foot'; };
    if (sh.mission && !sh.briefed) { sh.briefed = true; g.hud.briefing(sh.mission).then(startPlay); } else startPlay();
    const av = avatarById(g.career.avatar);
    this.me = makePerson(av.id); s.add(this.me.root);
    this.p = { x: -0.6, z: 0.4, heading: Math.PI * 0.15, speed: 0 }; this.yaw = Math.PI * 0.15 + Math.PI; this.camPos = new THREE.Vector3(-1.5, 1.8, -1.6);
    this.drag = null;
    this.onDown = e => { this.drag = e.clientX; }; this.onUp = () => { this.drag = null; };
    this.onMove = e => { if (this.drag !== null) { this.yaw -= (e.clientX - this.drag) * 0.006; this.drag = e.clientX; } };
    addEventListener('pointerdown', this.onDown); addEventListener('pointerup', this.onUp); addEventListener('pointermove', this.onMove);
    this.lift = { state: 'idle', t: 0, floor: 'B1' };
    this.resize();
  }
  build(s) {
    const st = new THREE.Group(); s.add(st);
    const wallM = mat(0xece3d4, { roughness: 0.95 }), hallM = mat(0xd9cdb8, { roughness: 0.95 }), ceilM = mat(0xf6f3ee), woodM = mat(0xffffff, { map: plank, roughness: 0.55 });
    // bedroom: marble floor, walnut wainscot with gold trim, silk walls, floor-to-ceiling window, cove light
    const marbleM = mat(0xffffff, { map: marble, roughness: 0.18, metalness: 0.05 }), panelM = mat(0xffffff, { map: panel, roughness: 0.45 }), silkM = mat(0xffffff, { map: silk, roughness: 0.85 });
    const gold = mat(0xc9a25a, { metalness: 1, roughness: 0.28 }), cove = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffd9a0, emissiveIntensity: 1.6 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), marbleM); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; st.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), ceilM); ceil.rotation.x = Math.PI / 2; ceil.position.set(8, 2.8, 2); st.add(ceil);
    // coffered ceiling: recessed panel with a glowing cove all round
    bx(st, 5.6, 0.04, 0.3, cove, 0, 2.74, -2.6, false); bx(st, 5.6, 0.04, 0.3, cove, 0, 2.74, 2.6, false); bx(st, 0.3, 0.04, 5.0, cove, -2.65, 2.74, 0, false); bx(st, 0.3, 0.04, 5.0, cove, 2.65, 2.74, 0, false);
    bx(st, 6.4, 0.12, 0.35, ceilM, 0, 2.62, -2.95, false); bx(st, 6.4, 0.12, 0.35, ceilM, 0, 2.62, 2.95, false); bx(st, 0.35, 0.12, 6.2, ceilM, -3.05, 2.62, 0, false); bx(st, 0.35, 0.12, 6.2, ceilM, 3.05, 2.62, 0, false);
    // walls: wainscot to 1.1 m, gold rail, silk above, gold crown
    const wall = (w, x, z, rotY) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; st.add(g);
      bx(g, w, 1.1, 0.2, panelM, 0, 0, 0, false); bx(g, w, 1.7, 0.2, silkM, 0, 1.1, 0, false); bx(g, w, 0.05, 0.24, gold, 0, 1.1, 0, false); bx(g, w, 0.1, 0.26, gold, 0, 2.7, 0, false); bx(g, w, 0.12, 0.22, mat(0x2a180e), 0, 0, 0, false); };
    wall(5.75, -1.325, 4.1, 0); wall(1.7, 3.35, 4.1, 0); bx(st, 1.05, 0.65, 0.2, silkM, 2.025, 2.15, 4.1, false); // wall with the door gap
    wall(8, -4.1, 0, Math.PI / 2); wall(8, 4.1, 0, Math.PI / 2);
    // window wall (-z): floor-to-ceiling glass over Casablanca
    wall(1.3, -3.45, -4.1, 0); wall(1.3, 3.45, -4.1, 0);
    bx(st, 5.6, 0.12, 0.22, gold, 0, 0, -4.1, false); bx(st, 5.6, 0.2, 0.22, silkM, 0, 2.6, -4.1, false);
    const view = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 9, 40, 1, true, Math.PI / 2, Math.PI), new THREE.MeshBasicMaterial({ map: skyline, toneMapped: false, side: THREE.BackSide })); view.position.set(0, 2.4, -3); st.add(view); // wraps the window so no angle shows a gap
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.5), new THREE.MeshStandardMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.08, metalness: 1, roughness: 0.02, depthWrite: false })); glass.position.set(0, 1.36, -4.06); st.add(glass);
    for (const x of [-2.8, -1.4, 0, 1.4, 2.8]) bx(st, 0.05, 2.5, 0.08, gold, x, 0.1, -4.04, false); bx(st, 5.6, 0.04, 0.08, gold, 0, 1.9, -4.04, false);
    const velvet = mat(0x1f4d43, { roughness: 0.95, side: THREE.DoubleSide });
    for (const x of [-2.75, 2.75]) { const cu = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 2.55, 14, 1, true), velvet); cu.position.set(x, 1.3, -3.82); cu.scale.z = 0.5; cu.castShadow = true; st.add(cu); }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 6.6, 8), gold); rod.rotation.z = Math.PI / 2; rod.position.set(0, 2.62, -3.85); st.add(rod);
    // rug, desk (walnut + gold), chair
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), mat(0xffffff, { map: persian, roughness: 0.95 })); rug.rotation.x = -Math.PI / 2; rug.rotation.z = Math.PI / 2; rug.position.set(-0.6, 0.004, -1.6); rug.receiveShadow = true; st.add(rug);
    const walnut = mat(0x4a2b1a, { roughness: 0.35 });
    bx(st, 1.8, 0.05, 0.75, walnut, 1.55, 0.72, -3.6); for (const [x, z] of [[0.72, -3.28], [2.38, -3.28], [0.72, -3.92], [2.38, -3.92]]) bx(st, 0.04, 0.72, 0.04, gold, x, 0, z);
    bx(st, 0.42, 0.02, 0.3, mat(0x9aa1a8, { metalness: 0.7, roughness: 0.3 }), 1.4, 0.77, -3.55);
    const screen = bx(st, 0.42, 0.28, 0.02, new THREE.MeshStandardMaterial({ color: 0x0f2a33, emissive: 0x1d6f73, emissiveIntensity: 0.8 }), 1.4, 0.78, -3.72, false); screen.rotation.x = -0.25;
    const leather = mat(0x1f4d43, { roughness: 0.5 });
    bx(st, 0.52, 0.1, 0.5, leather, 1.5, 0.42, -2.85); bx(st, 0.52, 0.55, 0.08, leather, 1.5, 0.5, -2.62); for (const [x, z] of [[1.28, -3.06], [1.72, -3.06], [1.28, -2.64], [1.72, -2.64]]) bx(st, 0.03, 0.42, 0.03, gold, x, 0, z);
    // diploma above the sofa, in a gold frame
    const dip = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.5), new THREE.MeshStandardMaterial({ map: canvasTex(256, 180, (c, W, H) => { c.fillStyle = '#b08a4a'; c.fillRect(0, 0, W, H); c.fillStyle = '#f7f1e3'; c.fillRect(12, 12, W - 24, H - 24); c.fillStyle = '#1d6f73'; c.font = '700 22px serif'; c.textAlign = 'center'; c.fillText('Faculté de Médecine', W / 2, 60); c.font = '16px serif'; c.fillStyle = '#333'; c.fillText('Doctorat en Médecine', W / 2, 95); c.fillText('Casablanca', W / 2, 125); }) }));
    dip.position.set(3.98, 1.75, 2.2); dip.rotation.y = -Math.PI / 2; st.add(dip);
    // Artlist furniture: bed, dresser, sofa, chandelier, two olive trees
    this.furn = new THREE.Group(); s.add(this.furn);
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const place = (name, size, axis, x, z, rotY, y = 0, hang = false) => { const url = furnUrl(name); if (!url) return;
      loader.load(url, gltf => { if (!this.furn) return; const o = gltf.scene, box = new THREE.Box3().setFromObject(o), dim = box.getSize(new THREE.Vector3()), k = size / dim[axis];
        o.scale.setScalar(k); const b2 = new THREE.Box3().setFromObject(o), c = b2.getCenter(new THREE.Vector3());
        const w = new THREE.Group(); o.position.set(-c.x, hang ? -b2.max.y : -b2.min.y, -c.z); w.add(o); w.position.set(x, y, z); w.rotation.y = rotY;
        o.traverse(m => { if (m.isMesh) { m.castShadow = !hang; m.receiveShadow = true; if (m.material) m.material.envMapIntensity = 0.8; } });
        this.furn.add(w); }, undefined, () => {}); };
    place('bed', 2.15, 'x', -2.88, -1.6, 0);
    place('dresser', 1.55, 'z', 3.62, -0.3, Math.PI);
    place('sofa', 2.3, 'z', 3.48, 2.2, Math.PI);
    place('chandelier', 0.85, 'y', -0.4, -0.6, 0, 2.8, true);
    place('olive', 1.7, 'y', PLANTS[0][0], PLANTS[0][1], 0.6); place('olive', 1.5, 'y', PLANTS[1][0], PLANTS[1][1], 2.2);
    // the chandelier's light, plus a warm bedside glow
    const ch = new THREE.PointLight(0xffd7a0, 7, 8, 1.6); ch.position.set(-0.4, 2.15, -0.6); s.add(ch);
    // corridor: carpet runner, neighbours' doors, lift, stair door
    const hf = new THREE.Mesh(new THREE.PlaneGeometry(22, 3), mat(0xc9bba3, { roughness: 0.4 })); hf.rotation.x = -Math.PI / 2; hf.position.set(7, 0, 5.5); hf.receiveShadow = true; st.add(hf);
    const run = new THREE.Mesh(new THREE.PlaneGeometry(20, 1.3), mat(0xffffff, { map: carpet })); run.rotation.x = -Math.PI / 2; run.position.set(7, 0.006, 5.5); st.add(run);
    bx(st, 14.1, 2.8, 0.2, hallM, 2.85, 0, 7.1, false); bx(st, 6.1, 2.8, 0.2, hallM, 15.15, 0, 7.1, false); bx(st, 2.2, 0.2, 0.2, hallM, 11, 2.6, 7.1, false); bx(st, 14, 2.8, 0.2, hallM, 11, 0, 3.9, false); bx(st, 0.2, 2.8, 3, hallM, -4.1, 0, 5.5, false);
    bx(st, 22.4, 0.12, 0.04, mat(0x8b6748), 7, 0.9, 6.98, false); bx(st, 14, 0.12, 0.04, mat(0x8b6748), 11, 0.9, 4.02, false);
    for (const [x, z, r, n] of [[5.5, 6.98, Math.PI, '42'], [14.5, 6.98, Math.PI, '43'], [7.5, 4.02, 0, '41']]) {
      const d = makeHingedDoor({ color: 0x6b4630 }); d.group.position.set(x, 0, z); d.group.rotation.y = r; st.add(d.group);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.12), new THREE.MeshBasicMaterial({ map: canvasTex(128, 64, (c, W, H) => { c.fillStyle = '#c9a25a'; c.fillRect(0, 0, W, H); c.fillStyle = '#2a1d10'; c.font = '700 40px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, W / 2, H / 2); }) }));
      plate.position.set(0.47, 1.6, 0.04); d.group.add(plate);
    }
    const ext = bx(st, 0.18, 0.5, 0.18, mat(0xc8211f, { roughness: 0.4 }), 16.6, 0.4, 6.85); ext.castShadow = true;
    // lift shaft + cabin
    this.liftDoors = makeLiftDoors({ label: 'B1', hole: false }); this.liftDoors.group.position.set(LIFT.x, 0, LIFT.z - 0.02); this.liftDoors.group.rotation.y = Math.PI; s.add(this.liftDoors.group);
    const stTex = artTex('lift-steel', [1, 2]), steel = mat(stTex ? 0xffffff : 0xb9c0c6, { map: stTex, metalness: 0.8, roughness: 0.3 });
    bx(st, 2.0, 2.6, 0.06, steel, LIFT.x, 0, LIFT.z + 2.1, false); bx(st, 0.06, 2.6, 2.1, steel, LIFT.x - 1.0, 0, LIFT.z + 1.05, false); bx(st, 0.06, 2.6, 2.1, steel, LIFT.x + 1.0, 0, LIFT.z + 1.05, false);
    bx(st, 2.0, 0.04, 2.1, mat(0x3a3a3a), LIFT.x, 0, LIFT.z + 1.05, false); bx(st, 2.0, 0.04, 2.1, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6 }), LIFT.x, 2.55, LIFT.z + 1.05, false);
    const wallTex = artTex('lift-wall'), panelTex = artTex('lift-panel');
    if (wallTex) { const back = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 2.55), new THREE.MeshStandardMaterial({ map: wallTex, metalness: 0.4, roughness: 0.25 })); back.position.set(LIFT.x, 1.28, LIFT.z + 2.06); back.rotation.y = Math.PI; s.add(back); }
    else bx(st, 1.0, 1.4, 0.02, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.02 }), LIFT.x, 0.8, LIFT.z + 2.06, false);
    if (panelTex) { const pnl = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.57), new THREE.MeshStandardMaterial({ map: panelTex, metalness: 0.5, roughness: 0.3, emissive: 0xffffff, emissiveMap: panelTex, emissiveIntensity: 0.25 })); pnl.position.set(LIFT.x + 0.96, 1.2, LIFT.z + 0.45); pnl.rotation.y = -Math.PI / 2; s.add(pnl); }
    // stairwell: door, steps going down
    this.stairDoor = makeHingedDoor({ color: 0x7c8a8f, sign: 'ESCALIERS' }); this.stairDoor.group.position.set(SDOOR.x, 0, SDOOR.z); this.stairDoor.group.rotation.y = -Math.PI / 2; s.add(this.stairDoor.group);
    bx(st, 0.2, 2.8, 1.0, hallM, 18, 0, 4.5, false); bx(st, 0.2, 2.8, 1.05, hallM, 18, 0, 6.475, false); bx(st, 0.2, 0.7, 0.95, hallM, 18, 2.1, 5.475, false);
    const conc = mat(0x9a9894, { roughness: 0.95 });
    bx(st, 4, 0.02, 2.5, conc, 20, -0.02, 5.5, false);
    for (let i = 0; i < 8; i++) bx(st, 0.3, 0.17, 1.2, conc, 19.0 + i * 0.3, -0.17 * (i + 1), 6.05, false);
    bx(st, 0.2, 2.8, 2.6, mat(0xa9b4b8), 22, -1.4, 5.5, false); bx(st, 4, 2.8, 0.2, mat(0xa9b4b8), 20, -1.4, 4.15, false); bx(st, 4, 4, 0.2, mat(0xa9b4b8), 20, -1.4, 6.85, false);
    bx(st, 2.4, 0.05, 0.05, mat(0x2a2a2a, { metalness: 0.6 }), 20.2, 0.9, 5.4, false);
    this.door = makeHingedDoor({ color: 0x3e2416 }); this.door.group.position.set(DOOR.x, 0, DOOR.z - 0.02); s.add(this.door.group);
    // your kit on the desk: stethoscope + hospital badge (picked up once, then it's in your inventory)
    this.kit = new THREE.Group(); s.add(this.kit);
    const steth = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.008, 8, 32, Math.PI * 1.6), mat(0x1b1b1f, { roughness: 0.4 })); steth.rotation.x = -Math.PI / 2; steth.position.set(1.0, 0.77, -3.45); this.kit.add(steth);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 20), mat(0xc9ced2, { metalness: 0.9, roughness: 0.2 })); chest.position.set(1.12, 0.77, -3.37); this.kit.add(chest);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.004, 0.09), new THREE.MeshStandardMaterial({ map: canvasTex(64, 96, (c, W, H) => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.fillStyle = '#1d6f73'; c.fillRect(0, 0, W, 22); c.fillStyle = '#9fb3b0'; c.fillRect(16, 30, 32, 34); c.fillStyle = '#333'; c.fillRect(10, 72, 44, 5); c.fillRect(14, 82, 36, 4); }) })); badge.position.set(1.85, 0.765, -3.4); badge.rotation.y = 0.3; this.kit.add(badge);
    const lan = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.004, 6, 24), mat(0x1d6f73)); lan.rotation.x = -Math.PI / 2; lan.position.set(1.85, 0.765, -3.3); this.kit.add(lan);
    this.kit.visible = !this.game.career.kit;
    mergeByMaterial(st);
  }
  /** Floor under your feet, for footsteps: carpet runner in the corridor, marble/tiles elsewhere. */
  surface() { const p = this.p; return p.z > 4.85 && p.z < 6.15 && p.x < 17 ? 'soft' : 'hard'; }
  resize() { const r = this.game.renderer; r.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  prompt(t) { const el = this.hud.querySelector('.prompt'); if (el.textContent !== t) el.textContent = t; el.classList.toggle('on', !!t); }
  objective(t) { const el = this.hud.querySelector('.hobj'); if (el.textContent !== t) el.textContent = t; }
  /** Is a circle of radius r at (x, z) standing on free floor? */
  free(x, z, r) {
    const rects = [ROOM, HALL];
    if (this.door.open > 0.6) rects.push([DOOR.x + 0.05, DOOR.x + 0.9, 3.3, 4.7]);
    if (this.liftDoors.open > 0.8 || this.lift.state === 'ride') rects.push([LIFT.x - 0.75, LIFT.x + 0.75, 6.3, LIFT.z + 1.9]);
    if (this.stairDoor.open > 0.6) rects.push([17.4, 18.6, SDOOR.z + 0.05, SDOOR.z + 0.9], STAIRS);
    let ok = rects.some(R => inR(x, z, R, r) || (inR(x, z, R, 0) && rects.some(R2 => R2 !== R && inR(x, z, R2, 0))));
    if (ok) for (const B of [BED, DESK, DRESSER, SOFA]) if (inR(x, z, [B[0] - r, B[1] + r, B[2] - r, B[3] + r])) ok = false;
    if (ok) for (const [px, pz] of PLANTS) if (Math.hypot(x - px, z - pz) < 0.42 + r) ok = false;
    return ok;
  }
  fade(on) { this.hud.querySelector('.fade').style.opacity = on ? 1 : 0; }
  leave(from) {
    if (this.left) return; this.left = true; this.fade(true); this.game.missions.event('leave');
    setTimeout(() => this.game.go(this.game.cache.garageOk === false ? 'city' : 'garage', { from }), 900);
  }
  update(dt) {
    const inp = this.game.input, p = this.p, L = this.lift;
    this.door.update(dt, -1); this.stairDoor.update(dt, 1); this.liftDoors.update(dt);
    if (this.mode === 'foot' && L.state !== 'ride') {
      const mv = { x: (inp.key('KeyD', 'ArrowRight') ? 1 : 0) - (inp.key('KeyA', 'ArrowLeft') ? 1 : 0), z: (inp.key('KeyS', 'ArrowDown') ? 1 : 0) - (inp.key('KeyW', 'ArrowUp') ? 1 : 0) };
      const ox = p.x, oz = p.z;
      stepWalker(p, mv, this.yaw, dt, inp.key('ShiftLeft', 'ShiftRight'));
      if (!this.free(p.x, p.z, 0.3)) { const nx = p.x, nz = p.z; p.x = ox; p.z = oz; if (this.free(nx, oz, 0.3)) p.x = nx; else if (this.free(ox, nz, 0.3)) p.z = nz; else p.speed *= 0.5; }
      if (p.speed > 0.3 && !this.drag) { let d = p.heading + Math.PI - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 1.8); }
    }
    // the kit on the desk
    if (this.kit.visible && this.mode === 'foot' && Math.hypot(p.x - 1.5, p.z + 2.9) < 1.3) {
      this._kitPrompt = true; this.prompt('E · Pick up your stethoscope and badge');
      if (inp.tapped('KeyE')) { this.kit.visible = false; this.game.career.kit = true; audio.chime(); this.game.missions.event('kit'); this.game.hud.levelToast('Stethoscope and badge added to your inventory (P)'); this.game.save(); }
    }
    // bedroom door and stair door open by themselves as you walk up to them
    const nearDoor = Math.hypot(p.x - (DOOR.x + 0.47), p.z - DOOR.z) < 1.5, nearStair = Math.hypot(p.x - SDOOR.x, p.z - (SDOOR.z + 0.47)) < 1.6;
    if (nearDoor && this.door.open === 0 && !this._doorOpen) audio.door(); this._doorOpen = nearDoor;
    if (nearStair && !this._stairOpen) audio.door(); this._stairOpen = nearStair;
    this.door.set(nearDoor ? 1 : 0); this.stairDoor.set(nearStair ? 1 : 0);
    if (p.z > 4.3 && !this.outside) { this.outside = true; this.objective('Take the lift or the stairs down to the garage'); }
    // lift: call → arrives → doors open → step in → doors close → ride down
    let prompt = '';
    const atCall = Math.hypot(p.x - CALL.x, p.z - CALL.z) < 1.4, inCab = p.z > LIFT.z + 0.3;
    if (L.state === 'idle' && atCall) { prompt = 'E · Call the lift'; if (inp.tapped('KeyE')) { L.state = 'coming'; L.t = 0; this.liftDoors.light(true); audio.tick(); } }
    if (L.state === 'coming') {
      L.t += dt; const floors = ['B1', '0', '1', '2', '3', '4']; this.liftDoors.setDisplay(floors[Math.min(5, Math.floor(L.t / 0.55))]);
      if (L.t > 3.2) { L.state = 'open'; L.t = 0; this.liftDoors.set(1); this.liftDoors.light(false); audio.ding(); }
      prompt = 'The lift is coming…';
    }
    if (L.state === 'open') {
      L.t += dt; if (inCab) { prompt = 'Going down to the garage'; L.inT = (L.inT || 0) + dt; if (L.inT > 0.9) { L.state = 'ride'; L.t = 0; this.liftDoors.set(0); audio.setHum(true); this.camPos.set(LIFT.x + 0.6, 2.15, LIFT.z + 0.3); this.yaw = Math.PI; } }
      else if (L.t > 9) { L.state = 'idle'; this.liftDoors.set(0); }
    }
    if (L.state === 'ride') {
      L.t += dt; p.speed = 0; const floors = ['4', '3', '2', '1', '0', 'B1']; this.liftDoors.setDisplay(floors[Math.min(5, Math.floor(Math.max(0, L.t - 1.2) / 0.5))]);
      // turn to face the doors like everybody does
      let d = 0 - p.heading + Math.PI; d = Math.atan2(Math.sin(d), Math.cos(d)); p.heading += d * Math.min(1, dt * 4);
      prompt = 'Going down to the garage…';
      if (L.t > 4.2) this.leave('lift');
    }
    // stairs: walk down the flight
    if (p.x > 18.4) { prompt = p.x > 20.5 ? '' : 'Down the stairs to the garage'; if (p.x > 21.0) this.leave('stairs'); }
    if (this._kitPrompt && !prompt && this.kit.visible && Math.hypot(p.x - 1.5, p.z + 2.9) < 1.3) prompt = 'E · Pick up your stethoscope and badge';
    this._kitPrompt = false;
    this.prompt(this.mode === 'foot' ? prompt : '');
    const y = p.x > 18.85 ? -Math.min(1.4, (p.x - 18.85) * 0.57) : 0;
    this.me.speed = p.speed; this.me.set(p.speed > 3 ? 'run' : p.speed > 0.3 ? 'walk' : 'idle');
    this.me.root.position.set(p.x, y, p.z); this.me.root.rotation.y = p.heading; this.me.update(dt);
    // camera: behind the shoulder, pulled in so it never goes through a wall
    const back = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), head = new THREE.Vector3(p.x, y + 1.55, p.z);
    let dist = 2.8;
    for (let k = 1; k <= 14; k++) { const dd = (k / 14) * 2.8, cx = p.x + back.x * dd, cz = p.z + back.z * dd; if (!this.free(cx, cz, 0.12) && !(L.state === 'ride')) { dist = Math.max(0.35, dd - 0.25); break; } }
    if (L.state === 'ride') dist = 0.9;
    const want = head.clone().addScaledVector(back, dist); want.y = y + 1.75 + (2.8 - dist) * 0.14;
    if (L.state === 'ride') want.set(LIFT.x + 0.6, 2.15, LIFT.z + 0.3); // inside the cabin, by the doors
    this.camPos.lerp(want, 1 - Math.pow(0.001, dt));
    this.camera.position.copy(this.camPos); this.camera.lookAt(p.x, y + 1.35, p.z);
  }
  render() { this.game.renderer.render(this.scene, this.camera); }
  destroy() { this.furn = null; removeEventListener('pointerdown', this.onDown); removeEventListener('pointerup', this.onUp); removeEventListener('pointermove', this.onMove); }
}
