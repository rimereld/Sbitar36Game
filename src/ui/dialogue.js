// Dialogue box with typewriter text, speaker portrait and choices. Returns promises,
// so story scripts read top-to-bottom: `const pick = await say(...)`.
import { portrait } from '../core/art.js';
import { audio } from '../core/audio.js';
import { PEOPLE } from '../data/story.js';

export class Dialogue {
  constructor(parent) {
    this.el = document.createElement('div'); this.el.className = 'dlg off';
    parent.append(this.el);
    this.active = false;
    this.onKey = null;
    this.keyHandler = e => this.onKey?.(e);
    addEventListener('keydown', this.keyHandler, true);
    this.onSpeaker = null; // callback(whoKey|null) so the 3D scene can animate the speaker
  }
  /** line: { who, text, choices?: [{ text, fx?, reply? }] } → resolves with chosen index (or -1) */
  say(line) {
    return new Promise(res => {
      const p = PEOPLE[line.who] || { name: line.who, art: null };
      this.active = true; this.onSpeaker?.(line.who);
      this.el.className = 'dlg';
      this.el.innerHTML = `${p.art ? portrait(p.art, p.name, 'dlg-face') : ''}<div class="dlg-body"><b>${p.name}</b><p></p><div class="dlg-ch"></div></div>`;
      const pEl = this.el.querySelector('p'), ch = this.el.querySelector('.dlg-ch');
      let i = 0, done = false;
      const text = line.text;
      if (line.who !== 'you') audio.speak(text, p.voice); else audio.hush();
      const finishType = () => { done = true; pEl.textContent = text; showChoices(); };
      const iv = setInterval(() => { i += 2; pEl.textContent = text.slice(0, i); if (i % 6 === 0) audio.blip(); if (i >= text.length) { clearInterval(iv); finishType(); } }, 22);
      const close = v => { clearInterval(iv); this.active = false; this.onSpeaker?.(null); this.el.className = 'dlg off'; res(v); };
      const showChoices = () => {
        if (line.choices?.length) {
          ch.innerHTML = line.choices.map((c, k) => `<button data-k="${k}"><kbd>${k + 1}</kbd> ${c.text}</button>`).join('');
          ch.querySelectorAll('button').forEach(b => b.onclick = () => close(+b.dataset.k));
        } else {
          ch.innerHTML = '<button class="pri" data-k="next">Continue</button>';
          ch.querySelector('button').onclick = () => close(-1);
        }
      };
      this.el.onclick = e => { if (!done && !e.target.closest('button')) { clearInterval(iv); finishType(); } };
      // keyboard: E / Enter / Space skips typing or continues; 1-3 pick a choice
      this.onKey = e => {
        if (!this.active) return;
        if (['KeyE', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (!done) { clearInterval(iv); finishType(); } else if (!line.choices?.length) ch.querySelector('button')?.click(); }
        const n = /^Digit([1-3])$/.exec(e.code); if (n && done) ch.querySelectorAll('button')[+n[1] - 1]?.click();
      };
    });
  }
  /** Play a list of lines; lines with choices apply fx via `onFx` and may add a reply line. */
  async play(lines, onFx = () => {}) {
    const picks = [];
    for (const line of lines) {
      if (line.if && !line.if()) continue;
      const k = await this.say(line);
      picks.push(k);
      if (line.fx) onFx(line.fx);
      if (k >= 0 && line.choices) {
        const c = line.choices[k]; onFx(c.fx || {});
        if (c.reply) await this.say(typeof c.reply === 'string' ? { who: line.who, text: c.reply } : c.reply);
      }
    }
    return picks;
  }
  destroy() { removeEventListener('keydown', this.keyHandler, true); this.el.remove(); audio.hush(); }
}
