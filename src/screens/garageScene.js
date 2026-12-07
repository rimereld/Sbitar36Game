// Your underground garage: every morning starts here. Walk to one of your cars, get in,
// drive it to the exit and you come out in the city with that car.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { makePerson } from '../world/character.js';
import { mergeByMaterial } from '../world/merge.js';
import { makeLiftDoors, makeHingedDoor, makeRollerDoor } from '../world/props.js';
import { availableCars, makeRealCar } from '../world/carModels.js';
import { stepCar, stepWalker, collideCircle, bounce } from '../world/physics.js';
import { makeMarker } from '../world/cityBuild.js';
import { addReflections } from '../world/env.js';
import { avatarById } from '../data/avatars.js';
import { clock } from '../core/career.js';
import { audio } from '../core/audio.js';
import { spinWheels } from '../world/vehicles.js';

const files = import.meta.glob('../garage/*.glb', { eager: true, query: '?url', import: 'default' });
export const garageUrl = Object.values(files)[0] || null;
const BOUNDS = { x0: -23, x1: 22.5, z0: -26.5, z1: 28 };
const PILLARS = [-26, -17.5, -7.5, 2.3, 10.8].flatMap(z => [[-11.6, z], [10.5, z]]);
const EXIT = { x: 0, z: 25.5 };
const LIFT = { x: -5, z: -26.4 }, STAIR = { x: 3.6, z: -26.4 }, SHUTTER_Z = 27.9;

let cached = null;
async function loadGarage() {
  if (cached) return cached.clone(true);
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
  const g = await l.loadAsync(garageUrl);
  g.scene.traverse(o => {
    if (!o.isMesh) return;
    o.receiveShadow = true; o.castShadow = false;
    for (const m of [].concat(o.material)) if (/wet road|concrete/i.test(m.name)) { m.color.setHex(/wet/i.test(m.name) ? 0x3c3e42 : 0x9a9a9a); m.roughness = /wet/i.test(m.name) ? 0.28 : 0.85; m.metalness = 0.1; }
  });
  mergeByMaterial(g.scene, { castShadow: false }); // hundreds of pieces → one mesh per material
  cached = g.scene; return cached.clone(true);
}

export class GarageScene {
  constructor(game, params = {}) { this.game = game; this.from = params.from || null; }
  async mount(root) {
    const g = this.game, sh = g.shift;
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color(0x0b0d10); s.fog = new THREE.Fog(0x0b0d10, 25, 70);
    addReflections(s, g.renderer, 0.5);
    s.add(new THREE.HemisphereLight(0xdfe8ff, 0x303030, 0.8));
    for (const [x, z] of [[-6, -18], [6, -18], [-6, -4], [6, -4], [-6, 10], [6, 10], [0, 22]]) { const pl = new THREE.PointLight(0xfff1dc, 22, 22, 1.6); pl.position.set(x, 3.8, z); s.add(pl); }
    const key = new THREE.DirectionalLight(0xffffff, 0.6); key.position.set(5, 10, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30 }); s.add(key);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 150);
    root.append(g.renderer.domElement);
    root.insertAdjacentHTML('beforeend', `<div class="hud"><div class="hud-tl"><b>${sh.title}</b><span class="hclock">${clock(sh.clock)} · shift at 08:00</span><p class="hobj">Pick a car and drive to the exit</p></div>
      <div class="prompt"></div><div class="toast"></div><div class="keys">WASD move · Shift run · <kbd>E</kbd> get in / out · Space handbrake</div>
      <div class="card intro"><h2>${sh.title}</h2><p>${sh.morning}</p><p class="mut">Your garage. Choose today's car, then head for the exit. Shift starts at 08:00.</p><button class="pri">Let's go</button></div></div>`);
    this.hud = root.querySelector('.hud');
    this.ready = false; this.mode = 'intro';
    if (this.from) { this.hud.querySelector('.intro').remove(); this.mode = 'foot'; } // the day's intro was at home
    const introBtn = this.hud.querySelector('.intro button');
    if (introBtn) introBtn.onclick = () => { audio.unlock(); this.hud.querySelector('.intro').remove(); this.mode = 'foot'; };
    this.resize();
    // level
    s.add(await loadGarage());
    // cars parked in bays
    this.cars = availableCars().map((c, i) => {
      const n = availableCars().length, m = makeRealCar(c.id), x = (i - (n - 1) / 2) * 6.5, z = -12;
      m.group.position.set(x, 0, z); m.group.rotation.y = 0; s.add(m.group);
      return { def: c, mesh: m, st: { x, z, heading: 0, speed: 0 } };
    });
    const av = avatarById(g.career.avatar);
    this.me = makePerson(av.id); s.add(this.me.root);
    // you arrive from the lift or the stairwell on the back wall
    this.liftDoors = makeLiftDoors({ label: 'B1' }); this.liftDoors.group.position.set(LIFT.x, 0, LIFT.z); s.add(this.liftDoors.group);
    this.stairDoor = makeHingedDoor({ color: 0x7c8a8f, sign: 'ESCALIERS' }); this.stairDoor.group.position.set(STAIR.x, 0, STAIR.z); s.add(this.stairDoor.group);
    if (this.from !== 'stairs') { this.liftDoors.set(1); this.arriveT = 2.2; } else { this.stairDoor.set(1); this.arriveT = 1.6; }
    // automatic roller shutter at the exit ramp
    this.shutter = makeRollerDoor({ w: 7, h: 3.6 }); this.shutter.group.position.set(EXIT.x, 0, SHUTTER_Z); this.shutter.group.rotation.y = Math.PI; s.add(this.shutter.group);
    const sx = this.from !== 'stairs' ? LIFT.x : STAIR.x + 0.47;
    this.p = { x: sx, z: -25.2, heading: 0, speed: 0 }; this.yaw = Math.PI; this.camPos = new THREE.Vector3(sx, 2.3, -21.5);
    this.exit = makeMarker(0x5fd8ff); this.exit.position.set(EXIT.x, 0.02, EXIT.z); s.add(this.exit);
    this.ready = true;
  }
  resize() { const r = this.game.renderer; r.setSize(innerWidth, innerHeight); if (this.camera) { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); } }
  prompt(t) { const el = this.hud.querySelector('.prompt'); if (el.textContent !== t) el.textContent = t; el.classList.toggle('on', !!t); }
  keep(o, r) { o.x = Math.max(BOUNDS.x0 + r, Math.min(BOUNDS.x1 - r, o.x)); o.z = Math.max(BOUNDS.z0 + r, Math.min(BOUNDS.z1 - r, o.z)); for (const [x, z] of PILLARS) collideCircle(o, r, { x, z }, 0.55); }
  update(dt) {
    if (!this.ready) return;
    const inp = this.game.input;
    this.exit.tick(dt);
    this.liftDoors.update(dt); this.stairDoor.update(dt, 1);
    if (this.arriveT > 0 && (this.arriveT -= dt) <= 0) { this.liftDoors.set(0); this.stairDoor.set(0); }
    // the shutter rolls up by itself when a car comes towards it, and back down once you're gone
    const car = this.mode === 'car' ? this.drive.st : null, nearExit = car && Math.hypot(car.x - EXIT.x, car.z - EXIT.z) < 15;
    if (nearExit && !this._shut) audio.shutter(3.2); this._shut = nearExit;
    this.shutter.set(nearExit ? 1 : 0);
    if (this.shutter.update(dt) && nearExit && !this.beeped) { this.beeped = true; audio.chime(); }
    if (this.mode === 'foot') {
      const mv = { x: (inp.key('KeyD', 'ArrowRight') ? 1 : 0) - (inp.key('KeyA', 'ArrowLeft') ? 1 : 0), z: (inp.key('KeyS', 'ArrowDown') ? 1 : 0) - (inp.key('KeyW', 'ArrowUp') ? 1 : 0) };
      stepWalker(this.p, mv, this.yaw, dt, inp.key('ShiftLeft', 'ShiftRight'));
      this.keep(this.p, 0.35);
      for (const c of this.cars) collideCircle(this.p, 0.35, c.st, 1.9);
      if (this.p.speed > 0.3) { let d = this.p.heading + Math.PI - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 2.2); }
      this.me.speed = this.p.speed; this.me.set(this.p.speed > 3 ? 'run' : this.p.speed > 0.3 ? 'walk' : 'idle');
      this.me.root.visible = true; this.me.root.position.set(this.p.x, 0, this.p.z); this.me.root.rotation.y = this.p.heading;
      const near = this.cars.find(c => Math.hypot(c.st.x - this.p.x, c.st.z - this.p.z) < 3.3);
      this.prompt(near ? `E · Drive the ${near.def.name}` : '');
      if (near && inp.tapped('KeyE')) { this.drive = near; this.mode = 'car'; this.prompt(''); audio.unlock(); audio.carDoor(); }
    } else if (this.mode === 'car') {
      const c = this.drive, st = c.st;
      stepCar(st, { throttle: inp.key('KeyW', 'ArrowUp'), brake: inp.key('KeyS', 'ArrowDown'), steer: (inp.key('KeyA', 'ArrowLeft') ? 1 : 0) - (inp.key('KeyD', 'ArrowRight') ? 1 : 0), handbrake: inp.key('Space') }, dt, { speed: 0.5 });
      const pre = { x: st.x, z: st.z }; this.keep(st, 1.9); for (const o of this.cars) if (o !== c) collideCircle(st, 1.9, o.st, 1.9); bounce(st, pre);
      audio.setEngine(Math.min(1, Math.abs(st.speed) / 15));
      c.mesh.group.position.set(st.x, 0, st.z); c.mesh.group.rotation.y = st.heading; spinWheels(c.mesh.wheels, st.speed, dt);
      for (const w of c.mesh.steer || []) w.rotation.y = ((inp.key('KeyA', 'ArrowLeft') ? 1 : 0) - (inp.key('KeyD', 'ArrowRight') ? 1 : 0)) * 0.45;
      this.me.root.visible = false;
      if (inp.tapped('KeyE') && Math.abs(st.speed) < 2) { this.mode = 'foot'; audio.setEngine(-1); audio.carDoor(); this.p.x = st.x + Math.cos(st.heading) * 2.2; this.p.z = st.z - Math.sin(st.heading) * 2.2; st.vx = st.vz = 0; }
      if (this.shutter.open < 0.85 && st.z > 23.2 && Math.abs(st.x - EXIT.x) < 4) { st.z = 23.2; st.speed *= -0.2; st.vx = st.vz = 0; }
      if (this.shutter.open >= 0.85 && Math.hypot(st.x - EXIT.x, st.z - EXIT.z) < 3) { this.leave(c.def.id); return; }
      this.prompt(Math.hypot(st.x - EXIT.x, st.z - EXIT.z) < 15 ? (this.shutter.open < 0.85 ? 'The garage door is opening…' : 'Drive out') : '');
    }
    this.me.update(dt);
    // camera
    const k = 1 - Math.pow(0.002, dt), cam = this.camera;
    let pos, look;
    if (this.mode === 'car') { const st = this.drive.st, fx = Math.sin(st.heading), fz = Math.cos(st.heading); pos = new THREE.Vector3(st.x - fx * 7, 2.6, st.z - fz * 7); look = new THREE.Vector3(st.x + fx * 4, 1, st.z + fz * 4); }
    else { pos = new THREE.Vector3(this.p.x + Math.sin(this.yaw) * 4.6, 2.3, this.p.z + Math.cos(this.yaw) * 4.6); look = new THREE.Vector3(this.p.x, 1.4, this.p.z); }
    pos.y = Math.min(pos.y, 3.6);
    this.camPos.lerp(pos, k); cam.position.copy(this.camPos); cam.lookAt(look);
  }
  leave(id) {
    if (this.left) return; this.left = true;
    audio.setEngine(-1);
    this.game.career.car = id; this.game.save();
    this.game.go('city', { inCar: true });
  }
  render() { if (this.ready) this.game.renderer.render(this.scene, this.camera); }
  destroy() { audio.setEngine(-1); }
}
