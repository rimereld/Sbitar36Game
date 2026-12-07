// Full-screen city map (M). Click a place, or anywhere on a street, to set the GPS destination.
// The side panel lists today's missions; each has its own "Set GPS" button.
import { N, SIZE, ROAD, roadC, blockRect, PARK_BLOCKS, route, nearestNode } from '../world/cityGen.js';
import { LANDMARK } from '../world/landmark.js';
import { DISTRICT } from '../world/district.js';
import { clock } from '../core/career.js';

const X0 = -230, X1 = SIZE + 60, Z0 = -50, Z1 = SIZE + 190;

export class CityMap {
  /** opts: city, places (with x, z, name, color, icon), player() → {x,z,heading}, waypoint() → wp|null, onPick(place), today() → {missions, money, clock} */
  constructor(root, opts) {
    this.o = opts; this.isOpen = false;
    this.el = document.createElement('div'); this.el.className = 'citymap';
    this.el.innerHTML = `<div class="cm-board"><canvas></canvas><div class="cm-hint">Click a place or a street to set your GPS · <kbd>M</kbd> or <kbd>Esc</kbd> to close</div></div>
      <aside class="cm-side"><h3>Today</h3><div class="cm-meta"></div><ul class="cm-list"></ul><h3>Places</h3><ul class="cm-places"></ul></aside>`;
    this.el.style.display = 'none'; root.appendChild(this.el);
    this.cv = this.el.querySelector('canvas'); this.ctx = this.cv.getContext('2d');
    this.cv.addEventListener('pointerdown', e => this.click(e));
    this.cv.addEventListener('pointermove', e => { this.hover = this.hit(e); this.draw(); });
  }
  open() { this.isOpen = true; this.el.style.display = 'flex'; this.layout(); this.panel(); this.draw(); }
  close() { this.isOpen = false; this.el.style.display = 'none'; }
  toggle() { this.isOpen ? this.close() : this.open(); }
  layout() {
    const size = Math.min(innerHeight - 60, innerWidth - 400), dpr = Math.min(2, devicePixelRatio || 1);
    this.size = size; this.cv.style.width = this.cv.style.height = size + 'px'; this.cv.width = this.cv.height = Math.round(size * dpr);
    this.k = (size * dpr) / Math.max(X1 - X0, Z1 - Z0); this.dpr = dpr;
  }
  T(x, z) { return [(x - X0) * this.k, (z - Z0) * this.k]; }
  W(px, py) { return { x: px / this.k + X0, z: py / this.k + Z0 }; }
  hit(e) {
    const r = this.cv.getBoundingClientRect(), px = (e.clientX - r.left) * this.dpr, py = (e.clientY - r.top) * this.dpr;
    let best = null, bd = 22 * this.dpr;
    for (const p of this.o.places) { const [x, y] = this.T(p.x, p.z), d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = p; } }
    return best ? { place: best } : { point: this.W(px, py) };
  }
  click(e) {
    const h = this.hit(e);
    if (h.place) { this.o.onPick(h.place); this.panel(); this.draw(); return; }
    // snap any other click to the nearest point on a street
    const w = h.point, snap = v => { const i = Math.round(v / (SIZE / N)); return Math.max(0, Math.min(N, i)) * (SIZE / N); };
    const sx = snap(w.x), sz = snap(w.z);
    const pt = Math.abs(w.x - sx) < Math.abs(w.z - sz) ? { x: sx, z: Math.max(0, Math.min(SIZE, w.z)) } : { x: Math.max(0, Math.min(SIZE, w.x)), z: sz };
    this.o.onPick({ id: 'pin', name: 'Map pin', x: pt.x, z: pt.z, color: '#ffe066', icon: '📍' }); this.panel(); this.draw();
  }
  panel() {
    const t = this.o.today(), wp = this.o.waypoint();
    this.el.querySelector('.cm-meta').innerHTML = `<span>${clock(t.clock)}</span><span>${t.money} MAD</span>`;
    const ul = this.el.querySelector('.cm-list');
    ul.innerHTML = t.missions.map((m, i) => `<li class="${m.done ? 'done' : ''}"><i style="background:${m.color}"></i><div><b>${m.title}</b><small>${m.done ? 'Done' : m.why || ''}</small></div>${m.done ? '' : `<button data-i="${i}" class="${wp && wp.id === m.place ? 'on' : ''}">${wp && wp.id === m.place ? 'GPS on' : 'Set GPS'}</button>`}</li>`).join('');
    ul.querySelectorAll('button').forEach(b => b.onclick = () => { const m = t.missions[+b.dataset.i]; const p = this.o.places.find(p => p.id === m.place); if (p) this.o.onPick(p); this.panel(); this.draw(); });
    const pl = this.el.querySelector('.cm-places');
    pl.innerHTML = this.o.places.map((p, i) => `<li><i style="background:${p.color}"></i><b>${p.name}</b><button data-p="${i}" class="${wp && wp.id === p.id ? 'on' : ''}">${wp && wp.id === p.id ? 'GPS on' : 'Go'}</button></li>`).join('');
    pl.querySelectorAll('button').forEach(b => b.onclick = () => { this.o.onPick(this.o.places[+b.dataset.p]); this.panel(); this.draw(); });
  }
  draw() {
    if (!this.isOpen) return;
    const c = this.ctx, k = this.k, T = (x, z) => this.T(x, z), S = this.cv.width;
    c.fillStyle = '#3f8fb0'; c.fillRect(0, 0, S, S); // sea
    const [lx0, lz0] = T(X0, Z0), [lx1, lz1] = T(X1, SIZE + ROAD / 2 + 30);
    c.fillStyle = '#d9c9a8'; c.fillRect(lx0, lz0, lx1 - lx0, lz1 - lz0);
    const [bx0, bz0] = T(X0, SIZE + ROAD / 2 + 8); c.fillStyle = '#ecd9ac'; c.fillRect(bx0, bz0, lx1 - bx0, lz1 - bz0); // beach
    // Anfa Towers district
    const [dx, dz] = T(DISTRICT.x - 95, DISTRICT.z - 120); c.fillStyle = '#c8c3bb'; c.fillRect(dx, dz, 190 * k, 240 * k);
    c.fillStyle = '#6d6a66'; c.font = `600 ${12 * this.dpr}px Rubik, sans-serif`; c.textAlign = 'center'; c.fillText('Anfa Towers', ...T(DISTRICT.x, DISTRICT.z));
    // roads
    c.fillStyle = '#3a3d42';
    for (let i = 0; i <= N; i++) { const [x] = T(roadC(i) - ROAD / 2, 0), [, z0] = T(0, -ROAD / 2), [, z1] = T(0, SIZE + ROAD / 2); c.fillRect(x, z0, ROAD * k, z1 - z0); }
    for (let j = 0; j <= N; j++) { const [x0] = T(-ROAD / 2, 0), [x1] = T(SIZE + ROAD / 2, 0), [, z] = T(0, roadC(j) - ROAD / 2); c.fillRect(x0, z, x1 - x0, ROAD * k); }
    // blocks
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const r = blockRect(i, j), [x0, z0] = T(r.x0, r.z0), park = PARK_BLOCKS.some(([a, b]) => a === i && b === j);
      c.fillStyle = park ? '#8fbf6a' : '#efe6d6'; c.fillRect(x0, z0, (r.x1 - r.x0) * k, (r.z1 - r.z0) * k);
    }
    c.fillStyle = 'rgba(120,110,95,.35)';
    for (const b of this.o.city.buildings) { const [x0, z0] = T(b.x0, b.z0); c.fillRect(x0, z0, (b.x1 - b.x0) * k, (b.z1 - b.z0) * k); }
    const m = this.o.city.mall; if (m) { const [x0, z0] = T(m.x0, m.z0); c.fillStyle = '#c9b2ec'; c.fillRect(x0, z0, (m.x1 - m.x0) * k, (m.z1 - m.z0) * k); }
    const h = this.o.city.hospital; for (const r of [h.tower, h.wing]) { const [x0, z0] = T(r.x0, r.z0); c.fillStyle = '#f3c2c2'; c.fillRect(x0, z0, (r.x1 - r.x0) * k, (r.z1 - r.z0) * k); }
    // Tower Bridge
    { const [ax, az] = T(LANDMARK.x - LANDMARK.len / 2, LANDMARK.z), [bx] = T(LANDMARK.x + LANDMARK.len / 2, 0); c.strokeStyle = '#e8eef2'; c.lineWidth = 3 * this.dpr; c.beginPath(); c.moveTo(ax, az); c.lineTo(bx, az); c.stroke(); c.fillStyle = '#fff'; c.fillText('Tower Bridge', (ax + bx) / 2, az - 10 * this.dpr); }
    // GPS route
    const pl = this.o.player(), wp = this.o.waypoint();
    if (wp) {
      const path = route(nearestNode(pl.x, pl.z), nearestNode(wp.x, wp.z));
      c.strokeStyle = '#ffe066'; c.lineWidth = 5 * this.dpr; c.lineJoin = 'round'; c.beginPath();
      c.moveTo(...T(pl.x, pl.z)); for (const [i, j] of path) c.lineTo(...T(roadC(i), roadC(j))); c.lineTo(...T(wp.x, wp.z)); c.stroke();
    }
    // places
    for (const p of this.o.places) {
      const [x, y] = T(p.x, p.z), r = (this.hover?.place === p ? 15 : 12) * this.dpr;
      c.fillStyle = p.color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.lineWidth = 2.5 * this.dpr; c.strokeStyle = wp && wp.id === p.id ? '#ffe066' : '#fff'; c.stroke();
      c.font = `${13 * this.dpr}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(p.icon || '•', x, y + this.dpr);
      c.font = `600 ${12 * this.dpr}px Rubik, sans-serif`; c.fillStyle = '#111'; c.textBaseline = 'top';
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3 * this.dpr; c.strokeText(p.name, x, y + r + 3 * this.dpr); c.fillText(p.name, x, y + r + 3 * this.dpr);
    }
    if (wp && wp.id === 'pin') { const [x, y] = T(wp.x, wp.z); c.font = `${22 * this.dpr}px sans-serif`; c.textBaseline = 'bottom'; c.fillText('📍', x, y); }
    // you
    const [px, py] = T(pl.x, pl.z), a = pl.heading; c.save(); c.translate(px, py); c.rotate(-a + Math.PI); c.fillStyle = '#fff'; c.strokeStyle = '#1b7cff'; c.lineWidth = 3 * this.dpr;
    c.beginPath(); c.moveTo(0, -12 * this.dpr); c.lineTo(8 * this.dpr, 9 * this.dpr); c.lineTo(0, 4 * this.dpr); c.lineTo(-8 * this.dpr, 9 * this.dpr); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
}
