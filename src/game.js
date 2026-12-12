// Game: owns the renderer, input, career save and the scene state machine.
//   title → select → city (drive / roadside CPR) → hospital ⇄ surgery → summary → city …
import * as THREE from 'three';
import { Input } from './core/input.js';
import { loadCareer, saveCareer } from './core/save.js';
import { DRIVE_START, surgeryReward, applyEffects, freePlayDay } from './core/career.js';
import { errandsFor } from './data/errands.js';
import { newVitals } from './core/vitals.js';
import { GameHud } from './ui/gameHud.js';
import { Missions, missionFor } from './core/missions.js';
import { grant } from './core/progress.js';
import { generateCity } from './world/cityGen.js';
import { preloadModels, modelKeys } from './world/models.js';
import { preloadCars, availableCars } from './world/carModels.js';
import { DAYS } from './data/story.js';
import { CASES } from './surgery/cases.js';
import { audio } from './core/audio.js';
import { TitleScreen } from './screens/titleScreen.js';
import { IntroScene, THEME } from './screens/introScene.js';
import { SelectScene } from './screens/selectScene.js';
import { CityScene } from './screens/cityScene.js';
import { HospitalScene } from './screens/hospitalScene.js';
import { SurgeryScene } from './screens/surgeryScene.js';
import { SummaryScreen } from './screens/summaryScreen.js';
import { GarageScene, garageUrl } from './screens/garageScene.js';
import { HomeScene } from './screens/homeScene.js';
import { PlaceScene } from './screens/placeScene.js';

const SCENES = { intro: IntroScene, home: HomeScene, place: PlaceScene, garage: GarageScene, title: TitleScreen, select: SelectScene, city: CityScene, hospital: HospitalScene, surgery: SurgeryScene, summary: SummaryScreen };

export class Game {
  constructor(root) {
    this.root = root;
    this.input = new Input();
    this.career = loadCareer();
    this.shift = null;
    this.cache = {};
    this.cityLayout = generateCity(36);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // graphics quality: 2 high (bloom + SMAA), 1 medium (no post, 1x pixels), 0 low (no shadows, 0.75x pixels)
    let saved = null; try { saved = JSON.parse(localStorage.getItem('sbitar36.quality')); } catch (e) { }
    this.quality = { level: saved?.level ?? 2, auto: saved?.auto ?? true };
    this.perf = { t: 0, frames: 0, grace: 4 };
    this.applyQuality(true);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'gl';
    addEventListener('resize', () => this.scene?.resize?.());
    this.hud = new GameHud(this); this.missions = new Missions(this);
  }
  async start() {
    this.input.attach();
    addEventListener('pointerdown', e => { audio.unlock(); if (e.target.closest?.('button, .ph-app, [data-a], .s2-card')) audio.click(); }, true);
    {
      this.root.innerHTML = '<div class="summary"><div class="card"><h2>Loading Dar Lbida…</h2><div class="bar"><i style="width:0"></i></div><p class="note"></p></div></div>';
      await preloadModels((f, k) => { const i = this.root.querySelector('.bar i'); if (i) { i.style.width = Math.round(f * 60) + '%'; this.root.querySelector('.note').textContent = k; } });
    }
    await preloadCars((f, k) => { const i = this.root.querySelector('.bar i'); if (i) { i.style.width = Math.round(60 + f * 40) + '%'; this.root.querySelector('.note').textContent = k; } });
    this.go('intro'); let last = performance.now(); const loop = now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; this.frame(dt, now); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  /** Renderer settings for the current quality level. */
  applyQuality(initial) {
    const L = this.quality.level, R = this.renderer;
    R.setPixelRatio(Math.min(devicePixelRatio || 1, L === 2 ? 1.75 : L === 1 ? 1 : 0.75));
    const sh = L > 0;
    if (R.shadowMap.enabled !== sh || initial) {
      R.shadowMap.enabled = sh;
      this.scene?.scene?.traverse(o => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; });
    }
    try { localStorage.setItem('sbitar36.quality', JSON.stringify(this.quality)); } catch (e) { }
    if (!initial) { this.scene?.resize?.(); this.toast(`Graphics: ${['Low', 'Medium', 'High'][L]}${this.quality.auto ? ' (auto)' : ''} · G to change`); }
  }
  toast(text) {
    let t = document.querySelector('.qtoast'); if (!t) { t = document.createElement('div'); t.className = 'qtoast'; document.body.appendChild(t); }
    t.textContent = text; t.style.opacity = 1; clearTimeout(this._tt); this._tt = setTimeout(() => t.style.opacity = 0, 2600);
  }
  /** Measure real frame rate; drop a level when a scene keeps running under ~38 fps. */
  governor(dt) {
    if (this.input.tapped?.('KeyG')) { this.quality.auto = false; this.quality.level = (this.quality.level + 2) % 3; this.applyQuality(); return; }
    const P = this.perf; if (P.grace > 0) { P.grace -= dt; return; }
    P.t += dt; P.frames++;
    if (P.t < 3) return;
    const fps = P.frames / P.t; P.t = 0; P.frames = 0; this.fps = fps;
    if (this.quality.auto && fps < 38 && this.quality.level > 0) { this.quality.level--; this.applyQuality(); P.grace = 2; }
  }
  frame(dt, now) {
    this.input.update(now);
    this.governor(dt);
    // phone: P toggles it, Esc closes it. While it's open the world is paused (it doubles as the pause menu).
    const mapOpen = this.scene?.map?.isOpen, shopOpen = this.scene?.mode === 'shop';
    if (this.input.tapped('KeyP')) this.hud.togglePhone();
    else if (this.input.tapped('Escape') && this.hud.phoneOpen) this.hud.togglePhone(false);
    else if (this.input.tapped('Escape') && !mapOpen && !shopOpen && this.career && this.shift) this.hud.togglePhone(true);
    const paused = this.hud.phoneOpen || this.hud.$('.gh-overlay').classList.contains('on');
    try { if (!paused) { this.scene?.update(dt, now); this.footsteps(dt); } this.scene?.render(); } catch (e) { console.error(e); }
    this.hud.update(dt);
    this.input.endFrame();
  }
  /** Footsteps for whoever you're walking as, in every scene: pace follows speed, sound follows the floor. */
  footsteps(dt) {
    const s = this.scene, p = s?.p;
    if (!p || !s.me || ['car', 'shop', 'busy', 'intro', 'cpr'].includes(s.mode) || s.lift?.state === 'ride') { this.stepT = 0; return; }
    const v = Math.abs(p.speed || 0); if (v < 0.5) { this.stepT = 0.25; return; }
    this.stepT = (this.stepT || 0) - dt;
    if (this.stepT <= 0) {
      this.stepT = Math.max(0.27, Math.min(0.62, 0.95 / Math.sqrt(v)));
      const surface = s.surface?.() || (this.sceneName === 'city' ? 'street' : 'hard');
      audio.step(surface, v > 3.5);
    }
  }
  go(name, params = {}) {
    this.scene?.destroy();
    audio.setHum(false); audio.stopSiren(); audio.setSkid(0);
    const AMB = { home: 'room', garage: 'garage', city: 'city', hospital: 'hospital', surgery: 'or', place: params.kind === 'mall' ? 'mall' : 'room', select: null, title: null, intro: null, summary: null };
    audio.ambience(AMB[name] ?? null);
    if (name === 'title' || name === 'select') audio.music(THEME, 0.32, { loop: true });
    else if (name !== 'intro') audio.stopMusic(1.5);
    this.root.innerHTML = '';
    this.sceneName = name;
    this.perf.grace = 4; this.perf.t = 0; this.perf.frames = 0; // loading hitches don't count
    this.scene = new SCENES[name](this, params);
    this.scene.mount(this.root);
  }
  save() { if (this.career) saveCareer(this.career); }

  /** Build today's shift from the story (days 1–5) or free play. */
  startDay() {
    const c = this.career, story = DAYS[c.day];
    if (!availableCars().some(x => x.id === c.car) && availableCars().length) c.car = availableCars()[0].id;
    const plan = story ? { missions: story.missions, roadside: story.roadside || null } : freePlayDay(c.day);
    this.shift = {
      day: c.day, story, title: story ? story.title : `Day ${c.day} · Free shift`,
      morning: story ? story.morning : 'Another day at Sbitar 36. The city never stops needing doctors.',
      clock: DRIVE_START, arrival: null, excused: false, dark: !!story?.dark, talked: {},
      roadside: plan.roadside === true ? 'random' : plan.roadside,
      missions: plan.missions.map(m => ({ ...m, result: null })),
      errands: errandsFor(c.day), bought: [], vitals: newVitals()
    };
    this.shift.mission = missionFor(c.day, this.shift);
    c.inv ||= [];
    this.cache.garageOk = !!(garageUrl && availableCars().length);
    this.go('home');
  }
  finishSurgery(index, res) {
    const m = this.shift.missions[index], rw = surgeryReward(CASES[m.caseId].pay, res);
    m.result = { ...res, ...rw };
    applyEffects(this.career, { rep: rw.rep, money: rw.money });
    if (res.win) { const r = grant(this.career, { xp: 40 + 30 * res.stars, knowledge: res.stars }); this.hud.levelToast(`Operation ${'★'.repeat(res.stars)} · +${40 + 30 * res.stars} XP`); if (r.levelUp) this.hud.levelToast(`Level up! Level ${r.level}`); }
    if (this.shift.missions.every(x => x.result)) this.missions.event('patients');
    const b = this.career.best; if (res.stars > (b[m.caseId] || 0)) b[m.caseId] = res.stars;
    this.shift.theatreTime = (this.shift.theatreTime || 0) + 45;
    this.save();
    this.go('hospital', { from: 'theatre', index, result: m.result });
  }
}
