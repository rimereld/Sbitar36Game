// Canvas renderer for the operating field. Reads SurgerySim state, never mutates it.
import { lerp } from './geometry.js';
import { TOOLS, TOOL_KEYS, DISH, NAV, ASIS, MB, AN, DN, I1, I2, AB } from './cases.js';
import { art } from '../core/art.js';

// Photoreal surgical fields (AI-generated, Artlist · Nano Banana 2). Each case swaps photos as the
// operation progresses; tools, blood, guides and stitches are still drawn on top.
const IMG = {};
function photo(name) {
  const u = art(name); if (!u) return null;
  if (!IMG[name]) { IMG[name] = new Image(); IMG[name].src = u; }
  return IMG[name].complete && IMG[name].naturalWidth ? IMG[name] : null;
}
/** Where each photo sits on the field: cover-fit, then shift (fraction of the field) and zoom. */
// Measured on the generated photos so their wound / navel / incision land on the case's landmarks.
const APPX = { dx: -0.145, dy: -0.028, z: 1.3 };
export const CALIB = { 'field-arm': { dx: 0.02, dy: -0.01, z: 1.05 }, 'field-shard': { dx: 0.03, dy: 0.0, z: 1 }, 'field-shard-open': { dx: 0.0, dy: 0.04, z: 1 }, 'field-appx': APPX, 'field-appx-open': APPX, 'field-appx-done': APPX };
const moved = (sim, home) => sim.obj && (sim.obj.dish || Math.hypot(sim.obj.x - home[0], sim.obj.y - home[1]) > 0.03);
export function photoFor(sim) {
  const id = sim.c.id, d = sim.done;
  if (id === 'arm') return 'field-arm';
  if (id === 'shard') return d >= 2 || moved(sim, sim.c.obj) ? 'field-shard-open' : 'field-shard';
  if (id === 'appx') return d < 3 || d >= 7 ? 'field-appx' : moved(sim, sim.c.obj) ? 'field-appx-done' : 'field-appx-open';
  return null;
}

export class SurgeryRenderer {
  constructor(ctx) { this.ctx = ctx; this.F = { x: 0, y: 0, w: 1, h: 1, U: 1 }; this.W = 1; this.H = 1; this.TRAY = 90; this.parts = []; }

  layout(W, H) {
    this.W = W; this.H = H;
    this.TRAY = Math.max(72, Math.min(100, H * 0.16));
    const ah = H - this.TRAY - 20, aw = W - 20, fw = Math.min(aw, ah * 1.5), fh = Math.min(ah, fw / 1.1);
    this.F = { x: (W - fw) / 2, y: 10 + (ah - fh) / 2, w: fw, h: fh, U: Math.min(fw, fh) };
  }
  P(x, y) { const F = this.F; return [F.x + x * F.w, F.y + y * F.h]; }

  // ---- primitives
  rr(x, y, w, h, r) { const c = this.ctx; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
  ell(x, y, rx, ry, a = 0) { const c = this.ctx; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), a, 0, Math.PI * 2); c.fill(); }
  ring(x, y, r) { const c = this.ctx; c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2); c.stroke(); }
  line(a, b, d, e) { const c = this.ctx; c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }
  label(t, x, y, al = 'center') {
    const c = this.ctx; c.font = '500 13px Rubik,sans-serif'; c.textAlign = al; c.lineWidth = 3;
    c.strokeStyle = 'rgba(255,235,220,.55)'; c.strokeText(t, x, y); c.fillStyle = 'rgba(45,20,12,.9)'; c.fillText(t, x, y);
  }
  shade(h, a) { const n = parseInt(h.slice(1), 16), f = v => Math.max(0, Math.min(255, v + a)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }

  drawTool(k, x, y, s, a = -0.6) {
    const c = this.ctx; c.save(); c.translate(x, y); c.rotate(a); c.scale(s / 40, s / 40); c.lineCap = 'round'; c.lineJoin = 'round';
    const st = (col, w) => { c.strokeStyle = col; c.lineWidth = w; };
    const L = (...a) => this.line(...a), R = (...a) => this.ring(...a), E = (...a) => this.ell(...a);
    switch (k) {
      case 'gauze': c.fillStyle = '#f5f5ef'; this.rr(-14, -14, 28, 28, 4); c.fill(); st('#cfcfbf', 1.5); for (let i = -7; i <= 7; i += 7) { L(i, -14, i, 14); L(-14, i, 14, i); } break;
      case 'swab': st('#e9dcc0', 3); L(-14, 16, 6, -8); c.fillStyle = '#a0522d'; E(9, -12, 6, 8, 0.7); break;
      case 'scalpel': c.fillStyle = '#546e7a'; this.rr(-3.5, 0, 7, 20, 2); c.fill(); c.fillStyle = '#e6edf0'; c.beginPath(); c.moveTo(-3.5, 0); c.lineTo(3.5, 0); c.lineTo(3, -10); c.quadraticCurveTo(0, -20, -3.5, -18); c.closePath(); c.fill(); break;
      case 'forceps': st('#b8c6cc', 3); L(-4, 18, -0.8, -18); L(4, 18, 0.8, -18); L(-4, 18, 4, 18); break;
      case 'cautery': c.fillStyle = '#ffc145'; this.rr(-4, -5, 8, 24, 3); c.fill(); st('#cfd8dc', 2); L(0, -5, 0, -17); c.fillStyle = 'rgba(255,150,50,.7)'; E(0, -18, 3, 3); break;
      case 'clamp': st('#9fb1b9', 2.5); R(-6, 14, 4); R(6, 14, 4); L(-4, 10, 1.5, -17); L(4, 10, -1.5, -17); break;
      case 'scissors': st('#d5dee2', 2.5); R(-6, 14, 5); R(6, 14, 5); L(-4, 9, 4, -17); L(4, 9, -4, -17); break;
      case 'retractor': st('#b8c6cc', 4); L(0, 18, 0, -12); L(0, -12, -10, -12); L(-10, -12, -10, -4); break;
      case 'suture': st('#d5dee2', 2.5); c.beginPath(); c.arc(0, -2, 11, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); st('#4fc3f7', 1.8); c.beginPath(); c.moveTo(-11, -4); c.quadraticCurveTo(-14, 12, 6, 17); c.stroke(); break;
      case 'bandage': c.fillStyle = '#fff3e0'; E(-4, 4, 11, 11); c.fillStyle = '#e2cfb3'; E(-4, 4, 4, 4); c.fillStyle = '#fff3e0'; this.rr(-4, -7, 22, 8, 2); c.fill(); break;
    }
    c.restore();
  }

  trayRect(i) { const pad = 8, w = (this.W - pad * 2) / TOOL_KEYS.length; return { x: pad + i * w + 3, y: this.H - this.TRAY + 6, w: w - 6, h: this.TRAY - 14 }; }
  slotAt(x, y) {
    if (y < this.H - this.TRAY || y > this.H) return -1;
    for (let i = 0; i < TOOL_KEYS.length; i++) { const r = this.trayRect(i); if (x >= r.x && x <= r.x + r.w) return i; }
    return -1;
  }

  // ---- case art
  bruise(x, y, r) { const [a, b] = this.P(x, y), U = this.F.U, g = this.ctx.createRadialGradient(a, b, 0, a, b, r * U); g.addColorStop(0, 'rgba(110,30,70,.28)'); g.addColorStop(1, 'rgba(110,30,70,0)'); this.ctx.fillStyle = g; this.ell(a, b, r * U, r * U * 0.8); }
  drawShard(x, y, s = 1) {
    const c = this.ctx, [cx, cy] = this.P(x, y), k = this.F.U * s, pts = [[-0.02, -0.1], [0.035, -0.075], [0.02, 0.035], [-0.026, 0.022]];
    c.fillStyle = 'rgba(185,232,255,.78)'; c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 1.5; c.beginPath();
    pts.forEach((p, i) => { const X = cx + p[0] * k, Y = cy + p[1] * k; i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); c.fill(); c.stroke();
    this.line(cx - 0.008 * k, cy - 0.07 * k, cx + 0.012 * k, cy + 0.01 * k);
  }
  drawAppendix(x, y, s = 1) {
    const c = this.ctx, F = this.F, U = F.U, [cx, cy] = this.P(x, y), dx = DN[0] * F.w, dy = DN[1] * F.h, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, h = 0.06 * U * s;
    const b = [cx - ux * h, cy - uy * h], t = [cx + ux * h, cy + uy * h], m = [cx - uy * h * 0.5, cy + ux * h * 0.5];
    c.lineCap = 'round'; c.beginPath(); c.moveTo(...b); c.quadraticCurveTo(...m, ...t);
    c.strokeStyle = '#7d2533'; c.lineWidth = U * 0.034 * s; c.stroke(); c.strokeStyle = '#d9707a'; c.lineWidth = U * 0.024 * s; c.stroke();
    c.fillStyle = '#c0392b'; this.ell(t[0], t[1], U * 0.02 * s, U * 0.02 * s);
  }
  drawCase(sim, ph = false) {
    const c = this.ctx, d = sim.done, U = this.F.U, F = this.F, P = (...a) => this.P(...a);
    if (ph) return this.drawCaseOverPhoto(sim);
    if (sim.c.id === 'arm') {
      this.bruise(0.5, 0.49, 0.2);
      const jag = []; for (let i = 0; i <= 14; i++) { const t = i / 14; jag.push([lerp(0.33, 0.67, t), lerp(0.52, 0.46, t) + (i % 2 ? 0.009 : -0.006) * (i % 3 ? 1 : 0.5)]); }
      c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); jag.forEach((p, i) => { const [x, y] = P(...p); i ? c.lineTo(x, y) : c.moveTo(x, y); });
      if (d < 3) { c.strokeStyle = '#4d0a12'; c.lineWidth = U * 0.03; c.stroke(); c.strokeStyle = '#b3202e'; c.lineWidth = U * 0.012; c.stroke(); }
      else { c.strokeStyle = '#a4505d'; c.lineWidth = U * 0.007; c.stroke(); }
    } else if (sim.c.id === 'shard') {
      const [wx, wy] = P(0.5, 0.52); this.bruise(0.5, 0.52, 0.18);
      c.fillStyle = '#5e0d18'; this.ell(wx, wy, U * (d >= 4 ? 0.035 : 0.05), U * (d >= 4 ? 0.006 : 0.022));
      if (d < 4) { c.fillStyle = '#a3192a'; this.ell(wx, wy, U * 0.034, U * 0.011); }
      sim.obj.dish ? this.drawShard(DISH[0], DISH[1], 0.6) : this.drawShard(sim.obj.x, sim.obj.y);
    } else if (sim.c.id === 'appx') {
      const [nx, ny] = P(...NAV), [ax, ay] = P(...ASIS);
      c.fillStyle = 'rgba(90,45,30,.45)'; this.ell(nx, ny, U * 0.026, U * 0.017); c.fillStyle = 'rgba(55,25,15,.65)'; this.ell(nx, ny + 1, U * 0.012, U * 0.006); this.label('navel', nx, ny + U * 0.055);
      c.fillStyle = 'rgba(255,255,255,.14)'; this.ell(ax, ay, U * 0.05, U * 0.024, -0.6); this.label('hip bone (ASIS)', ax, ay + U * 0.06);
      if (d <= 1) {
        c.setLineDash([5, 6]); c.strokeStyle = 'rgba(60,30,20,.5)'; c.lineWidth = 1.5; this.line(nx, ny, ax, ay); c.setLineDash([]);
        const [mx, my] = P(...MB); c.fillStyle = '#ffc145'; this.ell(mx, my, 5, 5); this.label("McBurney's point", mx + U * 0.09, my - U * 0.02, 'left');
      }
      if (d >= 2) {
        const [a1, b1] = P(...I1), [a2, b2] = P(...I2), cx = (a1 + a2) / 2, cy = (b1 + b2) / 2, ang = Math.atan2(b2 - b1, a2 - a1), hl = Math.hypot(a2 - a1, b2 - b1) / 2;
        const w = d >= 7 ? U * 0.005 : d >= 3 ? U * 0.075 : U * 0.018;
        c.save(); c.translate(cx, cy); c.rotate(ang); c.fillStyle = '#5c0f1a'; this.ell(0, 0, hl, w + 3); c.fillStyle = '#b94a5a'; this.ell(0, 0, hl * 0.95, w);
        if (d >= 3 && d < 7) {
          c.beginPath(); c.ellipse(0, 0, hl * 0.95, w, 0, 0, Math.PI * 2); c.clip(); c.strokeStyle = 'rgba(255,200,200,.3)'; c.lineWidth = U * 0.014;
          for (let i = -3; i <= 3; i++) { c.beginPath(); c.arc(i * hl * 0.3, w * 0.2, w * 0.7, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
        }
        c.restore();
        const perp = Math.atan2(AN[1] * F.h, AN[0] * F.w);
        if (d >= 3 && d < 7) [[0.075, Math.PI / 2], [-0.075, -Math.PI / 2]].forEach(([s, a]) => { const [x, y] = P(MB[0] + AN[0] * s, MB[1] + AN[1] * s); this.drawTool('retractor', x, y, 34, perp + a); });
        if (d >= 3 && d < 7 && !sim.obj.dish) this.drawAppendix(sim.obj.x, sim.obj.y);
        if (d >= 5 && d < 7) { const [x, y] = P(...AB); c.fillStyle = '#8c3040'; this.ell(x, y, U * 0.013, U * 0.013); }
        if (d >= 4 && d < 7) { const [x, y] = P(...AB); this.drawTool('clamp', x, y, 34, perp + Math.PI / 2); }
      }
      if (sim.obj.dish) this.drawAppendix(DISH[0], DISH[1], 0.55);
    }
  }

  /** With a photo underneath, draw only what moves or changes: the loose shard or appendix, clamps, the closed incision. */
  drawCaseOverPhoto(sim) {
    const d = sim.done, F = this.F, id = sim.c.id;
    if (id === 'shard' && moved(sim, sim.c.obj)) sim.obj.dish ? this.drawShard(DISH[0], DISH[1], 0.6) : this.drawShard(sim.obj.x, sim.obj.y);
    if (id === 'appx') {
      if (d <= 1) {
        const [mx, my] = this.P(...MB), c = this.ctx; c.fillStyle = '#ffc145'; this.ell(mx, my, 5, 5); this.label("McBurney's point", mx + F.U * 0.03, my - F.U * 0.02, 'left');
      }
      if (d === 2) { const [a1, b1] = this.P(...I1), [a2, b2] = this.P(...I2), c = this.ctx; c.lineCap = 'round'; c.strokeStyle = '#5c0f1a'; c.lineWidth = F.U * 0.02; this.line(a1, b1, a2, b2); c.strokeStyle = '#b94a5a'; c.lineWidth = F.U * 0.01; this.line(a1, b1, a2, b2); }
      const perp = Math.atan2(AN[1] * F.h, AN[0] * F.w);
      if (d >= 4 && d < 6) { const [x, y] = this.P(...AB); this.drawTool('clamp', x, y, 34, perp + Math.PI / 2); }
      if (d >= 3 && moved(sim, sim.c.obj)) sim.obj.dish ? this.drawAppendix(DISH[0], DISH[1], 0.55) : this.drawAppendix(sim.obj.x, sim.obj.y);
      if (d >= 7) { const [a1, b1] = this.P(...I1), [a2, b2] = this.P(...I2), c = this.ctx; c.strokeStyle = 'rgba(120,40,50,.8)'; c.lineWidth = F.U * 0.005; this.line(a1, b1, a2, b2); }
    }
  }
  /** Draw the case photo filling the field (rounded), or return false when there is none yet. */
  drawPhoto(sim) {
    const name = photoFor(sim), im = name && photo(name); if (!im) return false;
    const c = this.ctx, F = this.F, k = CALIB[name] || { dx: 0, dy: 0, z: 1 };
    const sc = Math.max(F.w / im.naturalWidth, F.h / im.naturalHeight) * k.z, w = im.naturalWidth * sc, h = im.naturalHeight * sc;
    c.save(); if (this.TRAY) { this.rr(F.x, F.y, F.w, F.h, 18); c.clip(); }
    c.fillStyle = '#1f8f86'; c.fillRect(F.x, F.y, F.w, F.h);
    c.drawImage(im, F.x + (F.w - w) / 2 + k.dx * F.w, F.y + (F.h - h) / 2 + k.dy * F.h, w, h);
    // surgical lamp: bright centre, falling off to the edges
    const g = c.createRadialGradient(F.x + F.w / 2, F.y + F.h * 0.45, F.U * 0.2, F.x + F.w / 2, F.y + F.h / 2, F.U * 0.85); g.addColorStop(0, 'rgba(255,250,235,0)'); g.addColorStop(1, 'rgba(0,10,15,.45)'); c.fillStyle = g; c.fillRect(F.x, F.y, F.w, F.h);
    c.restore(); return true;
  }

  paint(s, full) {
    const c = this.ctx, U = this.F.U;
    const sty = { iodine: ['rgba(140,60,15,.38)', U * 0.09], cut: ['#7a0d18', U * 0.01], suture: ['#1565c0', 2.4], bandage: ['rgba(255,250,240,.97)', U * 0.15], snip: ['rgba(255,255,255,.7)', 2] }[s.paint];
    const pts = s.path; c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = sty[0]; c.lineWidth = sty[1]; c.beginPath();
    for (let i = 1; i < pts.length; i++) if (full || (pts[i].v && pts[i - 1].v)) { const [a, b] = this.P(pts[i - 1].x, pts[i - 1].y), [d, e] = this.P(pts[i].x, pts[i].y); c.moveTo(a, b); c.lineTo(d, e); }
    c.stroke(); c.restore();
  }

  drawGuide(sim, t) {
    const s = sim.step; if (!s) return;
    const c = this.ctx, U = this.F.U, pu = 0.5 + 0.5 * Math.sin(t * 5);
    c.save(); c.lineCap = 'round';
    const target = (x, y, r, p, col) => {
      c.setLineDash([6, 6]); c.strokeStyle = `rgba(255,255,255,${0.45 + 0.4 * pu})`; c.lineWidth = 2; this.ring(x, y, r); c.setLineDash([]);
      if (p > 0) { c.strokeStyle = col; c.lineWidth = 5; c.beginPath(); c.arc(x, y, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p)); c.stroke(); }
    };
    if (s.type === 'hold') { const [x, y] = this.P(...s.at); target(x, y, s.r * U, s.p / s.dur, '#3dff9a'); }
    if (s.type === 'multi') s.pts.forEach(p => { if (!p.ok) { const [x, y] = this.P(p.x, p.y); target(x, y, s.r * U, p.p / s.dur, '#ffc145'); } });
    if (s.type === 'trace') {
      c.setLineDash([7, 7]); c.strokeStyle = `rgba(255,255,255,${0.55 + 0.3 * pu})`; c.lineWidth = 2; c.beginPath();
      s.path.forEach((p, i) => { const [x, y] = this.P(p.x, p.y); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); c.setLineDash([]);
      const [x0, y0] = this.P(s.path[0].x, s.path[0].y); c.fillStyle = '#3dff9a'; this.ell(x0, y0, 5, 5);
    }
    if (s.type === 'drag') {
      const [dx, dy] = this.P(...s.to); c.setLineDash([6, 6]); c.strokeStyle = `rgba(61,255,154,${sim.grab ? 0.9 : 0.5})`; c.lineWidth = 2; this.ring(dx, dy, U * 0.1);
      if (!sim.grab) { const [x, y] = this.P(sim.obj.x, sim.obj.y); c.strokeStyle = `rgba(255,255,255,${0.45 + 0.4 * pu})`; this.ring(x, y, s.r * U); this.line(x, y, dx, dy); }
      c.setLineDash([]);
    }
    c.restore();
  }

  spawnBlood(sim, dt) {
    const b = sim.bleedRate(), U = this.F.U;
    for (const p of sim.c.bleedPts(sim)) if (Math.random() < b * 5 * dt) {
      const [x, y] = this.P(p[0], p[1]);
      this.parts.push({ x: x + (Math.random() - 0.5) * U * 0.04, y: y + (Math.random() - 0.5) * U * 0.02, vx: (Math.random() - 0.5) * U * 0.06, vy: U * (0.02 + Math.random() * 0.05), l: 1, r: 1.5 + Math.random() * 3 });
    }
    for (const q of this.parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy *= 0.97; q.l -= dt * 0.1; }
    this.parts = this.parts.filter(q => q.l > 0).slice(-600);
  }

  /** For the 3D theatre: the field fills this whole (offscreen) canvas and is used as a texture. */
  layoutField(W, H) { this.W = W; this.H = H; this.TRAY = 0; this.F = { x: 0, y: 0, w: W, h: H, U: Math.min(W, H) }; }
  /** Operating field only: photo/skin, paint, blood, guides, and where the held tool touches. ui.fcur = {x,y,has,down} in canvas px. */
  renderField(sim, ui, t) {
    const c = this.ctx, { W, H, F } = this, U = F.U;
    c.clearRect(0, 0, W, H);
    const [x0, y0] = this.P(0.04, 0.06), [x1, y1] = this.P(0.82, 0.94), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const ph = this.drawPhoto(sim);
    if (!ph) {
      c.fillStyle = '#2e8b6e'; c.fillRect(0, 0, W, H);
      const sg = c.createRadialGradient(mx, my * 0.95, 10, mx, my, (x1 - x0) * 0.75); sg.addColorStop(0, this.shade(sim.c.skin, 22)); sg.addColorStop(1, this.shade(sim.c.skin, -26));
      c.fillStyle = sg; this.rr(x0, y0, x1 - x0, y1 - y0, 14); c.fill();
    }
    const [dx, dy] = this.P(...DISH), dr = U * 0.075; c.fillStyle = '#8ea3ab'; this.ell(dx, dy + 3, dr * 1.3, dr * 0.85); c.fillStyle = '#d5e1e6'; this.ell(dx, dy, dr * 1.2, dr * 0.75); c.fillStyle = '#b6c6cc'; this.ell(dx, dy + 2, dr * 0.95, dr * 0.52);
    sim.steps.forEach((s, i) => { if (s.type === 'trace' && s.paint === 'iodine' && i <= sim.done) this.paint(s, i < sim.done); });
    this.drawCase(sim, ph);
    sim.steps.forEach((s, i) => { if (s.type === 'trace' && s.paint !== 'iodine' && i <= sim.done && !((s.paint === 'cut' || s.paint === 'snip') && i < sim.done)) this.paint(s, i < sim.done); });
    sim.steps.forEach(s => { if (s.type === 'multi' && s.tool === 'cautery') s.pts.forEach(p => { if (p.ok) { const [x, y] = this.P(p.x, p.y); c.fillStyle = 'rgba(55,22,10,.8)'; this.ell(x, y, U * 0.013, U * 0.01); } }); });
    if (!sim.over) {
      const b = sim.bleedRate();
      for (const p of sim.c.bleedPts(sim)) { const [x, y] = this.P(p[0], p[1]), rad = U * (0.03 + 0.025 * Math.min(2, b)), g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, 'rgba(140,8,22,.85)'); g.addColorStop(1, 'rgba(140,8,22,0)'); c.fillStyle = g; this.ell(x, y, rad, rad * 0.8); }
    }
    for (const q of this.parts) { c.fillStyle = `rgba(150,10,25,${Math.max(0, q.l) * 0.8})`; this.ell(q.x, q.y, q.r, q.r); }
    if (!sim.over) this.drawGuide(sim, t);
    const fc = ui.fcur;
    if (fc && fc.has) { // contact point of the instrument: a soft shadow and a ring, so you can judge depth
      c.fillStyle = 'rgba(0,0,0,.22)'; this.ell(fc.x + U * 0.012, fc.y + U * 0.018, U * 0.018, U * 0.012);
      c.strokeStyle = ui.tool ? '#3dff9a' : 'rgba(255,255,255,.8)'; c.lineWidth = Math.max(2, U * 0.004); this.ring(fc.x, fc.y, U * (fc.down ? 0.012 : 0.016));
    }
    if (ui.dark) { c.fillStyle = 'rgba(0,8,20,.5)'; c.fillRect(0, 0, W, H); if (fc && fc.has) { const g = c.createRadialGradient(fc.x, fc.y, 10, fc.x, fc.y, U * 0.35); g.addColorStop(0, 'rgba(255,240,200,.22)'); g.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); } }
  }
  /** Screen overlay for the 3D theatre: instrument tray, the instrument in your hand, the red flash. */
  renderOverlay(sim, ui, t) {
    const c = this.ctx, { W, H, TRAY } = this;
    c.clearRect(0, 0, W, H);
    const g0 = c.createLinearGradient(0, H - TRAY - 30, 0, H); g0.addColorStop(0, 'rgba(2,14,13,0)'); g0.addColorStop(0.3, 'rgba(2,14,13,.78)'); c.fillStyle = g0; c.fillRect(0, H - TRAY - 30, W, TRAY + 30);
    TOOL_KEYS.forEach((k, i) => {
      const r = this.trayRect(i), sel = ui.tool === k, hov = ui.hover === i, need = !sim.over && sim.stepT > 9 && sim.step && sim.step.tool === k;
      c.fillStyle = sel ? 'rgba(20,88,78,.95)' : hov ? 'rgba(18,63,59,.9)' : 'rgba(12,45,43,.82)'; this.rr(r.x, r.y, r.w, r.h, 10); c.fill();
      c.lineWidth = sel || need ? 2.5 : 1; c.strokeStyle = sel ? '#3dff9a' : need ? `rgba(255,193,69,${0.5 + 0.5 * Math.sin(t * 6)})` : 'rgba(61,255,154,.18)'; c.stroke();
      this.drawTool(k, r.x + r.w / 2, r.y + r.h * 0.42, Math.min(r.w * 0.75, r.h * 0.55));
      c.fillStyle = '#cfe9e4'; c.textAlign = 'center'; c.font = `500 ${r.w < 64 ? 10 : 12}px Rubik,sans-serif`; c.fillText(TOOLS[k].s, r.x + r.w / 2, r.y + r.h - 7);
      if (r.w >= 54) { c.fillStyle = 'rgba(207,233,228,.5)'; c.font = '500 10px Rubik,sans-serif'; c.textAlign = 'left'; c.fillText(String((i + 1) % 10), r.x + 5, r.y + 12); }
      if (hov && ui.dwell > 0) { c.strokeStyle = '#3dff9a'; c.lineWidth = 3; c.beginPath(); c.arc(r.x + r.w / 2, r.y + r.h * 0.42, Math.min(r.w, r.h) * 0.4, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * ui.dwell) / 0.8); c.stroke(); }
    });
    const cu = ui.cursor;
    if (cu.has && cu.x >= 0 && cu.y >= 0 && cu.x <= W && cu.y <= H) {
      if (ui.tool && !sim.over) { const s = cu.down ? 52 : 60; c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 12; c.shadowOffsetY = 8; this.drawTool(ui.tool, cu.x + (10 * s) / 40, cu.y + (15 * s) / 40, s); c.restore(); }
      else if (ui.showRing) { c.strokeStyle = '#3dff9a'; c.lineWidth = 2; this.ring(cu.x, cu.y, 8); }
    }
    if (ui.flash > 0) { const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7); g.addColorStop(0, 'rgba(255,40,60,0)'); g.addColorStop(1, `rgba(255,40,60,${ui.flash * 0.6})`); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  }

  /** Full frame. ui = { tool, hover, dwell, cursor:{x,y,down,has}, showRing, flash, dark } */
  render(sim, ui, t) {
    const c = this.ctx, { W, H, F, TRAY } = this, U = F.U;
    c.clearRect(0, 0, W, H);
    const bg = c.createRadialGradient(W / 2, H * 0.4, 10, W / 2, H * 0.4, Math.max(W, H) * 0.75); bg.addColorStop(0, 'rgba(20,70,90,.35)'); bg.addColorStop(1, 'rgba(4,20,30,.8)'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
    const [x0, y0] = this.P(0.04, 0.06), [x1, y1] = this.P(0.82, 0.94), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const ph = this.drawPhoto(sim);
    if (!ph) {
      c.fillStyle = '#2e8b6e'; this.rr(F.x, F.y, F.w, F.h, 18); c.fill();
      c.save(); this.rr(F.x, F.y, F.w, F.h, 18); c.clip(); c.strokeStyle = 'rgba(255,255,255,.06)'; c.lineWidth = 2; for (let i = 0; i < 10; i++) { const x = F.x + (F.w * i) / 9; this.line(x, F.y, x - 30, F.y + F.h); } c.restore();
      const sg = c.createRadialGradient(mx, my * 0.95, 10, mx, my, (x1 - x0) * 0.75); sg.addColorStop(0, this.shade(sim.c.skin, 22)); sg.addColorStop(1, this.shade(sim.c.skin, -26));
      c.fillStyle = sg; this.rr(x0, y0, x1 - x0, y1 - y0, 14); c.fill(); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 3; c.stroke();
    }
    this.label(sim.c.area, x0 + 12, y0 + 22, 'left');
    const [dx, dy] = this.P(...DISH), dr = U * 0.075; c.fillStyle = '#8ea3ab'; this.ell(dx, dy + 3, dr * 1.3, dr * 0.85); c.fillStyle = '#d5e1e6'; this.ell(dx, dy, dr * 1.2, dr * 0.75); c.fillStyle = '#b6c6cc'; this.ell(dx, dy + 2, dr * 0.95, dr * 0.52);

    c.save(); ph ? this.rr(F.x, F.y, F.w, F.h, 18) : this.rr(x0, y0, x1 - x0, y1 - y0, 14); c.clip();
    sim.steps.forEach((s, i) => { if (s.type === 'trace' && s.paint === 'iodine' && i <= sim.done) this.paint(s, i < sim.done); });
    c.restore();
    this.drawCase(sim, ph);
    sim.steps.forEach((s, i) => { if (s.type === 'trace' && s.paint !== 'iodine' && i <= sim.done && !((s.paint === 'cut' || s.paint === 'snip') && i < sim.done)) this.paint(s, i < sim.done); });
    sim.steps.forEach(s => { if (s.type === 'multi' && s.tool === 'cautery') s.pts.forEach(p => { if (p.ok) { const [x, y] = this.P(p.x, p.y); c.fillStyle = 'rgba(55,22,10,.8)'; this.ell(x, y, U * 0.013, U * 0.01); } }); });
    if (!sim.over) {
      const b = sim.bleedRate();
      for (const p of sim.c.bleedPts(sim)) { const [x, y] = this.P(p[0], p[1]), rad = U * (0.03 + 0.025 * Math.min(2, b)), g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, 'rgba(140,8,22,.85)'); g.addColorStop(1, 'rgba(140,8,22,0)'); c.fillStyle = g; this.ell(x, y, rad, rad * 0.8); }
    }
    for (const q of this.parts) { c.fillStyle = `rgba(150,10,25,${Math.max(0, q.l) * 0.8})`; this.ell(q.x, q.y, q.r, q.r); }
    if (!sim.over) this.drawGuide(sim, t);
    if (ui.dark) { c.fillStyle = 'rgba(0,8,20,.45)'; c.fillRect(0, 0, W, H - TRAY); const cx = ui.cursor.has ? ui.cursor.x : W / 2, cy = ui.cursor.has ? ui.cursor.y : H / 2, g = c.createRadialGradient(cx, cy, 10, cx, cy, U * 0.35); g.addColorStop(0, 'rgba(255,240,200,.18)'); g.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H - TRAY); }

    // instrument tray
    c.fillStyle = 'rgba(2,14,13,.85)'; c.fillRect(0, H - TRAY, W, TRAY);
    TOOL_KEYS.forEach((k, i) => {
      const r = this.trayRect(i), sel = ui.tool === k, hov = ui.hover === i, need = !sim.over && sim.stepT > 9 && sim.step && sim.step.tool === k;
      c.fillStyle = sel ? '#14584e' : hov ? '#123f3b' : '#0c2d2b'; this.rr(r.x, r.y, r.w, r.h, 10); c.fill();
      c.lineWidth = sel || need ? 2.5 : 1; c.strokeStyle = sel ? '#3dff9a' : need ? `rgba(255,193,69,${0.5 + 0.5 * Math.sin(t * 6)})` : '#1d4a47'; c.stroke();
      this.drawTool(k, r.x + r.w / 2, r.y + r.h * 0.42, Math.min(r.w * 0.75, r.h * 0.55));
      c.fillStyle = '#cfe9e4'; c.textAlign = 'center'; c.font = `500 ${r.w < 64 ? 10 : 12}px Rubik,sans-serif`; c.fillText(TOOLS[k].s, r.x + r.w / 2, r.y + r.h - 7);
      if (r.w >= 54) { c.fillStyle = 'rgba(207,233,228,.5)'; c.font = '500 10px Rubik,sans-serif'; c.textAlign = 'left'; c.fillText(String((i + 1) % 10), r.x + 5, r.y + 12); }
      if (hov && ui.dwell > 0) { c.strokeStyle = '#3dff9a'; c.lineWidth = 3; c.beginPath(); c.arc(r.x + r.w / 2, r.y + r.h * 0.42, Math.min(r.w, r.h) * 0.4, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * ui.dwell) / 0.8); c.stroke(); }
    });
    const cu = ui.cursor;
    if (cu.has && cu.x >= 0 && cu.y >= 0 && cu.x <= W && cu.y <= H) {
      if (ui.tool && !sim.over) { const s = cu.down ? 40 : 46; c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 8; c.shadowOffsetY = 4; this.drawTool(ui.tool, cu.x + (10 * s) / 40, cu.y + (15 * s) / 40, s); c.restore(); }
      if (ui.showRing) { c.strokeStyle = '#3dff9a'; c.lineWidth = 2; this.ring(cu.x, cu.y, 8); if (cu.down) { c.fillStyle = 'rgba(61,255,154,.5)'; this.ell(cu.x, cu.y, 8, 8); } }
    }
    if (ui.flash > 0) { const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7); g.addColorStop(0, 'rgba(255,40,60,0)'); g.addColorStop(1, `rgba(255,40,60,${ui.flash * 0.6})`); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  }
}
