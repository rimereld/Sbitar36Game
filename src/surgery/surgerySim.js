// Pure surgery rules: no DOM, no canvas. The scene feeds it input each frame and
// reacts to the events it returns (sounds, toasts, results). Unit-tested.
import { resample } from './geometry.js';
import { TOOLS } from './cases.js';

/**
 * @param caseDef  entry from CASES
 * @param mods     { tol, bleed } multipliers from the doctor's perk and story events
 */
export class SurgerySim {
  constructor(caseDef, mods = {}) {
    this.c = caseDef;
    this.tolMul = mods.tol || 1;
    this.bleedMul = mods.bleed || 1;
    this.S = 100; // patient stability 0..100
    this.t = 0;
    this.done = 0;
    this.stepT = 0;
    this.err = 0;
    this.over = false;
    this.win = false;
    this.grab = false;
    this.v = 0;
    this.ox = 0;
    this.oy = 0;
    this.penT = 0;
    this.obj = caseDef.obj ? { x: caseDef.obj[0], y: caseDef.obj[1], dish: false } : null;
    this.steps = caseDef.steps.map(s => ({
      ...s,
      p: 0,
      path: s.path ? resample(s.path()) : null,
      pts: s.pts ? s.pts.map(p => ({ x: p[0], y: p[1], p: 0, ok: false })) : null
    }));
  }

  get step() { return this.steps[this.done]; }

  bleedRate() {
    const st = this.step;
    let b = (this.c.bleed[this.done] || 0) * this.bleedMul;
    if (st && st.type === 'multi') {
      const left = st.pts.filter(p => !p.ok).length;
      b *= 0.25 + (0.75 * left) / st.pts.length;
    }
    return b;
  }

  stars() { return this.win ? (this.S >= 70 ? 3 : this.S >= 40 ? 2 : 1) : 0; }

  /**
   * @param inp { nx, ny, inField, down, pressed, tool } — cursor in normalised field coords
   * @param F   { w, h, U } field size in px and the unit length used for radii
   * @returns array of events: {type:'complete'|'hurt'|'toast'|'seal'|'win'|'lose', msg?}
   */
  update(dt, inp, F) {
    const ev = [];
    if (this.over) return ev;
    this.t += dt; this.stepT += dt; this.penT -= dt;
    const st = this.step;
    const dist = (x, y) => Math.hypot((x - inp.nx) * F.w, (y - inp.ny) * F.h);
    const hurt = (n, msg) => { this.S -= n; this.err++; ev.push({ type: 'hurt', msg }); };
    const complete = () => {
      this.done++; this.stepT = 0; this.grab = false;
      if (this.done >= this.steps.length) { this.over = true; this.win = true; ev.push({ type: 'win' }); }
      else ev.push({ type: 'complete', msg: 'Good. Next: ' + TOOLS[this.step.tool].name });
    };

    if (inp.pressed && inp.inField) {
      if (!inp.tool) ev.push({ type: 'toast', msg: 'Pick an instrument from the tray first' });
      else if (inp.tool !== st.tool) hurt(2, 'Wrong instrument. This step needs the ' + TOOLS[st.tool].name.toLowerCase());
      else if (st.type === 'drag' && !this.obj.dish && dist(this.obj.x, this.obj.y) <= st.r * F.U * 1.4) {
        this.grab = true; this.v = 0; this.ox = this.obj.x - inp.nx; this.oy = this.obj.y - inp.ny;
      }
    }
    const act = inp.down && inp.inField && inp.tool === st.tool;

    if (st.type === 'hold') {
      if (act && dist(...st.at) <= st.r * F.U) st.p += dt; else st.p = Math.max(0, st.p - dt * 0.6);
      if (st.p >= st.dur) complete();
    } else if (st.type === 'multi') {
      for (const p of st.pts) {
        if (p.ok) continue;
        if (act && dist(p.x, p.y) <= st.r * F.U) {
          p.p += dt;
          if (p.p >= st.dur) { p.ok = true; ev.push({ type: 'seal' }); }
        }
      }
      if (st.pts.every(p => p.ok)) complete();
    } else if (st.type === 'trace') {
      if (act) {
        const tol = st.tol * F.U * this.tolMul;
        let md = Infinity;
        for (const p of st.path) { const d = dist(p.x, p.y); if (d < tol) p.v = true; if (d < md) md = d; }
        if (md > tol * 2.6 && this.penT <= 0) {
          this.penT = 0.5;
          st.tool === 'scalpel' ? hurt(4, 'You cut healthy tissue. Stay on the line') : hurt(1.2, 'Off the line. Follow the guide');
        }
      }
      if (st.path.filter(p => p.v).length / st.path.length >= 0.92) complete();
    } else if (st.type === 'drag' && this.grab) {
      if (!inp.down) {
        this.grab = false;
        if (Math.hypot((this.obj.x - st.to[0]) * F.w, (this.obj.y - st.to[1]) * F.h) < F.U * 0.1) {
          this.obj.dish = true; this.obj.x = st.to[0]; this.obj.y = st.to[1]; complete();
        } else ev.push({ type: 'toast', msg: 'Drop it in the metal dish' });
      } else {
        const tx = Math.min(1, Math.max(0, inp.nx + this.ox)), ty = Math.min(1, Math.max(0, inp.ny + this.oy));
        const sp = Math.hypot((tx - this.obj.x) * F.w, (ty - this.obj.y) * F.h) / F.U / Math.max(dt, 1e-3);
        this.v = this.v * 0.8 + sp * 0.2;
        this.obj.x = tx; this.obj.y = ty;
        if (this.v > st.maxV && this.penT <= 0) { this.penT = 0.45; hurt(2, 'Too fast, you are tearing tissue. Slow, steady pull'); }
      }
    }
    if (this.over) return ev;
    this.S -= this.bleedRate() * dt;
    if (this.S <= 0) { this.S = 0; this.over = true; ev.push({ type: 'lose' }); }
    return ev;
  }
}
