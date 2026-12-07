// Character select: the four doctors stand in 3D, idle-animating; the chosen one waves.
import * as THREE from 'three';
import { art } from '../core/art.js';
import { makePerson } from '../world/character.js';
import { AVATARS } from '../data/avatars.js';
import { newCareer } from '../core/career.js';
import { audio } from '../core/audio.js';
import { availableCars, makeRealCar } from '../world/carModels.js';
import { addReflections } from '../world/env.js';

export class SelectScene {
  constructor(game) { this.game = game; this.sel = 0; }
  mount(root) {
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color(0x0b2e2c);
    const bgUrl = art('select-bg'); // staff changing room at dawn (AI art) behind the doctors
    if (bgUrl) new THREE.TextureLoader().load(bgUrl, t => { t.colorSpace = THREE.SRGBColorSpace; s.background = t; s.backgroundIntensity = 0.55; s.backgroundBlurriness = 0.05; });
    s.add(new THREE.HemisphereLight(0xffffff, 0x2b7c83, 1.3));
    const key = new THREE.DirectionalLight(0xffe2c0, 2.2); key.position.set(3, 6, 6); key.castShadow = true; s.add(key);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshStandardMaterial({ color: 0x15191c, roughness: 0.28, metalness: 0.2 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
    this.chars = AVATARS.map((a, i) => { const c = makePerson(a.id); c.root.position.set((i - 1.5) * 1.5, 0, 0); s.add(c.root); return c; });
    this.spot = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 32), new THREE.MeshBasicMaterial({ color: 0xffc145, transparent: true, opacity: 0.85 })); this.spot.rotation.x = -Math.PI / 2; this.spot.position.y = 0.01; s.add(this.spot);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100); this.camera.position.set(0, 2.3, 8.2); this.camera.lookAt(0, 1.0, -1);
    addReflections(s, this.game.renderer, 0.6);
    this.cars = availableCars(); this.carSel = 0;
    this.showCar = () => { if (this.carObj) s.remove(this.carObj.group); if (!this.cars.length) return; this.carObj = makeRealCar(this.cars[this.carSel].id); this.carObj.group.position.set(0, 0, -4.2); s.add(this.carObj.group); };
    this.showCar();
    root.append(this.game.renderer.domElement);
    const STAT = [['precision', 'Precision'], ['driving', 'Driving'], ['composure', 'Composure'], ['renown', 'Reputation']];
    root.insertAdjacentHTML('beforeend', `<div class="s2">
      <header class="s2-head"><span class="s2-kick">New career · Sbitar 36</span><h1>Choose your doctor</h1></header>
      <div class="s2-docs">${AVATARS.map((a, i) => `<button class="s2-doc" data-i="${i}">${art(a.art) ? `<img src="${art(a.art)}" alt="">` : '<i></i>'}<div><b>${a.name}</b><small>${a.role}</small></div><kbd>${i + 1}</kbd></button>`).join('')}</div>
      <aside class="s2-info"><span class="s2-kick">Profile</span><h2 class="s2-name"></h2><p class="s2-role"></p><blockquote class="s2-quote"></blockquote>
        <div class="s2-stats">${STAT.map(([k, n]) => `<div><span>${n}</span><i><b data-s="${k}"></b></i></div>`).join('')}</div><p class="s2-perk"></p></aside>
      ${this.cars.length ? `<div class="s2-car"><span class="s2-kick">Your car</span><div class="s2-carrow"><button class="s2-arr" data-d="-1" aria-label="Previous car">‹</button><div class="s2-carinfo"><b></b><small></small>
        <div class="s2-cbars"><div><span>Speed</span><i><b data-c="speed"></b></i></div><div><span>Comfort</span><i><b data-c="comfort"></b></i></div></div></div><button class="s2-arr" data-d="1" aria-label="Next car">›</button></div>
        <div class="s2-dots">${this.cars.map((c, i) => `<i data-c="${i}"></i>`).join('')}</div></div>` : ''}
      <button class="s2-go go"><span>Begin career</span><em>Enter ↵</em></button></div>`);
    root.querySelectorAll('.s2-doc').forEach(b => b.onclick = () => { this.sel = +b.dataset.i; audio.tick(); this.mark(); });
    root.querySelectorAll('.s2-arr').forEach(b => b.onclick = () => { this.carSel = (this.carSel + +b.dataset.d + this.cars.length) % this.cars.length; audio.tick(); this.showCar(); this.mark(); });
    root.querySelectorAll('.s2-dots i').forEach(d => d.onclick = () => { this.carSel = +d.dataset.c; audio.tick(); this.showCar(); this.mark(); });
    this.begin = () => { this.game.career = newCareer(AVATARS[this.sel]); if (this.cars.length) this.game.career.car = this.cars[this.carSel].id; this.game.save(); this.game.startDay(); };
    root.querySelector('.go').onclick = () => this.begin();
    this.root = root; this.mark(); this.resize();
  }
  mark() {
    const R = this.root, a = AVATARS[this.sel];
    R.querySelectorAll('.s2-doc').forEach((b, i) => b.classList.toggle('on', i === this.sel));
    R.querySelector('.s2-name').textContent = a.name; R.querySelector('.s2-role').textContent = a.role; R.querySelector('.s2-quote').textContent = a.quote;
    R.querySelector('.s2-perk').innerHTML = `<b>Perk</b> ${a.perk}`;
    R.querySelectorAll('[data-s]').forEach(b => b.style.width = (a.stats?.[b.dataset.s] || 50) + '%');
    const info = R.querySelector('.s2-info'); info.classList.remove('in'); void info.offsetWidth; info.classList.add('in');
    if (this.cars.length) {
      const c = this.cars[this.carSel];
      R.querySelector('.s2-carinfo b').textContent = c.name; R.querySelector('.s2-carinfo small').textContent = c.mods.speed > 1 ? `Top speed +${Math.round((c.mods.speed - 1) * 100)}%` : 'Classic luxury saloon';
      R.querySelector('[data-c=speed]').style.width = Math.min(100, 45 + (c.mods.speed - 1) * 170) + '%'; R.querySelector('[data-c=comfort]').style.width = (c.mods.speed > 1.2 ? 40 : c.mods.speed > 1 ? 60 : 95) + '%';
      R.querySelectorAll('.s2-dots i').forEach((d, i) => d.classList.toggle('on', i === this.carSel));
    }
    this.chars.forEach((c, i) => c.set(i === this.sel ? 'wave' : 'idle'));
  }
  resize() { const r = this.game.renderer; r.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  update(dt) {
    if (this.carObj) this.carObj.group.rotation.y += dt * 0.25;
    const tx = (this.sel - 1.5) * 1.5; this.spot.position.x += (tx - this.spot.position.x) * Math.min(1, dt * 10);
    this.chars.forEach((c, i) => { const target = i === this.sel ? Math.sin(performance.now() / 1500) * 0.4 : 0; c.root.rotation.y += (target - c.root.rotation.y) * Math.min(1, dt * 4); c.update(dt); });
    const k = this.game.input; if (k.tapped('ArrowRight', 'ArrowDown')) { this.sel = (this.sel + 1) % 4; audio.tick(); this.mark(); } if (k.tapped('ArrowLeft', 'ArrowUp')) { this.sel = (this.sel + 3) % 4; audio.tick(); this.mark(); }
    for (let i = 0; i < 4; i++) if (k.tapped('Digit' + (i + 1))) { this.sel = i; audio.tick(); this.mark(); }
    if (k.tapped('Enter')) this.begin();
  }
  render() { this.game.renderer.render(this.scene, this.camera); }
  destroy() {}
}
