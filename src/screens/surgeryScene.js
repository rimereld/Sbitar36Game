// Theatre 1: the webcam surgery minigame. SurgerySim = rules, SurgeryRenderer = drawing.
import { CASES, TOOLS, TOOL_KEYS } from '../surgery/cases.js';
import { SurgerySim } from '../surgery/surgerySim.js';
import { SurgeryRenderer } from '../surgery/surgeryRender.js';
import { avatarById } from '../data/avatars.js';
import { audio } from '../core/audio.js';
import { bg } from '../core/art.js';
import * as THREE from 'three';
import { buildTheatre, FIELD } from '../world/theatre.js';
import { clock } from '../core/career.js';

export class SurgeryScene {
  constructor(game, params) { this.game = game; this.index = params.index; }

  mount(root) {
    const g = this.game, m = g.shift.missions[this.index], cs = CASES[m.caseId], av = avatarById(g.career.avatar);
    this.m = m; this.cs = cs;
    this.sim = new SurgerySim(cs, { tol: av.mods.tol || 1, bleed: (av.mods.bleed || 1) * (m.comp?.bleed || 1) });
    root.innerHTML = `<div class="or" style="${bg('or-backdrop', 'linear-gradient(180deg,#8fb3d6,#4f7fae 60%,#3a6890)')}">
      <main class="or-stage"><canvas class="or-ui"></canvas><div class="toast"></div></main>
      <aside class="or-side">
        <div class="brand"><b>Theatre 1</b><span>${m.patient.name}, ${m.patient.age} · ${cs.name}</span></div>
        <section class="mon"><canvas class="ecg"></canvas>
          <div class="vit"><div><small>Heart rate</small><b class="hr">--</b></div><div><small>Blood pressure</small><b class="bp">--</b></div><div><small>SpO₂ %</small><b class="sp">--</b></div></div>
          <div class="bar"><i></i></div><div class="meta"><span>Patient stability</span><span>Time <b class="tm">0:00</b> · Mistakes <b class="er">0</b></span></div></section>
        ${m.comp ? `<p class="comp">${m.comp.label}</p>` : ''}
        <section><h3>Procedure</h3><ol class="steps"></ol></section>
        <section class="learn"><h3>Learn</h3><p></p></section>
        ${g.input.cameraOn ? '' : '<button class="cam">Use webcam hand tracking</button>'}
      </aside></div>`;
    this.cv = root.querySelector('.or-ui'); this.ctx = this.cv.getContext('2d');
    // 3D theatre: the field is an offscreen canvas used as a texture on the patient
    this.fc = document.createElement('canvas'); this.fc.width = 1100; this.fc.height = 1000;
    { const fx = this.fc.getContext('2d'); fx.setTransform(2, 0, 0, 2, 0, 0); this.FR = new SurgeryRenderer(fx); this.FR.layoutField(550, 500); }
    this.T = buildTheatre(g.renderer, this.fc);
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.05, 40);
    this.camFrom = new THREE.Vector3(2.7, 2.3, 2.6); this.camTo = new THREE.Vector3(0.12, 1.98, 0.5); this.look = new THREE.Vector3(0.1, FIELD.y, -0.02); this.camT = 0;
    root.querySelector('.or-stage').prepend(g.renderer.domElement);
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.ecg = root.querySelector('.ecg'); this.ex = this.ecg.getContext('2d');
    this.R = new SurgeryRenderer(this.ctx); this.root = root;
    this.FR.parts = this.R.parts; // blood particles live in field space
    this.tool = null; this.hover = -1; this.dwell = 0; this.flash = 0; this.vT = 0; this.ePh = 0; this.eAcc = 0; this.eB = []; this.hr = 72; this.sp = 99;
    const camBtn = root.querySelector('.cam');
    if (camBtn) camBtn.onclick = async () => { camBtn.textContent = 'Starting camera…'; try { await g.input.enableCamera(t => camBtn.textContent = t); camBtn.remove(); } catch (e) { camBtn.textContent = e.message || 'Camera unavailable'; } };
    this.onKey = e => { if (/^Digit[0-9]$/.test(e.code)) this.select((+e.code.slice(5) + 9) % 10); };
    addEventListener('keydown', this.onKey);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.cv); this.ro.observe(this.ecg);
    this.resize(); this.steps();
    this.toast('Take the ' + TOOLS[this.sim.step.tool].name.toLowerCase() + ' from the tray');
  }
  resize() {
    const d = Math.min(devicePixelRatio || 1, 2), r = this.cv.getBoundingClientRect();
    this.cv.width = r.width * d; this.cv.height = r.height * d; this.ctx.setTransform(d, 0, 0, d, 0, 0); this.R.layout(r.width, r.height);
    this.game.renderer.setSize(r.width, r.height); this.camera.aspect = r.width / Math.max(1, r.height); this.camera.updateProjectionMatrix();
    const e = this.ecg.getBoundingClientRect(); this.EW = e.width; this.EH = e.height; this.ecg.width = e.width * d; this.ecg.height = e.height * d; this.ex.setTransform(d, 0, 0, d, 0, 0);
  }
  select(i) { if (i >= 0 && TOOL_KEYS[i] !== this.tool) { this.tool = TOOL_KEYS[i]; this.dwell = 0; audio.tick(); } }
  toast(t, bad) { const el = this.root.querySelector('.toast'); el.textContent = t; el.className = 'toast on' + (bad ? ' bad' : ''); clearTimeout(this.tt); this.tt = setTimeout(() => el.className = 'toast', 2200); }
  steps() {
    const s = this.sim;
    this.root.querySelector('.steps').innerHTML = s.steps.map((st, i) => `<li class="${i < s.done ? 'done' : i === s.done ? 'cur' : ''}"><b>${TOOLS[st.tool].name}</b>${st.text}</li>`).join('');
    this.root.querySelector('.learn p').textContent = s.step ? s.step.fact : 'Procedure complete.';
  }

  update(dt) {
    const g = this.game, inp = g.input, s = this.sim, R = this.R;
    const r = this.cv.getBoundingClientRect(), cx = inp.pointer.x - r.left, cy = inp.pointer.y - r.top;
    const slot = inp.pointer.has ? R.slotAt(cx, cy) : -1;
    if (slot !== this.hover) { this.hover = slot; this.dwell = 0; }
    const pressed = inp.pressed && !inp.consumed;
    if (slot >= 0) { if (pressed) this.select(slot); else if (inp.cameraOn && this.tool !== TOOL_KEYS[slot]) { this.dwell += dt; if (this.dwell >= 0.8) this.select(slot); } }
    // where the pointer touches the patient: raycast onto the 3D field plane
    this.camT = Math.min(1, this.camT + dt / 2.4); const e = this.camT * this.camT * (3 - 2 * this.camT);
    this.camera.position.lerpVectors(this.camFrom, this.camTo, e); this.camera.position.x += Math.sin(performance.now() / 2600) * 0.008; this.camera.lookAt(this.look);
    let nx = -1, ny = -1, hit = null;
    if (inp.pointer.has && slot < 0 && this.camT > 0.6) {
      this.ndc.set((cx / r.width) * 2 - 1, -(cy / r.height) * 2 + 1); this.ray.setFromCamera(this.ndc, this.camera);
      hit = this.ray.intersectObject(this.T.field)[0];
      if (hit) { nx = hit.uv.x; ny = 1 - hit.uv.y; }
    }
    const FF = this.FR.F, inField = !!hit;
    this.fcur = { x: nx * FF.w, y: ny * FF.h, has: inField, down: inp.pointer.down };
    if (!s.over) {
      const ev = s.update(dt, { nx, ny, inField, down: inp.pointer.down, pressed: pressed && slot < 0, tool: this.tool }, FF);
      for (const e of ev) {
        if (e.type === 'hurt') { this.flash = 0.5; audio.buzz(); this.toast(e.msg, true); }
        if (e.type === 'toast') this.toast(e.msg, true);
        if (e.type === 'seal') audio.tone(240, 0.16, 0.04, 'sawtooth');
        if (e.type === 'complete') { audio.chime(); this.toast(e.msg); this.steps(); }
        if (e.type === 'win') { audio.chime(); this.steps(); setTimeout(() => this.finish(), 700); }
        if (e.type === 'lose') { audio.tone(880, 1.6, 0.05); setTimeout(() => this.finish(), 900); }
      }
      if (s.S < 35 && !this.warned) { this.warned = true; this.toast('Patient is crashing. Work faster!', true); }
      this.FR.spawnBlood(s, dt);
    }
    this.flash = Math.max(0, this.flash - dt * 1.5);
    this.vT -= dt; if (this.vT <= 0) { this.vT = 0.25; this.vitals(); }
    this.drawEcg(dt);
    const now = performance.now() / 1000, ui = { tool: this.tool, hover: this.hover, dwell: inp.cameraOn ? this.dwell : 0, cursor: { x: cx, y: cy, down: inp.pointer.down, has: inp.pointer.has }, fcur: this.fcur, showRing: !inp.cameraOn, flash: this.flash, dark: g.shift.dark };
    this.FR.renderField(s, ui, now); this.T.fieldTex.needsUpdate = true;
    R.renderOverlay(s, ui, now);
    this.T.drawMonitor({ hr: this.hr, sp: this.sp, bp: this.root.querySelector('.bp').textContent, alive: s.S > 0, S: s.S }, dt);
    this.clkT = (this.clkT || 0) - dt; if (this.clkT <= 0) { this.clkT = 1; this.T.drawClock(clock(g.shift.clock)); }
    for (const p of this.T.staff) p.update(dt);
  }
  vitals() {
    const s = this.sim, k = 100 - s.S, q = this.root;
    this.hr = s.S > 0 ? Math.round(72 + k * 0.85 + (Math.random() - 0.5) * 2) : 0; this.sp = Math.max(70, Math.round(99 - k * 0.17));
    q.querySelector('.hr').textContent = this.hr; q.querySelector('.bp').textContent = s.S > 0 ? `${Math.round(120 - k * 0.75)}/${Math.round(80 - k * 0.42)}` : '0/0'; q.querySelector('.sp').textContent = s.S > 0 ? this.sp : '--';
    const bar = q.querySelector('.bar i'); bar.style.width = Math.max(0, s.S) + '%'; bar.style.background = s.S > 60 ? '#3dff9a' : s.S > 35 ? '#ffc145' : '#ff4757';
    q.querySelector('.tm').textContent = `${Math.floor(s.t / 60)}:${String(Math.floor(s.t % 60)).padStart(2, '0')}`; q.querySelector('.er').textContent = s.err;
  }
  drawEcg(dt) {
    const alive = this.sim.S > 0, x = this.ex, W = this.EW, H = this.EH;
    this.eAcc += dt * 110; let n = Math.floor(this.eAcc); this.eAcc -= n;
    const gs = (p, c, w, a) => a * Math.exp(-(((p - c) / w) ** 2)), wave = p => gs(p, 0.18, 0.04, 0.12) + gs(p, 0.3, 0.012, -0.12) + gs(p, 0.33, 0.014, 1) + gs(p, 0.36, 0.014, -0.28) + gs(p, 0.6, 0.06, 0.28);
    while (n-- > 0) { if (alive) { this.ePh += this.hr / 60 / 110; if (this.ePh >= 1) { this.ePh -= 1; if (!this.sim.over) audio.tone(440 + (this.sp - 80) * 20, 0.07, 0.045); } } this.eB.push(alive ? wave(this.ePh) : 0); }
    if (this.eB.length > W) this.eB.splice(0, this.eB.length - Math.floor(W));
    x.clearRect(0, 0, W, H); x.strokeStyle = alive ? '#3dff9a' : '#ff4757'; x.lineWidth = 2; x.beginPath(); const o = W - this.eB.length;
    this.eB.forEach((v, i) => { const y = H * 0.62 - v * H * 0.48; i ? x.lineTo(o + i, y) : x.moveTo(o + i, y); }); x.stroke();
  }
  finish() {
    if (this.done) return; this.done = true;
    const s = this.sim;
    this.game.finishSurgery(this.index, { win: s.win, stars: s.stars(), err: s.err, time: s.t, S: Math.round(s.S) });
  }
  render() { this.game.renderer.render(this.T.scene, this.camera); }
  destroy() { removeEventListener('keydown', this.onKey); this.ro.disconnect(); }
}
