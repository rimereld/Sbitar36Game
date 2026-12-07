// Interiors you can walk into from the city: Dar Lbida Mall, Salon Najat, Café La Corniche.
// Same walking and camera as the flat (rect floor plan, camera kept inside the walls), plus shop
// counters that open a buy panel. Buying spends money and game time and can finish today's errands.
import * as THREE from 'three';
import { makePerson, randomPerson } from '../world/character.js';
import { stepWalker } from '../world/physics.js';
import { canvasTex, addReflections, signMesh } from '../world/env.js';
import { makeMarker } from '../world/cityBuild.js';
import { mergeByMaterial } from '../world/merge.js';
import { makeHingedDoor } from '../world/props.js';
import { avatarById } from '../data/avatars.js';
import { SHOPS } from '../data/shops.js';
import { completeByTag, completeByService } from '../data/errands.js';
import { clock, applyEffects } from '../core/career.js';
import { audio } from '../core/audio.js';
import { Dialogue } from '../ui/dialogue.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const placeFiles = import.meta.glob('../places/*', { eager: true, query: '?url', import: 'default' });
const placeFile = n => Object.entries(placeFiles).find(([k]) => k.endsWith('/' + n))?.[1];

const FEMALE = ['imane', 'nora'];
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
function bx(parent, w, h, d, m, x, y, z, shadow = true) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y + h / 2, z); b.castShadow = shadow; b.receiveShadow = true; parent.add(b); return b; }
const inR = (x, z, [x0, x1, z0, z1], r = 0) => x > x0 + r && x < x1 - r && z > z0 + r && z < z1 - r;

const marble = canvasTex(512, 512, (c, W, H) => {
  c.fillStyle = '#ece8e1'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) { c.strokeStyle = `rgba(150,140,130,${0.05 + Math.random() * 0.1})`; c.lineWidth = 1 + Math.random() * 2; c.beginPath(); let x = Math.random() * W, y = Math.random() * H; c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 120; y += (Math.random() - 0.3) * 90; c.lineTo(x, y); } c.stroke(); }
  c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 2; c.strokeRect(0, 0, W, H);
}, [12, 8]);
const checker = canvasTex(256, 256, (c, W) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? '#1d1d20' : '#f1ede6'; c.fillRect(x * 32, y * 32, 32, 32); } }, [5, 4]);
const planks = canvasTex(512, 512, (c, W, H) => { for (let i = 0; i < 8; i++) { const l = 120 + ((i * 41) % 50); c.fillStyle = `rgb(${l},${l * 0.7 | 0},${l * 0.45 | 0})`; c.fillRect(0, i * 64, W, 64); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, i * 64, W, 2); c.fillRect((i * 173) % W, i * 64, 2, 64); } }, [4, 4]);
const seaView = canvasTex(1024, 384, (c, W, H) => {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#8cc4ea'); g.addColorStop(0.55, '#f5d6b0'); g.addColorStop(0.56, '#2d7fa3'); g.addColorStop(1, '#1d5f80'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#d9cdb5'; c.fillRect(0, H * 0.82, W, H * 0.18); for (let i = 0; i < 6; i++) { c.fillStyle = '#6b5434'; c.fillRect(80 + i * 170, H * 0.45, 6, H * 0.4); c.fillStyle = '#3f7a35'; c.beginPath(); c.arc(83 + i * 170, H * 0.45, 26, 0, 7); c.fill(); }
  c.fillStyle = '#b8c8d0'; c.fillRect(W * 0.62, H * 0.18, 18, H * 0.38); c.fillRect(W * 0.8, H * 0.22, 16, H * 0.34); c.fillRect(W * 0.6, H * 0.5, W * 0.24, 4); // Tower Bridge on the horizon
});

const MS = 0.44; // market model scale
const LAYOUTS = {
  mall: { name: 'Dar Lbida Mall', floor: [-18, 18, -10, 10], door: { x: 0, z: 9.3 }, h: 9 },
  salon: { name: 'Salon Najat', floor: [-5, 5, -4, 4], door: { x: 0, z: 3.4 }, h: 3.2 },
  cafe: { name: 'Café La Corniche', floor: [-6.5, 6.5, -5, 5], door: { x: 0, z: 4.4 }, h: 3.4 },
  // user-supplied supermarket model (Blender → glTF), modelled ~2.3× life size: shown at MS scale
  // so shelves are 2.2 m and checkouts 0.9 m. Entrance on the -z side.
  market: { name: 'Marché Express', floor: [-23.4 * MS, 26.0 * MS, -7.7 * MS, 15.2 * MS], door: { x: 2 * MS, z: -7.0 * MS }, h: 7.4 * MS, inward: 1, y: -0.3 * MS },
};

export class PlaceScene {
  constructor(game, params = {}) { this.game = game; this.kind = params.kind || 'mall'; this.L = LAYOUTS[this.kind]; }
  mount(root) {
    const g = this.game, L = this.L, s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(0x15181b);
    addReflections(s, g.renderer, this.kind === 'mall' ? 0.6 : 0.35);
    s.add(new THREE.HemisphereLight(0xfff6ea, 0x4a4036, this.kind === 'mall' ? 0.75 : 1.0));
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 120);
    this.blockers = []; this.counters = []; this.npcs = []; this.wanderers = [];
    const st = new THREE.Group(); s.add(st);
    this['build_' + this.kind](st, s);
    mergeByMaterial(st);
    root.append(g.renderer.domElement);
    root.insertAdjacentHTML('beforeend', `<div class="hud"><div class="hud-tl"><b>${L.name}</b><span class="hclock"></span> <span class="money"></span><p class="hobj"></p></div>
      <div class="prompt"></div><div class="toast"></div><div class="keys">WASD move · Shift run · drag to look · <kbd>E</kbd> interact</div>
      <div class="fade" style="position:fixed;inset:0;background:#000;opacity:0;transition:opacity .6s;pointer-events:none"></div></div>`);
    this.hud = root.querySelector('.hud');
    this.dlg = new Dialogue(root);
    this.me = makePerson(avatarById(g.career.avatar).id); s.add(this.me.root);
    const inw = L.inward || -1; // which way is "into the room" from the door
    this.p = { x: L.door.x, z: L.door.z + inw * 1.2, heading: inw > 0 ? 0 : Math.PI, speed: 0 }; this.yaw = inw > 0 ? Math.PI : 0;
    this.camPos = new THREE.Vector3(this.p.x, 2.2, this.p.z - inw * 3); this.y0 = L.y || 0;
    this.exit = makeMarker(0x5fd8ff); this.exit.scale.setScalar(0.6); this.exit.position.set(L.door.x, (L.y || 0) + 0.02, L.door.z); s.add(this.exit);
    this.drag = null;
    this.onDown = e => { if (e.target === g.renderer.domElement) this.drag = e.clientX; }; this.onUp = () => { this.drag = null; };
    this.onMove = e => { if (this.drag !== null) { this.yaw -= (e.clientX - this.drag) * 0.006; this.drag = e.clientX; } };
    addEventListener('pointerdown', this.onDown); addEventListener('pointerup', this.onUp); addEventListener('pointermove', this.onMove);
    this.objective(this.openErrands().length ? this.openErrands().map(e => e.title).join(' · ') : 'Have a look around');
    this.resize();
  }

  // ---------------------------------------------------------------- mall
  build_mall(st, s) {
    const L = this.L, [x0, x1, z0, z1] = L.floor, W = x1 - x0, D = z1 - z0;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0xd9d4cc, { map: marble, roughness: 0.12, metalness: 0.05, envMapIntensity: 0.8 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; st.add(floor);
    const wallM = mat(0xf2efe9, { roughness: 0.6 });
    bx(st, W, L.h, 0.3, wallM, 0, 0, z0 - 0.15, false); bx(st, 0.3, L.h, D, wallM, x0 - 0.15, 0, 0, false); bx(st, 0.3, L.h, D, wallM, x1 + 0.15, 0, 0, false);
    bx(st, W / 2 - 3, L.h, 0.3, wallM, -(W / 4 + 1.5), 0, z1 + 0.15, false); bx(st, W / 2 - 3, L.h, 0.3, wallM, W / 4 + 1.5, 0, z1 + 0.15, false); bx(st, 6, L.h - 3.2, 0.3, wallM, 0, 3.2, z1 + 0.15, false);
    const glassDoor = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.2), new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xfff1d6, emissiveIntensity: 0.9 })); glassDoor.position.set(0, 1.6, z1 + 0.1); glassDoor.rotation.y = Math.PI; st.add(glassDoor);
    // skylight
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(W - 6, D - 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe8f4ff, emissiveIntensity: 0.7, map: canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#9aa6ad'; for (let x = 0; x < w; x += 32) c.fillRect(x, 0, 3, h); for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 3); }) }));
    sky.rotation.x = Math.PI / 2; sky.position.y = L.h; st.add(sky);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0xf6f4f0)); ceil.rotation.x = Math.PI / 2; ceil.position.y = L.h - 0.01; s.add(ceil); ceil.visible = false;
    for (const [x, z] of [[-10, -2], [10, -2], [0, 4]]) { const p = new THREE.PointLight(0xfff3e0, 9, 22, 1.6); p.position.set(x, 6.5, z); s.add(p); }
    // mezzanine with glass railing along the back
    bx(st, W, 0.35, 4, mat(0xf2efe9), 0, 4.4, z0 + 2, true);
    bx(st, W, 1.0, 0.05, new THREE.MeshStandardMaterial({ color: 0xbfe3ee, transparent: true, opacity: 0.35, metalness: 0.3, roughness: 0.05 }), 0, 4.75, z0 + 4, false);
    bx(st, W, 0.06, 0.08, mat(0xc9ccd0, { metalness: 0.8, roughness: 0.25 }), 0, 5.75, z0 + 4, false);
    // shopfronts: 4 on the back wall, food court on the east wall
    const shops = SHOPS.mall, xs = [-13.5, -4.5, 4.5, 13.5];
    shops.forEach((shop, i) => {
      const east = i === 4, sx = east ? x1 - 0.3 : xs[i], sz = east ? 1.5 : z0 + 0.3, rot = east ? -Math.PI / 2 : 0;
      const g = new THREE.Group(); g.position.set(sx, 0, sz); g.rotation.y = rot; st.add(g);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.8, 0.1), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color(shop.color).lerp(new THREE.Color(0xfff2dd), 0.6), emissiveIntensity: 0.3 })); inner.position.set(0, 1.9, 0.05); g.add(inner);
      for (let k = 0; k < 3; k++) { const shelf = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.06, 0.5), mat(0xffffff)); shelf.position.set(0, 0.8 + k * 0.85, 0.35); g.add(shelf);
        for (let q = 0; q < 9; q++) { const it = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3 + (q * 7 + k * 3) % 4 * 0.08, 0.3), mat(new THREE.Color().setHSL(((q * 0.17 + i * 0.3 + k * 0.11) % 1), 0.55, 0.55))); it.position.set(-2.9 + q * 0.72, 0.98 + k * 0.85, 0.35); g.add(it); } }
      const frame = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.5, 0.3), mat(0x2a2d30, { metalness: 0.5, roughness: 0.4 })); frame.position.set(0, 4.05, 0.3); g.add(frame);
      const sign = signMesh(shop.name.toUpperCase(), { w: 5.6, h: 0.8, bg: '#16171a', fg: shop.color, font: '700 120px Rubik, Arial, sans-serif' }); sign.position.set(0, 4.1, 0.47); g.add(sign);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 3.8), new THREE.MeshStandardMaterial({ color: 0xcfe6ee, transparent: true, opacity: 0.18, metalness: 0.4, roughness: 0.05 })); glass.position.set(0, 1.9, 1.35); g.add(glass);
      const counter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.6), mat(0xe9e4da, { roughness: 0.4 })); counter.position.set(2.4, 0.5, 1.0); g.add(counter);
      const cx = sx + (east ? -1.9 : 0), cz = sz + (east ? 0 : 1.9);
      this.counters.push({ x: cx, z: cz, shop });
      this.blockers.push(east ? [x1 - 1.5, x1, sz - 3.8, sz + 3.8] : [sx - 3.8, sx + 3.8, z0, z0 + 1.4]);
      const clerk = randomPerson(); clerk.root.position.set(sx + (east ? -1.0 : 1.5), 0, sz + (east ? -1.5 : 0.9)); clerk.root.rotation.y = east ? -Math.PI / 2 : 0; s.add(clerk.root); this.npcs.push(clerk);
    });
    // fountain, palms, benches
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.3, 0.6, 40), mat(0xd8d2c6, { roughness: 0.4 })); basin.position.set(0, 0.3, 2.5); st.add(basin);
    const water = new THREE.Mesh(new THREE.CircleGeometry(2.0, 40), new THREE.MeshStandardMaterial({ color: 0x2f9cc0, metalness: 0.4, roughness: 0.05 })); water.rotation.x = -Math.PI / 2; water.position.set(0, 0.58, 2.5); s.add(water); this.water = water;
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.25, 1.6, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xe8f8ff, transparent: true, opacity: 0.6, emissive: 0x9fdcff, emissiveIntensity: 0.3 })); jet.position.set(0, 1.35, 2.5); s.add(jet);
    this.blockers.push([-2.4, 2.4, 0.1, 4.9]);
    for (const [x, z] of [[-9, 3], [9, 3], [-9, -4], [9, -4]]) {
      bx(st, 1.1, 0.7, 1.1, mat(0xcfc6b4), x, 0, z); const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), mat(0x3f7a35)); leaves.position.set(x, 1.8, z); leaves.scale.set(1, 1.3, 1); leaves.castShadow = true; st.add(leaves);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.2, 8), mat(0x6b5434)); trunk.position.set(x, 1.1, z); st.add(trunk); this.blockers.push([x - 0.7, x + 0.7, z - 0.7, z + 0.7]);
    }
    for (const [x, z] of [[-5, 5.5], [5, 5.5]]) { bx(st, 2.2, 0.45, 0.6, mat(0x8a5a36), x, 0, z); this.blockers.push([x - 1.2, x + 1.2, z - 0.4, z + 0.4]); }
    // shoppers
    for (let k = 0; k < 8; k++) { const c = randomPerson(); const w = { ch: c, x: -12 + Math.random() * 24, z: -5 + Math.random() * 12, tx: 0, tz: 0, wait: Math.random() * 3 }; c.root.position.set(w.x, 0, w.z); s.add(c.root); this.wanderers.push(w); }
  }

  // ---------------------------------------------------------------- salon
  build_salon(st, s) {
    const L = this.L, [x0, x1, z0, z1] = L.floor, W = x1 - x0, D = z1 - z0;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0xffffff, { map: checker, roughness: 0.25 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; st.add(floor);
    const wallM = mat(0xf3e6ea), ceilM = mat(0xfafafa);
    bx(st, W, L.h, 0.2, wallM, 0, 0, z0 - 0.1, false); bx(st, 0.2, L.h, D, wallM, x0 - 0.1, 0, 0, false); bx(st, 0.2, L.h, D, wallM, x1 + 0.1, 0, 0, false);
    bx(st, W / 2 - 0.6, L.h, 0.2, wallM, -(W / 4 + 0.3), 0, z1 + 0.1, false); bx(st, W / 2 - 0.6, L.h, 0.2, wallM, W / 4 + 0.3, 0, z1 + 0.1, false); bx(st, 1.2, L.h - 2.2, 0.2, wallM, 0, 2.2, z1 + 0.1, false);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilM); ceil.rotation.x = Math.PI / 2; ceil.position.y = L.h; st.add(ceil);
    for (const x of [-3, 0, 3]) { const p = new THREE.PointLight(0xfff0e6, 5, 8, 1.6); p.position.set(x, L.h - 0.3, -1); s.add(p); }
    const mirror = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.03, envMapIntensity: 1.5 });
    [-3, 0, 3].forEach((x, i) => {
      const frame = bx(st, 1.4, 1.7, 0.08, mat(0xc9a25a, { metalness: 0.6, roughness: 0.3 }), x, 0.9, z0 + 0.05, false);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.55), mirror); m.position.set(x, 1.75, z0 + 0.1); s.add(m); void frame;
      bx(st, 1.6, 0.06, 0.45, mat(0xffffff, { roughness: 0.3 }), x, 0.85, z0 + 0.25);
      // barber chair: chrome base, leather seat and back
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.45, 20), mat(0xcfd3d7, { metalness: 0.9, roughness: 0.2 })); base.position.set(x, 0.22, z0 + 1.4); st.add(base);
      bx(st, 0.6, 0.15, 0.6, mat(0x1b1b1f, { roughness: 0.5 }), x, 0.45, z0 + 1.4); bx(st, 0.6, 0.75, 0.12, mat(0x1b1b1f, { roughness: 0.5 }), x, 0.55, z0 + 1.72);
      this.counters.push({ x, z: z0 + 2.4, shop: SHOPS.salon[0], chair: { x, z: z0 + 1.45 } });
      this.blockers.push([x - 0.5, x + 0.5, z0, z0 + 1.9]);
    });
    bx(st, 2.2, 0.9, 0.6, mat(0xffffff, { roughness: 0.3 }), x1 - 1.3, 0, z1 - 1.6); bx(st, 1.6, 0.4, 0.5, mat(0xff7eb6), x0 + 1.2, 0, z1 - 1.0);
    this.blockers.push([x1 - 2.5, x1, z1 - 2.0, z1 - 1.2], [x0, x0 + 2.1, z1 - 1.4, z1 - 0.6]);
    const sign = signMesh('SALON NAJAT', { w: 3, h: 0.6, bg: '#16171a', fg: '#ff7eb6', sub: 'Coiffure · حلاقة' }); sign.position.set(x0 + 0.12, 2.3, 0); sign.rotation.y = Math.PI / 2; s.add(sign);
    const stylist = makePerson('ped2'); stylist.root.position.set(1.5, 0, z0 + 2.2); stylist.root.rotation.y = -Math.PI * 0.8; s.add(stylist.root); this.npcs.push(stylist); this.stylist = stylist;
    const client = randomPerson(); client.set('sit'); client.root.position.set(-3, 0, z0 + 1.45); client.root.rotation.y = Math.PI; s.add(client.root); this.npcs.push(client);
  }

  // ---------------------------------------------------------------- café
  build_cafe(st, s) {
    const L = this.L, [x0, x1, z0, z1] = L.floor, W = x1 - x0, D = z1 - z0;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0xffffff, { map: planks, roughness: 0.5 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; st.add(floor);
    const wallM = mat(0xeadfcf), tile = canvasTex(128, 128, (c, w) => { const cols = ['#1d6f73', '#f1e7d2', '#c08a2e', '#f1e7d2']; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = cols[(x + y * 3) % 4]; c.fillRect(x * 32, y * 32, 31, 31); } }, [8, 1]);
    bx(st, W, L.h, 0.2, wallM, 0, 0, z0 - 0.1, false); bx(st, 0.2, L.h, D, wallM, x0 - 0.1, 0, 0, false); bx(st, 0.2, L.h, D, wallM, x1 + 0.1, 0, 0, false);
    bx(st, W, 1.1, 0.05, mat(0xffffff, { map: tile }), 0, 0, z0 + 0.02, false);
    // front: big windows on the Corniche, door in the middle
    bx(st, W, 0.9, 0.2, wallM, 0, 0, z1 + 0.1, false); bx(st, W, 0.5, 0.2, wallM, 0, L.h - 0.5, z1 + 0.1, false);
    const view = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.6, 5), new THREE.MeshBasicMaterial({ map: seaView, toneMapped: false })); view.position.set(0, 1.8, z1 + 4); view.rotation.y = Math.PI; s.add(view);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0xf4efe7)); ceil.rotation.x = Math.PI / 2; ceil.position.y = L.h; st.add(ceil);
    for (const [x, z] of [[-3, -1], [3, -1], [0, 2]]) { const p = new THREE.PointLight(0xffd9a8, 5, 9, 1.6); p.position.set(x, L.h - 0.4, z); s.add(p); const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc070, emissiveIntensity: 1.5 })); lamp.position.set(x, L.h - 0.45, z); s.add(lamp); }
    // counter with espresso machine and pastries
    bx(st, 5, 1.05, 0.8, mat(0x6b4630, { roughness: 0.5 }), -1, 0, z0 + 1.2); bx(st, 5.1, 0.06, 0.9, mat(0xe9e4da, { roughness: 0.3 }), -1, 1.05, z0 + 1.2);
    bx(st, 0.8, 0.5, 0.45, mat(0xcfd3d7, { metalness: 0.9, roughness: 0.2 }), -2.6, 1.1, z0 + 1.15);
    for (let k = 0; k < 5; k++) bx(st, 0.3, 0.1, 0.3, mat([0xe0b060, 0xc07040, 0xf0d090][k % 3]), -0.5 + k * 0.45, 1.11, z0 + 1.2);
    this.blockers.push([-3.6, 1.6, z0, z0 + 1.7]);
    this.counters.push({ x: -1, z: z0 + 2.2, shop: SHOPS.cafe[0] });
    const barista = randomPerson(); barista.root.position.set(-1.6, 0, z0 + 0.5); s.add(barista.root); this.npcs.push(barista);
    // tables with chairs
    const tables = [[-4, 1], [-1, 2.6], [2.5, 2.6], [4.5, -1]];
    for (const [x, z] of tables) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 24), mat(0xe9e4da, { roughness: 0.3 })); top.position.set(x, 0.75, z); st.add(top);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.2, 0.75, 10), mat(0x2a2a2a, { metalness: 0.6 })); leg.position.set(x, 0.37, z); st.add(leg);
      for (const a of [0, Math.PI]) { const cx = x + Math.sin(a) * 0.75, cz = z + Math.cos(a) * 0.75; bx(st, 0.42, 0.45, 0.42, mat(0x8a5a36), cx, 0, cz); bx(st, 0.42, 0.45, 0.06, mat(0x8a5a36), cx, 0.45, cz + Math.cos(a) * 0.2); }
      const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0x9fd0b0, transparent: true, opacity: 0.7 })); tea.position.set(x + 0.1, 0.82, z); s.add(tea);
      this.blockers.push([x - 0.8, x + 0.8, z - 1.1, z + 1.1]);
    }
    // Reda waits at a table if you promised to meet him
    if (this.openErrands().some(e => e.service === 'meet')) {
      const reda = makePerson('reda'); reda.set('sit'); reda.root.position.set(2.5, 0, 3.35); reda.root.rotation.y = Math.PI; s.add(reda.root); this.npcs.push(reda); this.reda = reda;
      this.counters.push({ x: 2.5, z: 1.4, meet: true });
    }
    for (let k = 0; k < 2; k++) { const c = randomPerson(); c.set('sit'); const [x, z] = tables[k * 3 === 0 ? 0 : 3]; c.root.position.set(x, 0, z + 0.75); c.root.rotation.y = Math.PI; s.add(c.root); this.npcs.push(c); }
  }

  // ---------------------------------------------------------------- supermarket (user model)
  build_market(st, s) {
    const L = this.L;
    s.background = new THREE.Color(0x1a1c1f);
    for (let x = -18; x <= 22; x += 10) for (const z of [-3, 9]) { const p = new THREE.PointLight(0xfff6e8, 7, 9, 1.4); p.position.set(x * MS, 2.9, z * MS); s.add(p); }
    const fill = new THREE.DirectionalLight(0xffffff, 0.8); fill.position.set(5, 10, -10); s.add(fill);
    fetch(placeFile('market-grid.json')).then(r => r.json()).then(g => { g.x0 *= MS; g.z0 *= MS; g.g *= MS; this.grid = g; });
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(placeFile('market.glb'), gltf => {
      gltf.scene.traverse(o => { if (o.isMesh) { o.receiveShadow = true; const m = o.material; if (m.map) m.map.anisotropy = 8; if (m.emissive && m.emissiveIntensity > 1) m.emissiveIntensity = 1; } });
      gltf.scene.scale.setScalar(MS); s.add(gltf.scene);
    });
    const shop = SHOPS.market[0];
    this.counters.push({ x: 20.4 * MS, z: -3.5 * MS, shop }, { x: -13.4 * MS, z: 3 * MS, shop: SHOPS.market[1] }, { x: 2 * MS, z: 3 * MS, shop: SHOPS.market[1] }, { x: 9.4 * MS, z: 6 * MS, shop: SHOPS.market[1] });
    const cashier = randomPerson(); cashier.root.position.set(23.2 * MS, L.y, -3.5 * MS); cashier.root.rotation.y = -Math.PI / 2; s.add(cashier.root); this.npcs.push(cashier);
    for (let k = 0; k < 7; k++) { const c = randomPerson(); const w = { ch: c, x: (-20 + k * 6) * MS, z: 12 * MS, tx: 0, tz: 0, wait: Math.random() * 3 }; c.root.position.set(w.x, L.y, w.z); s.add(c.root); this.wanderers.push(w); }
  }

  // ---------------------------------------------------------------- logic
  openErrands() { return (this.game.shift.errands || []).filter(e => !e.done && e.place === this.kind); }
  objective(t) { this.hud.querySelector('.hobj').textContent = t; }
  toast(t, ms = 2800) { const el = this.hud.querySelector('.toast'); el.textContent = t; el.classList.add('on'); clearTimeout(this.toastT); this.toastT = setTimeout(() => el.classList.remove('on'), ms); }
  prompt(t) { const el = this.hud.querySelector('.prompt'); if (el.textContent !== t) el.textContent = t; el.classList.toggle('on', !!t); }
  resize() { const r = this.game.renderer; r.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  free(x, z, r) {
    if (!inR(x, z, this.L.floor, r)) return false;
    const G = this.grid; if (G) for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0]]) { const c = Math.floor((x + dx - G.x0) / G.g), rr = Math.floor((z + dz - G.z0) / G.g); if (G.rows[rr]?.[c] === '1') return false; }
    for (const B of this.blockers) if (inR(x, z, [B[0] - r, B[1] + r, B[2] - r, B[3] + r])) return false;
    return true;
  }
  /** Buy panel for one shop. */
  openShop(c) {
    const g = this.game, shop = c.shop, fem = FEMALE.includes(g.career.avatar);
    const wanted = new Set(this.openErrands().flatMap(e => [e.tag, e.service]).filter(Boolean));
    const items = shop.items.filter(it => !it.who || (it.who === 'f') === fem).filter(it => !it.needs);
    this.panel?.remove();
    this.panel = document.createElement('div'); this.panel.className = 'shop';
    this.panel.innerHTML = `<header><b>${shop.name}</b><small>${shop.kind}</small></header><div class="bar" style="background:${shop.color}"></div>
      <ul>${items.map((it, i) => `<li class="${(it.tags || []).some(t => wanted.has(t)) || wanted.has(it.service) ? 'tag' : ''}"><span>${it.name}<small>${it.mins} min</small></span><em>${it.price} MAD</em><button data-i="${i}">Buy</button></li>`).join('')}</ul>
      <footer><span>You have <b class="cash">${g.career.money}</b> MAD</span><button class="close">Done</button></footer>`;
    this.hud.appendChild(this.panel); this.mode = 'shop';
    this.panel.querySelector('.close').onclick = () => this.closeShop();
    this.panel.querySelectorAll('button[data-i]').forEach(b => b.onclick = () => this.buy(items[+b.dataset.i], c));
  }
  closeShop() { this.panel?.remove(); this.panel = null; this.mode = 'foot'; }
  async buy(it, c) {
    const g = this.game, car = g.career, sh = g.shift;
    if (car.money < it.price) { audio.buzz(); this.toast(`Not enough money. You have ${car.money} MAD.`); return; }
    car.money -= it.price; sh.clock += it.mins; sh.bought.push(it.name); (car.inv ||= []).push(it.id); audio.chime();
    this.panel.querySelector('.cash').textContent = car.money;
    let done = completeByTag(sh.errands, it.tags || []);
    if (it.service) done = done.concat(completeByService(sh.errands, this.kind, it.service));
    if (it.service === 'cut' && c.chair) await this.haircut(c);
    for (const e of done) { applyEffects(car, e.fx); this.toast(`✓ ${e.title}`, 3500); g.hud.reward({ xp: 40 }, 'Errand done'); }
    if (!done.length) this.toast(`Bought: ${it.name}`);
    g.save();
    this.objective(this.openErrands().length ? this.openErrands().map(e => e.title).join(' · ') : 'Nothing left to do here. Head out when you’re ready.');
  }
  async haircut(c) {
    this.closeShop(); this.mode = 'busy';
    const fade = this.hud.querySelector('.fade');
    this.p.x = c.chair.x; this.p.z = c.chair.z; this.p.heading = Math.PI; this.p.speed = 0; this.me.set('sit');
    this.stylist.root.position.set(c.chair.x + 0.55, 0, c.chair.z + 0.45); this.stylist.root.rotation.y = -Math.PI * 0.75; this.stylist.set('talk');
    await new Promise(r => setTimeout(r, 1800)); fade.style.opacity = 1; await new Promise(r => setTimeout(r, 900));
    this.stylist.set('idle'); this.me.set('idle'); this.p.z += 1.0; fade.style.opacity = 0;
    this.toast('Fresh look. Najat says it suits you.'); this.mode = 'foot';
  }
  async meetReda() {
    const g = this.game, sh = g.shift; this.mode = 'busy';
    this.p.x = 2.5; this.p.z = 1.85; this.p.heading = 0; this.me.set('sit'); this.reda.set('talk');
    await this.dlg.play([
      { who: 'reda', text: 'Doctor! Sit, sit. Two mint teas, please. This one is on me, I insist.' },
      { who: 'reda', text: 'Salma is home. She’s already complaining about the stitches, which means she’s fine. I wanted to say thank you without blood everywhere this time.' },
      { who: 'reda', text: 'And people here talk about Sbitar 36 again. If the inspector asks the neighbourhood, we will tell him what you did.' },
    ]);
    const done = completeByService(sh.errands, 'cafe', 'meet'); for (const e of done) { applyEffects(g.career, e.fx); this.toast(`✓ ${e.title}`, 3500); g.hud.reward({ xp: 40 }, 'Errand done'); }
    sh.clock += 30; this.reda.set('sit'); this.me.set('idle'); this.p.z -= 0.6; this.mode = 'foot'; g.save();
    this.counters = this.counters.filter(c => !c.meet);
  }
  leave() {
    if (this.left) return; this.left = true; this.closeShop(); audio.tick();
    this.hud.querySelector('.fade').style.opacity = 1;
    setTimeout(() => this.game.go('city', { resume: this.kind }), 500);
  }
  update(dt) {
    const g = this.game, inp = g.input, p = this.p, sh = g.shift;
    sh.clock += dt / 2;
    this.hud.querySelector('.hclock').textContent = clock(sh.clock); this.hud.querySelector('.money').textContent = `· ${g.career.money} MAD`;
    if (this.mode === 'shop' && inp.tapped('Escape')) this.closeShop();
    if (!this.mode) this.mode = 'foot';
    if (this.mode === 'foot' && !this.dlg.active) {
      const mv = { x: (inp.key('KeyD', 'ArrowRight') ? 1 : 0) - (inp.key('KeyA', 'ArrowLeft') ? 1 : 0), z: (inp.key('KeyS', 'ArrowDown') ? 1 : 0) - (inp.key('KeyW', 'ArrowUp') ? 1 : 0) };
      const ox = p.x, oz = p.z; stepWalker(p, mv, this.yaw, dt, inp.key('ShiftLeft', 'ShiftRight'));
      if (!this.free(p.x, p.z, 0.3)) { const nx = p.x, nz = p.z; p.x = ox; p.z = oz; if (this.free(nx, oz, 0.3)) p.x = nx; else if (this.free(ox, nz, 0.3)) p.z = nz; else p.speed *= 0.5; }
      if (p.speed > 0.3 && this.drag === null) { let d = p.heading + Math.PI - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 1.8); }
      this.me.speed = p.speed; this.me.set(p.speed > 3 ? 'run' : p.speed > 0.3 ? 'walk' : 'idle');
      // what's in reach
      let near = null, bd = 1.6;
      for (const c of this.counters) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < bd) { bd = d; near = c; } }
      const dDoor = Math.hypot(p.x - this.L.door.x, p.z - this.L.door.z);
      if (dDoor < 1.4) { this.prompt('E · Go back outside'); if (inp.tapped('KeyE')) this.leave(); }
      else if (near?.meet) { this.prompt('E · Sit down with Reda'); if (inp.tapped('KeyE')) this.meetReda(); }
      else if (near) { this.prompt(near.chair ? 'E · Sit in the chair' : `E · ${near.shop.name}`); if (inp.tapped('KeyE')) this.openShop(near); }
      else this.prompt('');
    } else if (this.mode !== 'foot') this.prompt('');
    this.me.root.position.set(p.x, this.y0, p.z); this.me.root.rotation.y = p.heading; this.me.update(dt);
    for (const n of this.npcs) n.update(dt);
    for (const w of this.wanderers) {
      if (w.wait > 0) { w.wait -= dt; w.ch.set('idle'); if (w.wait <= 0) { const [a, b, c, d] = this.L.floor; let k = 0; do { w.tx = a + 1 + Math.random() * (b - a - 2); w.tz = c + 1 + Math.random() * (d - c - 2); } while (!this.free(w.tx, w.tz, 0.5) && ++k < 30); } }
      else { const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz); if (d < 0.3) w.wait = 2 + Math.random() * 5; else { const nx = w.x + dx / d * 1.3 * dt, nz = w.z + dz / d * 1.3 * dt; if (this.free(nx, nz, 0.3)) { w.x = nx; w.z = nz; } else w.wait = 0.5; w.ch.speed = 1.3; w.ch.set('walk'); w.ch.root.rotation.y = Math.atan2(dx, dz); } }
      w.ch.root.position.set(w.x, this.y0, w.z); w.ch.update(dt);
    }
    this.exit.tick(dt);
    // camera: over the shoulder, pulled in before it would leave the room
    const back = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), maxD = this.kind === 'mall' ? 4.5 : 2.6;
    let dist = maxD; for (let k = 1; k <= 12; k++) { const dd = (k / 12) * maxD; if (!this.free(p.x + back.x * dd, p.z + back.z * dd, 0.12)) { dist = Math.max(0.4, dd - 0.25); break; } }
    const want = new THREE.Vector3(p.x + back.x * dist, Math.min(this.L.h - 0.3, 1.8 + (maxD - dist) * 0.12 + (this.kind === 'mall' ? 0.6 : 0)), p.z + back.z * dist);
    if (this.mode === 'busy') want.set(p.x + 1.6, 1.6, p.z + 1.4);
    want.y += this.y0;
    this.camPos.lerp(want, 1 - Math.pow(0.001, dt)); this.camera.position.copy(this.camPos); this.camera.lookAt(p.x, 1.3 + this.y0, p.z);
  }
  render() { this.game.renderer.render(this.scene, this.camera); }
  destroy() { removeEventListener('pointerdown', this.onDown); removeEventListener('pointerup', this.onUp); removeEventListener('pointermove', this.onMove); this.panel?.remove(); }
}
