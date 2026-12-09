// Intro film: a ~50-second action short played in the game engine for everyone at launch. It uses the
// game's own city, cars and 3D doctors, so it looks exactly like the game. Music is the Artlist theme
// (src/intro/theme.mp3, fetched by `npm run art`); every other sound is synthesised.
// Skip with the button, Enter, Space or Esc.
import * as THREE from 'three';
import { getWorld } from './cityScene.js';
import { buildTheatre } from '../world/theatre.js';
import { makePerson, PED_MODELS } from '../world/character.js';
import { makeAmbulance, makeCar, spinWheels } from '../world/vehicles.js';
import { makeRealCar, carById } from '../world/carModels.js';
import { avatarById } from '../data/avatars.js';
import { roadC, blockRect, LANE, SIZE } from '../world/cityGen.js';
import { LANDMARK } from '../world/landmark.js';
import { audio } from '../core/audio.js';

const tracks = import.meta.glob('../intro/*.mp3', { eager: true, query: '?url', import: 'default' });
export const THEME = tracks['../intro/theme.mp3'] || Object.values(tracks)[0];

// shot list: duration (s), caption, name card
const SHOTS = [
  { id: 'open', d: 4.5, line: 'Dar Lbida · 2026' },
  { id: 'aerial', d: 6.5, line: 'Four million people. One old public hospital.' },
  { id: 'ambulance', d: 6, line: 'Every minute, someone needs a doctor.' },
  { id: 'car', d: 5, who: 'hamza' },
  { id: 'cpr', d: 6.5, who: 'nora' },
  { id: 'or1', d: 4, who: 'imane' },
  { id: 'or2', d: 4, who: 'mehdi' },
  { id: 'walk', d: 8, line: 'Four doctors. Thirty-six hours on call.' },
  { id: 'crane', d: 8, line: 'Your shift starts now.', logo: 3.2 }
];
const TOTAL = SHOTS.reduce((a, s) => a + s.d, 0);
const ease = k => k * k * (3 - 2 * k);
const lerp = (a, b, k) => a + (b - a) * k;

export class IntroScene {
  constructor(game) { this.game = game; }
  mount(root) {
    const g = this.game;
    this.W = getWorld(g); // the real city (built once, reused when the day starts)
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2400);
    this.cast = new THREE.Group(); this.W.scene.add(this.cast);
    this.build();
    root.append(g.renderer.domElement);
    root.insertAdjacentHTML('beforeend', `<div class="film">
      <div class="fc-bars"></div><div class="fc-fade"></div>
      <p class="fc-line"></p>
      <div class="fc-name"><small></small><b></b><i></i></div>
      <h1 class="fc-logo">SBITAR<span>36</span><small>Dar Lbida · Casablanca-inspired</small></h1>
      <div class="fc-gate"><h2>SBITAR<span>36</span></h2><button class="fc-play">▶  Play the intro</button><small>Sound on · press any key</small></div>
      <button class="fc-skip">Skip <kbd>Enter</kbd></button>
      <div class="fc-prog"><i></i></div></div>`);
    this.el = root.querySelector('.film'); this.$ = s => this.el.querySelector(s);
    this.t = 0; this.shot = -1; this.started = false; this.done = false; this.beat = 0;
    this.$('.fc-skip').onclick = () => this.finish();
    this.$('.fc-play').onclick = () => this.start();
    this.onKey = e => {
      if (!this.started && !['Escape'].includes(e.code)) { e.preventDefault(); this.start(); return; }
      if (['Enter', 'Space', 'Escape'].includes(e.code)) { e.preventDefault(); this.finish(); }
    };
    addEventListener('keydown', this.onKey);
    this.resize(); this.onResize = () => this.resize(); addEventListener('resize', this.onResize);
    this.cut(0); // aerial frame behind the play button
  }
  /** The cast: four doctors, a victim and a crowd, an ambulance, Hamza's car, and the operating theatre. */
  build() {
    const city = this.W.city, H = city.hospital, E = H.entrance;
    this.E = E; this.H = H;
    this.docs = {};
    for (const id of ['imane', 'hamza', 'nora', 'mehdi']) { const p = makePerson(avatarById(id).id); this.docs[id] = p; this.cast.add(p.root); p.root.visible = false; }
    // roadside collapse in the park block
    const pr = blockRect(2, 2); this.cprAt = { x: pr.x0 + 6, z: (pr.z0 + pr.z1) / 2 };
    this.victim = makePerson(PED_MODELS[0]); this.cast.add(this.victim.root);
    this.crowd = [1, 2, 4].map(i => { const p = makePerson(PED_MODELS[i % PED_MODELS.length]); this.cast.add(p.root); return p; });
    // vehicles
    this.amb = makeAmbulance(); this.cast.add(this.amb.group);
    const real = carById('gtr') || carById('w126');
    this.car = real ? makeRealCar(real.id) : makeCar(avatarById('hamza').car); this.cast.add(this.car.group);
    // operating theatre (its own scene)
    const fc = document.createElement('canvas'); fc.width = 550; fc.height = 500; const c = fc.getContext('2d');
    c.fillStyle = '#2c6e63'; c.fillRect(0, 0, 550, 500); c.fillStyle = '#d9a38a'; c.fillRect(120, 110, 310, 280);
    c.strokeStyle = '#8e1f1f'; c.lineWidth = 7; c.beginPath(); c.moveTo(200, 250); c.quadraticCurveTo(275, 238, 350, 252); c.stroke();
    this.T = buildTheatre(this.game.renderer, fc); try { this.T.drawClock('07:42'); } catch { /* */ }
    this.surg = { imane: makePerson('imane'), mehdi: makePerson('mehdi') };
    this.surg.imane.root.position.set(0.15, 0, -0.9); this.surg.imane.root.rotation.y = 0;
    this.surg.mehdi.root.position.set(0.25, 0, 0.9); this.surg.mehdi.root.rotation.y = Math.PI;
    this.T.scene.add(this.surg.imane.root, this.surg.mehdi.root);
    for (const p of this.T.staff) p.root.visible = false; // keep the frame clean: one surgeon per shot
  }
  /** Height of whatever is under (x, z): street, kerb, park lawn or the hospital forecourt. */
  groundY(x, z) {
    this.ray ||= new THREE.Raycaster(); this.ray.set(new THREE.Vector3(x, 4, z), new THREE.Vector3(0, -1, 0)); this.ray.far = 6;
    const targets = this.W.scene.children.filter(o => o !== this.cast && o.visible && !o.isLight);
    const hit = this.ray.intersectObjects(targets, true).find(h => h.face && h.face.normal.y > 0.5 && h.point.y < 2);
    return hit ? hit.point.y : 0;
  }
  start() {
    if (this.started) return; this.started = true;
    audio.unlock(); audio.music(THEME, 0.9); audio.whoosh(1.2);
    this.$('.fc-gate').classList.add('off');
    this.t = 0; this.shot = -1;
  }
  finish() {
    if (this.done) return; this.done = true;
    audio.stopSiren(); audio.setEngine(-1);
    this.el.classList.add('out');
    setTimeout(() => this.game.go('title'), 650);
  }
  resize() { const r = this.game.renderer; r.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  /** Switch to shot i: reset the actors it uses and show its caption / name card. */
  cut(i) {
    this.shot = i; this.st = 0; const S = SHOTS[i];
    const fade = this.$('.fc-fade'); fade.classList.add('on'); setTimeout(() => fade.classList.remove('on'), 120);
    if (this.started && i > 0) audio.whoosh(0.5);
    const line = this.$('.fc-line'); line.classList.remove('on');
    if (S.line && this.started) setTimeout(() => { line.textContent = S.line; line.classList.add('on'); }, 500);
    const card = this.$('.fc-name'); card.classList.remove('on');
    if (S.who && this.started) { const a = avatarById(S.who); setTimeout(() => { card.querySelector('small').textContent = a.role; card.querySelector('b').textContent = a.name; card.querySelector('i').textContent = a.quote; card.classList.add('on'); }, 400); }
    this.el.classList.remove('logo');
    // who is on screen
    for (const p of Object.values(this.docs)) p.root.visible = false;
    this.victim.root.visible = this.crowd[0].root.visible = this.crowd[1].root.visible = this.crowd[2].root.visible = false;
    this.amb.group.visible = S.id === 'ambulance'; this.car.group.visible = S.id === 'car';
    if (S.id !== 'ambulance') audio.stopSiren();
    if (S.id !== 'car') audio.setEngine(-1);
    const { x: cx, z: cz } = this.cprAt;
    if (S.id === 'cpr') {
      const gy = this.groundY(cx, cz);
      const n = this.docs.nora; n.root.visible = true; n.root.position.set(cx, gy, cz + 0.75); n.root.rotation.y = Math.PI; n.set('cpr');
      this.victim.root.visible = true; this.victim.root.position.set(cx, gy, cz); this.victim.root.rotation.y = Math.PI / 2; this.victim.set('lie');
      this.crowd.forEach((p, k) => { const a = -0.6 + k * 0.9; p.root.visible = true; p.root.position.set(cx - Math.cos(a) * 2.8, gy, cz - Math.sin(a) * 2.8 - 0.4); p.root.rotation.y = Math.atan2(cx - p.root.position.x, cz - p.root.position.z); p.set(k === 1 ? 'talk' : 'idle'); });
    }
    if (S.id === 'walk' || S.id === 'crane') {
      const xs = { imane: -1.95, hamza: -0.65, nora: 0.65, mehdi: 1.95 }; this.walkY = this.groundY(this.E.x, this.E.z + 4);
      for (const [id, p] of Object.entries(this.docs)) { p.root.visible = true; p.root.rotation.y = 0; p.set('walk'); p.speed = 1.3; if (S.id === 'walk') p.root.position.set(this.E.x + xs[id], this.walkY, this.E.z + 1.2); p.root.position.y = this.walkY; }
    }
    if (S.id === 'or1' || S.id === 'or2') for (const p of Object.values(this.surg)) p.set('idle');
  }
  update(dt) {
    if (this.done) return;
    if (this.started) this.t += dt;
    // which shot are we in?
    let acc = 0, i = 0; for (; i < SHOTS.length; i++) { if (this.t < acc + SHOTS[i].d) break; acc += SHOTS[i].d; }
    if (i >= SHOTS.length) return this.finish();
    if (i !== this.shot) this.cut(i);
    const S = SHOTS[i], st = this.t - acc, k = st / S.d; this.st = st;
    this.$('.fc-prog i').style.width = (this.t / TOTAL * 100) + '%';
    if (S.logo && st > S.logo && !this.el.classList.contains('logo')) { this.el.classList.add('logo'); this.$('.fc-line').classList.remove('on'); audio.impact(); }
    if (S.d - st < 1.6) this.$('.fc-name').classList.remove('on');
    const cam = this.camera, E = this.E;
    const W = this.W; let focus = { x: E.x, z: E.z };
    this.inTheatre = S.id === 'or1' || S.id === 'or2';
    if (S.id === 'open' || S.id === 'aerial') {
      // drone shot: in over the bay, past the bridge, towards the city and the hospital
      const kk = S.id === 'open' ? st / (SHOTS[0].d + SHOTS[1].d) : (SHOTS[0].d + st) / (SHOTS[0].d + SHOTS[1].d), e = ease(kk);
      cam.position.set(lerp(LANDMARK.x - 60, E.x + 40, e), lerp(140, 55, e), lerp(LANDMARK.z + 140, E.z + 150, e));
      cam.lookAt(lerp(SIZE / 2, E.x, e), lerp(10, 12, e), lerp(SIZE * 0.6, E.z - 10, e));
      focus = { x: cam.position.x, z: cam.position.z - 120 };
    } else if (S.id === 'ambulance') {
      const x = roadC(3) - LANE, z = roadC(1) - 30 + st * 21, a = this.amb;
      a.group.position.set(x, 0, z); a.group.rotation.y = 0; a.flash(this.t); spinWheels(a.wheels, 21, dt);
      const shake = Math.sin(this.t * 37) * 0.03;
      cam.position.set(x + 5.5 - k * 1.5, 1.3 + shake, z + 15 - k * 3); cam.lookAt(x, 1.5, z);
      audio.setSiren(0.9); focus = { x, z };
    } else if (S.id === 'car') {
      // Hamza's car flat out down the avenue, the camera low at the kerb as it blasts past
      const z = roadC(2) + LANE, x = 0 + st * 32, c = this.car;
      c.group.position.set(x, 0, z); c.group.rotation.y = Math.PI / 2; spinWheels(c.wheels, 32, dt);
      cam.position.set(118, 0.75, z - 3.2); cam.lookAt(x + 3, 0.9, z);
      cam.fov = 50 - 10 * Math.max(0, 1 - Math.abs(x - 118) / 40); cam.updateProjectionMatrix();
      audio.setEngine(Math.max(0, 1 - Math.abs(x - 118) / 90)); focus = { x: 118, z };
    } else if (S.id === 'cpr') {
      const { x: cx, z: cz } = this.cprAt, a = 2.4 - k * 1.1, n = this.docs.nora;
      cam.position.set(cx + Math.cos(a) * 4.2, 1.5 - k * 0.4, cz + Math.sin(a) * 4.2); cam.lookAt(cx, 0.55, cz + 0.3);
      this.beat -= dt; if (this.beat <= 0) { this.beat = 0.55; n.cprPhase = 1; audio.heartbeat(); }
      n.cprPhase *= Math.exp(-dt * 14); n.set('cpr');
      focus = { x: cx, z: cz };
    } else if (this.inTheatre) {
      const T = this.T, who = S.id === 'or1' ? this.surg.imane : this.surg.mehdi, wp = who.root.position;
      const side = S.id === 'or1' ? 1 : -1;   // camera across the table from the surgeon
      this.surg.imane.root.visible = S.id === 'or1'; this.surg.mehdi.root.visible = S.id === 'or2';
      cam.position.set(lerp(-0.45, 0.45, k), 1.62, side * 1.15); cam.lookAt(wp.x, 1.35, wp.z);
      this.beat -= dt; if (this.beat <= 0) { this.beat = 0.72; audio.monitor(900); }
      try { T.drawMonitor({ hr: 84, sp: 98, bp: '118/76', alive: true, S: 1 }, dt); } catch { /* */ }
      for (const p of [...T.staff, ...Object.values(this.surg)]) p.update(dt);
    } else if (S.id === 'walk') {
      // slow-motion hero walk out of the hospital, camera dollying back at knee height
      const z = E.z + 1.2 + st * 0.9;
      for (const p of Object.values(this.docs)) { p.root.position.z = z; }
      const wy = this.walkY || 0; cam.position.set(E.x + Math.sin(st * 0.3) * 0.4, wy + 0.8 + k * 0.35, z + 5.6 - k * 0.9); cam.lookAt(E.x, wy + 1.3, z);
      focus = { x: E.x, z };
    } else if (S.id === 'crane') {
      // crane up the facade: the doctors walk on, the tower and flag fill the frame, logo
      const z0 = E.z + 1.2 + SHOTS[7].d * 0.9, z = z0 + st * 0.9, e = ease(k);
      for (const p of Object.values(this.docs)) p.root.position.z = z;
      const tw = this.H.tower, tx = (tw.x0 + tw.x1) / 2, tz = (tw.z0 + tw.z1) / 2;
      cam.position.set(E.x + lerp(0, 6, e), lerp(1.6, 26, e), lerp(z + 7, E.z + 62, e)); cam.lookAt(lerp(E.x, tx, e), lerp(1.6, 18, e), lerp(z, tz, e));
      focus = { x: E.x, z: E.z };
    }
    if (!this.inTheatre) {
      // the city lives on: traffic, people, lights, the flag and the bridge
      const ct = (W.clockT += dt);
      W.landmark?.userData.tick?.(ct); W.hospitalFx?.tick(ct);
      const obstacles = [];
      if (this.amb.group.visible) obstacles.push({ x: this.amb.group.position.x, z: this.amb.group.position.z });
      if (this.car.group.visible) obstacles.push({ x: this.car.group.position.x, z: this.car.group.position.z });
      W.lights.update(ct); W.traffic.update(dt, obstacles, ct);
      W.peds.update(dt, focus, W.traffic.cars.map(c => ({ x: c.x, z: c.z, v: c.v, r: 4 })), ct);
      W.streamer.update(focus); W.env.follow(focus);
      const slow = S.id === 'walk' || S.id === 'crane' ? 0.7 : 1;
      for (const p of [...Object.values(this.docs), this.victim, ...this.crowd]) if (p.root.visible) p.update(dt * slow);
    }
  }
  render() { this.game.renderer.render(this.inTheatre ? this.T.scene : this.W.scene, this.camera); }
  destroy() {
    removeEventListener('keydown', this.onKey); removeEventListener('resize', this.onResize);
    this.W.scene.remove(this.cast); audio.stopSiren(); audio.setEngine(-1);
    if (this.camera.fov !== 50) { this.camera.fov = 50; }
  }
}
