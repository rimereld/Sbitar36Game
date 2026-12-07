// One input surface for the whole game: keyboard, mouse/touch, or webcam hand.
// In hand mode a pinch over any <button> clicks it, so menus work hands-free.
import { HandTracker } from './handTracker.js';

export class Input {
  constructor() {
    this.keys = new Set();
    this.pointer = { x: 0, y: 0, down: false, has: false };
    this.src = 'mouse';
    this.hand = null;
    this.prevDown = false;
    this.pressed = false;
    this.lastHov = null;
    this.justKeys = new Set();
  }
  attach() {
    addEventListener('keydown', e => { if (!this.keys.has(e.code)) this.justKeys.add(e.code); this.keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code) && e.target === document.body) e.preventDefault(); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('pointermove', e => { if (this.src === 'hand') return; this.pointer.x = e.clientX; this.pointer.y = e.clientY; this.pointer.has = true; });
    addEventListener('pointerdown', e => {
      if (this.src === 'hand' || e.target.closest?.('button,a,input,select')) return;
      Object.assign(this.pointer, { x: e.clientX, y: e.clientY, has: true, down: true });
    });
    addEventListener('pointerup', () => { if (this.src !== 'hand') this.pointer.down = false; });
    addEventListener('pointercancel', () => { if (this.src !== 'hand') this.pointer.down = false; });
    this.cursor = document.createElement('div'); this.cursor.id = 'handCursor'; document.body.append(this.cursor);
  }
  get cameraOn() { return this.src === 'hand'; }
  async enableCamera(onStatus) {
    if (this.hand) return;
    const h = new HandTracker();
    await h.start(onStatus);
    this.hand = h; this.src = 'hand'; document.body.classList.add('hand');
  }
  /** Call once per frame before scenes update. */
  update(now) {
    if (this.hand && this.src === 'hand') this.hand.poll(now, this.pointer);
    const p = this.pointer;
    this.pressed = p.down && !this.prevDown;
    this.prevDown = p.down;
    if (this.src === 'hand') {
      this.cursor.classList.toggle('vis', p.has); this.cursor.classList.toggle('pin', p.down);
      this.cursor.style.transform = `translate(${p.x}px,${p.y}px)`;
      const el = p.has ? document.elementFromPoint(p.x, p.y) : null, b = el?.closest?.('button') || null;
      if (b !== this.lastHov) { this.lastHov?.classList.remove('hov'); b?.classList.add('hov'); this.lastHov = b; }
      if (this.pressed && b) { b.click(); this.pressed = false; this.consumed = true; } else this.consumed = false;
    }
  }
  endFrame() { this.justKeys.clear(); }
  key(...codes) { return codes.some(c => this.keys.has(c)); }
  tapped(...codes) { return codes.some(c => this.justKeys.has(c)); }
}
