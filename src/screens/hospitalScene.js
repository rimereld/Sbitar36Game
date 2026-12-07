// Inside Sbitar 36: a walkable 3D lobby, waiting area and corridor to Theatre 1.
// Talk to people (E), follow the story, take patients to theatre.
import * as THREE from 'three';
import { Character, LOOKS, randomLook, makePerson } from '../world/character.js';
import { collideBoxes, collideCircle, stepWalker } from '../world/physics.js';
import { canvasTex, signMesh } from '../world/env.js';
import { makeMarker } from '../world/cityBuild.js';
import { CASES } from '../surgery/cases.js';
import { PEOPLE } from '../data/story.js';
import { applyEffects, punctuality, clock } from '../core/career.js';
import { avatarById } from '../data/avatars.js';
import { Dialogue } from '../ui/dialogue.js';
import { audio } from '../core/audio.js';
import { mulberry32 } from '../core/rng.js';

const TIPS = [
  'Wash your hands for at least 20 seconds. It still prevents more infections than any antibiotic.',
  'In Morocco, dial 15 for an ambulance. From a mobile, 112 also works.',
  'Never pull a large object out of a wound in the street. Pad around it and wait for help.',
  'Burns: cool them under running water for 20 minutes. No butter, no toothpaste.',
  'Someone choking who can’t cough or speak? Five firm back blows between the shoulder blades, then abdominal thrusts.'
];
const AMBIENT = ['I’ve been here since the morning prayer… is the doctor coming?', 'My son broke his arm playing football. Again.', 'They say this hospital might close. Where will we go?', 'The nurses here are angels. Strict angels.', 'Is the coffee machine still broken?'];

function wallTex(color) { return canvasTex(256, 256, (c, W, H) => { c.fillStyle = color; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(0,0,0,.04)'; c.fillRect(0, H - 40, W, 40); }); }
const floorTex = canvasTex(256, 256, (c, W) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = (x + y) % 2 ? '#e9efee' : '#dfe8e6'; c.fillRect(x * 64, y * 64, 64, 64); } c.strokeStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, W); c.stroke(); c.beginPath(); c.moveTo(0, i * 64); c.lineTo(W, i * 64); c.stroke(); } }, [10, 10]);
const zellige = canvasTex(128, 128, c => { const cols = ['#1f9e93', '#f4efe6', '#2b5d8a', '#e8c547']; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = cols[(x + y) % 4]; c.fillRect(x * 32, y * 32, 32, 32); c.fillStyle = cols[(x + y + 2) % 4]; c.beginPath(); c.moveTo(x * 32 + 16, y * 32 + 3); c.lineTo(x * 32 + 29, y * 32 + 16); c.lineTo(x * 32 + 16, y * 32 + 29); c.lineTo(x * 32 + 3, y * 32 + 16); c.fill(); } }, [12, 2]);

export class HospitalScene {
  constructor(game, params = {}) { this.game = game; this.params = params; }

  mount(root) {
    const g = this.game, sh = g.shift;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x0d1f24);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
    this.colliders = []; this.npcs = {}; this.ambient = []; this.t = 0;
    this.build(sh.dark);
    root.append(g.renderer.domElement);
    root.insertAdjacentHTML('beforeend', `<div class="hud">
      <div class="hud-tl"><b class="hday">${sh.title}</b><span class="hclock"></span><p class="hobj"></p></div>
      <div class="board"><h4>Today’s patients</h4><ol></ol><p class="money"></p></div>
      <div class="prompt"></div><div class="toast"></div>
      <div class="keys">WASD move · Shift run · <kbd>E</kbd> talk / interact · drag to look</div></div>`);
    this.hud = root.querySelector('.hud');
    this.dlg = new Dialogue(root);
    this.dlg.onSpeaker = who => this.focusSpeaker(who);

    const av = avatarById(g.career.avatar);
    this.me = makePerson(av.id); this.scene.add(this.me.root);
    const fromOR = this.params.from === 'theatre';
    this.p = fromOR ? { x: 8, z: -27, heading: 0, speed: 0 } : { x: 0, z: 8.5, heading: Math.PI, speed: 0 };
    this.yaw = this.p.heading + Math.PI; this.camPos = new THREE.Vector3(this.p.x, 3, this.p.z + 5);
    this.orMarker = makeMarker(0x3dff9a); this.orMarker.position.set(8, 0, -28.2); this.scene.add(this.orMarker);
    this.exitMarker = makeMarker(0x5fd8ff); this.exitMarker.position.set(0, 0, 8.8); this.scene.add(this.exitMarker);
    this.onPointer = e => { if (g.input.cameraOn) return; if (e.type === 'pointerdown' && e.target === g.renderer.domElement) this.drag = e.clientX; if (e.type === 'pointerup') this.drag = null; if (e.type === 'pointermove' && this.drag != null) { this.yaw -= (e.clientX - this.drag) * 0.006; this.drag = e.clientX; } };
    ['pointerdown', 'pointermove', 'pointerup'].forEach(t => addEventListener(t, this.onPointer));
    this.drag = null;
    this.placeNpcs();
    this.resize(); this.renderBoard();
    this.story();
  }

  // ---------- level geometry
  build(dark) {
    const s = this.scene, wallM = new THREE.MeshStandardMaterial({ map: wallTex('#eef3f1'), roughness: 0.9 }), trimM = new THREE.MeshStandardMaterial({ color: 0x1f9e93 });
    const box = (w, h, d, x, y, z, m = wallM, collide = true) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; s.add(b); if (collide) this.colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }); return b; };
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 50), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.35, metalness: 0.05 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -10); floor.receiveShadow = true; s.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(40, 50), new THREE.MeshStandardMaterial({ color: 0xf6f8f8 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 4.2, -10); s.add(ceil);
    // lobby walls (x -15..15, z -10..10) with entrance gap at front and corridor gap at back (x 6..10)
    box(0.3, 4.2, 20, -15, 2.1, 0); box(0.3, 4.2, 20, 15, 2.1, 0);
    box(12, 4.2, 0.3, -9, 2.1, 10); box(12, 4.2, 0.3, 9, 2.1, 10);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(6, 4.2, 0.1), new THREE.MeshStandardMaterial({ color: 0x9fe6df, transparent: true, opacity: 0.35, emissive: 0xffb27a, emissiveIntensity: dark ? 0.1 : 0.5 })); glass.position.set(0, 2.1, 10); s.add(glass);
    box(21, 4.2, 0.3, -4.5, 2.1, -10); box(5, 4.2, 0.3, 12.5, 2.1, -10);
    const zel = new THREE.Mesh(new THREE.PlaneGeometry(20, 1.6), new THREE.MeshStandardMaterial({ map: zellige })); zel.position.set(-4.5, 0.8, -9.84); s.add(zel);
    const zel2 = zel.clone(); zel2.rotation.y = Math.PI / 2; zel2.position.set(-14.84, 0.8, 0); s.add(zel2);
    // corridor (x 6..10, z -30..-10)
    box(0.3, 4.2, 20, 6, 2.1, -20); box(0.3, 4.2, 20, 10, 2.1, -20); box(4.3, 4.2, 0.3, 8, 2.1, -30.2);
    const orDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 0.12), new THREE.MeshStandardMaterial({ color: 0x9fd6cf, roughness: 0.3 })); orDoor.position.set(8, 1.3, -30); s.add(orDoor);
    const orSign = signMesh('BLOC OPÉRATOIRE', { w: 3.4, h: 0.6, bg: '#1f9e93', sub: null, font: '800 120px Rubik, Arial' }); orSign.position.set(8, 3.2, -29.98); s.add(orSign);
    this.orLight = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ color: 0x3dff9a, emissive: 0x3dff9a, emissiveIntensity: 2 })); this.orLight.position.set(9.6, 2.9, -29.9); s.add(this.orLight);
    for (let z = -12; z > -30; z -= 4) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 3.6), trimM); st.position.set(6.18, 1, z - 2); s.add(st); const st2 = st.clone(); st2.position.x = 9.82; s.add(st2); }
    // corridor props: gurney + wheelchair-ish chair
    const gur = new THREE.Group(); const top = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 2), new THREE.MeshStandardMaterial({ color: 0xe8eef0 })); top.position.y = 0.9; gur.add(top);
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 1.9), new THREE.MeshStandardMaterial({ color: 0x7fb6e0 })); sheet.position.y = 0.99; gur.add(sheet);
    for (const [x, z] of [[-0.35, -0.9], [0.35, -0.9], [-0.35, 0.9], [0.35, 0.9]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9), new THREE.MeshStandardMaterial({ color: 0x888888 })); l.position.set(x, 0.45, z); gur.add(l); }
    gur.position.set(9.2, 0, -18); s.add(gur); this.colliders.push({ x0: 8.8, x1: 9.6, z0: -19, z1: -17 });
    // reception desk
    const desk = box(7, 1.1, 1.2, -6, 0.55, -2, new THREE.MeshStandardMaterial({ color: 0xf4efe6 }));
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 1.4), new THREE.MeshStandardMaterial({ color: 0x8a6a48 })); deskTop.position.set(-6, 1.14, -2); s.add(deskTop); void desk;
    const recep = signMesh('ACCUEIL · الاستقبال', { w: 5, h: 0.8, bg: '#2b5d8a', font: '700 120px Rubik, Arial' }); recep.position.set(-6, 3.3, -9.82); s.add(recep);
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.05), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0x1f9e93, emissiveIntensity: 0.6 })); monitor.position.set(-5, 1.45, -2.2); s.add(monitor);
    // waiting chairs
    const chairM = new THREE.MeshStandardMaterial({ color: 0x1f9e93 }), legM = new THREE.MeshStandardMaterial({ color: 0x777777 });
    this.seats = [];
    for (let r = 0; r < 2; r++) for (let k = 0; k < 5; k++) {
      const x = 4 + k * 1.6, z = 1 + r * 3.5, ch = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.8), chairM); seat.position.y = 0.48; ch.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.1), chairM); back.position.set(0, 0.85, -0.38); ch.add(back);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 0.06), legM); leg.position.y = 0.22; ch.add(leg);
      ch.position.set(x, 0, z); ch.rotation.y = 0; s.add(ch); this.seats.push({ x, z: z + 0.15 });
    }
    this.colliders.push({ x0: 3.4, x1: 11.6, z0: 0.5, z1: 1.6 }, { x0: 3.4, x1: 11.6, z0: 4, z1: 5.1 });
    // plants
    for (const [x, z] of [[-13.5, 8.5], [13.5, 8.5], [-13.5, -8.5], [4.5, -8.6]]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0xb5643c })); pot.position.set(x, 0.3, z); s.add(pot);
      for (let k = 0; k < 7; k++) { const lf = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.4, 4), new THREE.MeshStandardMaterial({ color: 0x3f7a35 })); lf.position.set(x, 1.2, z); lf.rotation.set(0.5, (k / 7) * Math.PI * 2, 0, 'YXZ'); s.add(lf); }
      this.colliders.push({ x0: x - 0.4, x1: x + 0.4, z0: z - 0.4, z1: z + 0.4 });
    }
    // windows with sunset light on the left wall
    for (const z of [-5, 0, 5]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), new THREE.MeshStandardMaterial({ color: 0xffc89a, emissive: dark ? 0x221a14 : 0xffb27a, emissiveIntensity: 0.9 })); w.rotation.y = Math.PI / 2; w.position.set(-14.8, 2.4, z); s.add(w); }
    // lights
    s.add(new THREE.HemisphereLight(0xffffff, 0xb8c8c4, dark ? 0.35 : 1.2));
    const key = new THREE.DirectionalLight(dark ? 0xffd2a0 : 0xfff3e2, dark ? 0.6 : 1.4); key.position.set(-10, 12, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -20, right: 20, top: 25, bottom: -25 }); s.add(key);
    const panelM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: dark ? 0.15 : 1 });
    for (const [x, z] of [[-8, -4], [0, -4], [8, -4], [-8, 4], [0, 4], [8, 4], [8, -14], [8, -20], [8, -26]]) {
      const pn = new THREE.Mesh(new THREE.BoxGeometry(2, 0.05, 0.6), panelM); pn.position.set(x, 4.17, z); s.add(pn);
      if (!dark || (x === 8 && z < -10)) { const pl = new THREE.PointLight(0xfff6ea, dark ? 6 : 10, 14); pl.position.set(x, 3.8, z); s.add(pl); }
    }
    if (dark) { this.flicker = new THREE.PointLight(0xffa860, 8, 18); this.flicker.position.set(-6, 3, 0); s.add(this.flicker); }
  }

  // ---------- people
  addNpc(key, look, x, z, rot, state = 'idle') {
    const ch = typeof look === 'string' ? makePerson(look) : new Character(look); ch.root.position.set(x, 0, z); ch.root.rotation.y = rot; ch.set(state); this.scene.add(ch.root);
    const n = { key, ch, x, z, rot, base: state, r: 0.45 }; if (key) this.npcs[key] = n; return n;
  }
  placeNpcs() {
    const sh = this.game.shift, fl = this.game.career.flags, rng = mulberry32(sh.day * 7);
    this.addNpc('khadija', 'khadija', -6, -3.3, 0);
    const chief = this.addNpc('chief', 'chief', -2.5, -4.5, 0.4);
    chief.patrol = [[-2.5, -4.5], [8, -12], [8, -6], [-2, 3]]; chief.pi = 0;
    for (const m of sh.missions) if (m.family && !m.result) {
      const seat = this.seats[2]; const n = this.addNpc(m.family, PEOPLE[m.family].look, seat.x, seat.z + 1.4, Math.PI, 'idle');
      if (m.family === 'reda') n.pace = { x0: 3.5, x1: 11 }; // Reda paces nervously
    }
    if (sh.day === 4 && fl.savedAbdellah) this.addNpc('abdellah', 'abdellah', -13, 2, Math.PI / 2, 'idle');
    if (sh.day === 5) this.addNpc('inspector', 'inspector', 7, -9, Math.PI, 'idle');
    // waiting patients and a cleaner
    [0, 4, 6, 8].forEach((si, k) => { const s2 = this.seats[si]; const n = this.addNpc(null, randomLook(rng), s2.x, s2.z, Math.PI, 'sit'); n.line = AMBIENT[k % AMBIENT.length]; n.seated = true; this.ambient.push(n); });
    const cleaner = this.addNpc(null, { ...randomLook(rng), top: 0x5b8bd6, pants: 0x5b8bd6 }, -10, 6, 0, 'walk'); cleaner.patrol = [[-10, 6], [-10, -6], [-2, -6], [-2, 6]]; cleaner.pi = 0; cleaner.line = 'Careful, the floor is wet! Ah, doctor, sorry. Go, go.'; this.ambient.push(cleaner);
  }

  async focusSpeaker(who) {
    this.speaker = who;
    for (const n of Object.values(this.npcs)) { n.ch.talking = n.key === who; if (n.key === who) { n.ch.set('talk'); n.ch.root.rotation.y = Math.atan2(this.p.x - n.x, this.p.z - n.z); } else if (n.ch.state === 'talk') n.ch.set(n.base); }
    this.me.talking = who === 'you';
  }

  // ---------- story flow
  async story() {
    const g = this.game, sh = g.shift, c = g.career, day = sh.story;
    const fx = f => applyEffects(c, f);
    if (!sh.arrivedDialog) {
      sh.arrivedDialog = true;
      const pun = punctuality(sh.arrival, sh.excused); applyEffects(c, { rep: pun.rep }); sh.late = pun.late;
      if (pun.late) this.toast(sh.excused ? `Late by ${pun.late} min, but you stopped for an emergency. Excused.` : `Late by ${pun.late} min. Reputation ${pun.rep}.`, 4200);
      else this.toast('On time. Reputation +2', 2600);
      const lines = day ? day.arrive({ late: pun.late && !sh.excused, flags: c.flags, rep: c.rep }) : [{ who: 'khadija', text: `Sbah lkhir, doctor. ${sh.missions.length} patients today. ${sh.missions.some(m => m.comp) ? 'One has a complication; read the board carefully.' : 'Nothing unusual.'}` }];
      await this.dlg.play(lines, fx);
      g.missions.event('chief');
    }
    const res = this.params.result;
    if (res) {
      const m = sh.missions[this.params.index];
      if (m.family && res.win) await this.dlg.play([{ who: m.family, text: m.family === 'reda' ? 'The nurse says Salma is awake! Thank you, doctor!' : 'They say he’s going to be fine… Thank you. Thank you.' }], fx);
      else this.toast(res.win ? `${m.patient.name} is stable. +${res.money} MAD` : `You lost ${m.patient.name}. Reputation ${res.rep}.`, 3600);
    }
    if (sh.missions.every(m => m.result) && !sh.doneDialog) {
      sh.doneDialog = true;
      if (day?.done) await this.dlg.play(day.done({ flags: c.flags, rep: c.rep }), fx);
      if (sh.day === 5) c.ending = c.rep >= 65 ? 'saved' : 'review';
      g.save();
    }
    this.renderBoard();
  }

  nextMission() { return this.game.shift.missions.findIndex(m => !m.result); }

  renderBoard() {
    const sh = this.game.shift, c = this.game.career;
    this.hud.querySelector('.board ol').innerHTML = sh.missions.map(m => {
      const cs = CASES[m.caseId], st = m.result ? (m.result.win ? '★'.repeat(m.result.stars) + '☆'.repeat(3 - m.result.stars) : 'Lost') : 'Waiting';
      return `<li class="${m.result ? (m.result.win ? 'ok' : 'bad') : ''}"><b>${m.patient.name}, ${m.patient.age}</b> · ${cs.name} <em>${cs.lvl}</em><span>${m.patient.story}</span>${m.comp ? `<span class="comp">${m.comp.label}</span>` : ''}<i>${st}</i></li>`;
    }).join('');
    this.hud.querySelector('.money').textContent = `${c.money} MAD · reputation ${c.rep}`;
  }

  objective() {
    const sh = this.game.shift, i = this.nextMission();
    if (i < 0) return 'Shift complete. Leave through the main entrance to go home';
    const m = sh.missions[i];
    if (m.gate && !sh.talked[m.gate]) return `Talk to ${PEOPLE[m.gate].name} in the waiting area`;
    return `Go to Theatre 1 (end of the corridor) to operate on ${m.patient.name}`;
  }

  toast(t, ms = 2600) { const el = this.hud.querySelector('.toast'); el.textContent = t; el.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => el.classList.remove('on'), ms); }
  prompt(t) { const el = this.hud.querySelector('.prompt'); if (el.textContent !== t) el.textContent = t; el.classList.toggle('on', !!t); }
  resize() { const r = this.game.renderer; r.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }

  async talkTo(n) {
    const g = this.game, sh = g.shift, c = g.career, day = sh.story, fx = f => applyEffects(c, f);
    this.busyTalk = true;
    if (n.key) {
      const scripted = day?.talks?.[n.key];
      if (scripted && !sh.talked[n.key]) { sh.talked[n.key] = true; await this.dlg.play(scripted({ flags: c.flags }), fx); }
      else if (n.key === 'khadija') await this.dlg.play([{ who: 'khadija', text: this.nextMission() >= 0 ? this.objective() + '. And a tip: ' + TIPS[Math.floor(Math.random() * TIPS.length)] : 'You’re done for today, doctor. Go home and rest.' }], fx);
      else if (n.key === 'chief') await this.dlg.play([{ who: 'chief', text: c.rep >= 65 ? 'The numbers are improving. Keep this up and the inspector will have nothing to write.' : 'Reputation is everything this week. Don’t give the ministry excuses.' }], fx);
      else if (n.key === 'inspector') await this.dlg.play([{ who: 'inspector', text: 'Please, continue as if I were not here. I am only taking notes.' }], fx);
      else await this.dlg.play([{ who: n.key, text: 'Thank you for everything, doctor.' }], fx);
    } else if (n.line) {
      this.dlg.onSpeaker = null; n.ch.talking = true; if (!n.seated) n.ch.set('talk');
      await this.dlg.say({ who: 'bystander', text: n.line });
      n.ch.talking = false; if (!n.seated) n.ch.set('walk');
      this.dlg.onSpeaker = who => this.focusSpeaker(who);
    }
    this.renderBoard(); this.busyTalk = false;
  }

  update(dt) {
    const g = this.game, inp = g.input, sh = g.shift;
    this.t += dt;
    this.hud.querySelector('.hclock').textContent = clock(sh.arrival + this.t / 2 + (sh.theatreTime || 0));
    const busy = this.dlg.active || this.busyTalk;
    if (!busy) {
      const mv = { x: (inp.key('KeyD', 'ArrowRight') ? 1 : 0) - (inp.key('KeyA', 'ArrowLeft') ? 1 : 0), z: (inp.key('KeyS', 'ArrowDown') ? 1 : 0) - (inp.key('KeyW', 'ArrowUp') ? 1 : 0) };
      stepWalker(this.p, mv, this.yaw, dt, inp.key('ShiftLeft', 'ShiftRight'));
      collideBoxes(this.p, 0.35, this.colliders);
      for (const n of [...Object.values(this.npcs), ...this.ambient]) collideCircle(this.p, 0.35, n.ch.root.position, 0.4);
      this.p.x = Math.max(-14.6, Math.min(14.6, this.p.x)); this.p.z = Math.max(-29.6, Math.min(9.6, this.p.z));
      if (this.p.speed > 0.3 && this.drag == null) { let d = this.p.heading + Math.PI - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 2.2); }
      this.me.speed = this.p.speed; this.me.set(this.p.speed > 3 ? 'run' : this.p.speed > 0.3 ? 'walk' : 'idle');
      this.interact(inp);
    } else { this.me.set(this.me.talking ? 'talk' : 'idle'); this.prompt(''); }
    this.me.root.position.set(this.p.x, 0, this.p.z); this.me.root.rotation.y = this.p.heading;
    this.me.update(dt);
    // NPC behaviour
    for (const n of [...Object.values(this.npcs), ...this.ambient]) {
      const ch = n.ch;
      if (!busy || (n.key !== this.speaker)) {
        if (n.patrol && !(busy && n.key === this.speaker)) {
          const [tx, tz] = n.patrol[n.pi], dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz);
          if (d < 0.2) n.pi = (n.pi + 1) % n.patrol.length; else { const sp = 1.2; n.x += (dx / d) * sp * dt; n.z += (dz / d) * sp * dt; ch.root.rotation.y = Math.atan2(dx, dz); ch.speed = sp; if (ch.state !== 'talk') ch.set('walk'); }
        } else if (n.pace) {
          n.dir = n.dir || 1; n.x += n.dir * 1.3 * dt; if (n.x > n.pace.x1 || n.x < n.pace.x0) n.dir *= -1;
          ch.root.rotation.y = n.dir > 0 ? Math.PI / 2 : -Math.PI / 2; ch.speed = 1.3; if (ch.state !== 'talk') ch.set('walk');
        }
      }
      if (busy && n.key && n.key === this.speaker) { ch.root.rotation.y = Math.atan2(this.p.x - n.x, this.p.z - n.z); }
      ch.root.position.set(n.x, 0, n.z); ch.update(dt);
    }
    if (this.flicker) this.flicker.intensity = 7 + Math.sin(this.t * 23) * 1.5 + (Math.random() < 0.02 ? -5 : 0);
    const i = this.nextMission(), gated = i >= 0 && sh.missions[i].gate && !sh.talked[sh.missions[i].gate];
    this.orMarker.visible = i >= 0 && !gated; this.exitMarker.visible = true;
    this.orMarker.tick(dt); this.exitMarker.tick(dt);
    if (this.objective() !== this.lastObj) { this.lastObj = this.objective(); this.hud.querySelector('.hobj').textContent = this.lastObj; }
    this.updateCamera(dt);
  }

  interact(inp) {
    const sh = this.game.shift, p = this.p;
    let best = null, bd = 2.2;
    for (const n of [...Object.values(this.npcs), ...this.ambient]) { const d = Math.hypot(n.x - p.x, n.z - p.z); if (d < bd) { bd = d; best = n; } }
    const i = this.nextMission(), gated = i >= 0 && sh.missions[i].gate && !sh.talked[sh.missions[i].gate];
    const dOR = Math.hypot(p.x - 8, p.z + 28.2), dExit = Math.hypot(p.x, p.z - 8.8);
    if (best) {
      const nm = best.key ? PEOPLE[best.key].name.split(',')[0] : 'patient';
      this.prompt(`E · Talk to ${nm}`); if (inp.tapped('KeyE')) this.talkTo(best);
    } else if (dOR < 2.4 && i >= 0) {
      if (gated) { this.prompt(`Talk to ${PEOPLE[sh.missions[i].gate].name} first`); }
      else { this.prompt(`E · Scrub in and operate on ${sh.missions[i].patient.name}`); if (inp.tapped('KeyE')) this.game.go('surgery', { index: i }); }
    } else if (dExit < 2.4) { this.prompt(i < 0 ? 'E · Shift done. Head back out into the city' : 'E · Leave (patients are still waiting)'); if (inp.tapped('KeyE')) this.game.go('city', { resume: 'hospital' }); }
    else this.prompt('');
  }

  updateCamera(dt) {
    const k = 1 - Math.pow(0.002, dt), cam = this.camera, p = this.p;
    let pos, look;
    const sp = this.speaker && this.npcs[this.speaker];
    if (this.dlg.active && sp) {
      const mx = (p.x + sp.x) / 2, mz = (p.z + sp.z) / 2, dx = sp.x - p.x, dz = sp.z - p.z, L = Math.hypot(dx, dz) || 1;
      pos = new THREE.Vector3(mx - (dz / L) * 3.2 + (dx / L) * -1.2, 1.9, mz + (dx / L) * 3.2 + (dz / L) * -1.2);
      look = new THREE.Vector3(sp.x, 1.5, sp.z);
    } else {
      const d = p.z < -10 ? 3.6 : 4.4;
      pos = new THREE.Vector3(p.x + Math.sin(this.yaw) * d, 2.3, p.z + Math.cos(this.yaw) * d); look = new THREE.Vector3(p.x, 1.45, p.z);
    }
    pos.x = Math.max(-14.5, Math.min(14.5, pos.x)); pos.z = Math.max(-29.5, Math.min(9.7, pos.z)); if (p.z < -10.5) pos.x = Math.max(6.4, Math.min(9.6, pos.x));
    this.camPos.lerp(pos, k); cam.position.copy(this.camPos); cam.lookAt(look);
  }

  render() { this.game.renderer.render(this.scene, this.camera); }
  destroy() { ['pointerdown', 'pointermove', 'pointerup'].forEach(t => removeEventListener(t, this.onPointer)); this.dlg.destroy(); }
}
