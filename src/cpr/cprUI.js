// CPR overlay: drives CprSim from keyboard/mouse or from the webcam hand moving up and down.
import { CprSim, PushDetector, RATE_MIN, RATE_MAX } from './cprSim.js';
import { audio } from '../core/audio.js';

const TIPS = {
  check: 'He collapsed and isn’t moving. What do you do first?',
  call: 'No response, not breathing normally. Next?',
  compress: 'Push hard and fast in the centre of the chest, about 5–6 cm deep, 100–120 times a minute.',
  breaths1: 'Tilt the head back, lift the chin, give 2 rescue breaths (about 1 second each).',
  pads: 'The defibrillator (AED) has arrived. Place the pads: upper right chest and lower left side.',
  shock: 'The AED says “Shock advised”. Make sure nobody touches him.'
};

export class CprUI {
  constructor(parent, input, onPush, onDone) {
    this.sim = new CprSim(); this.input = input; this.onPush = onPush; this.onDone = onDone;
    this.det = new PushDetector(); this.t = 0; this.beat = 0;
    this.el = document.createElement('div'); this.el.className = 'cpr'; parent.append(this.el);
    this.render();
  }
  push() {
    // real wall-clock time, so a slow frame rate can't distort the measured rhythm
    const r = this.sim.compress(performance.now() / 1000);
    this.onPush?.();
    audio.tone(90, 0.06, 0.08, 'sine');
    if (r) this.flashRate = r;
    this.render();
  }
  update(dt) {
    this.t += dt; this.sim.t = this.t;
    const ph = this.sim.phase;
    if (ph.startsWith('compress')) {
      // metronome at 110 per minute to help keep rhythm
      this.beat += dt; if (this.beat >= 60 / 110) { this.beat = 0; audio.tone(1400, 0.03, 0.02); this.el.querySelector('.metro')?.classList.toggle('on'); }
      if (this.input.cameraOn && this.det.feed(this.input.hand?.wristY)) this.push();
      if (this.input.tapped('Space')) this.push();
      if (this.input.pressed && !this.input.consumed && !this.input.cameraOn) this.push();
      const g = this.el.querySelector('.gauge i');
      if (g) { const r = this.sim.rate; g.style.left = Math.max(0, Math.min(100, ((r - 60) / 100) * 100)) + '%'; g.className = r >= RATE_MIN && r <= RATE_MAX ? 'ok' : 'bad'; }
    }
    if (ph === 'breaths1' && (this.input.tapped('KeyB'))) { this.sim.breath(); audio.tone(300, 0.6, 0.03, 'triangle'); this.render(); }
    if (ph === 'done' && !this.finished) { this.finished = true; setTimeout(() => this.onDone(this.sim.success(), this.sim), 600); }
    if (this.lastPhase !== ph) { this.lastPhase = ph; this.render(); }
  }
  render() {
    const s = this.sim, ph = s.phase, cyc = ph === 'compress1' ? 1 : ph === 'compress2' ? 2 : 3;
    let body = '';
    if (ph === 'check') body = `<p>${TIPS.check}</p><div class="row">
      <button data-a="ok">Check he’s safe to approach, tap his shoulders, shout “Are you okay?”</button>
      <button data-a="bad">Start compressions immediately</button><button data-a="bad">Give him water</button></div>`;
    else if (ph === 'call') body = `<p>${TIPS.call}</p><div class="row">
      <button data-a="ok">Point at someone: “You! Call 15 and bring a defibrillator!”</button>
      <button data-a="bad">Put him in the recovery position and wait</button><button data-a="bad">Shout “Someone call for help”</button></div>`;
    else if (ph.startsWith('compress')) body = `<p>${TIPS.compress}</p>
      <div class="cnt"><b>${s.count}</b>/30 <span>cycle ${cyc}</span><span class="metro"></span></div>
      <div class="gauge"><span style="left:40%;width:20%"></span><i></i><em style="left:0">60</em><em style="left:40%">100</em><em style="left:60%">120</em><em style="left:100%">160/min</em></div>
      <p class="how">${this.input.cameraOn ? 'Move your hand up and down in front of the camera: each push down is one compression. (Space also works.)' : 'Press <kbd>Space</kbd> or click for each compression, in rhythm with the tick.'}</p>`;
    else if (ph === 'breaths1') body = `<p>${TIPS.breaths1}</p><div class="row"><button data-a="breath">Give a breath (${s.breaths}/2)</button></div><p class="how">Or press <kbd>B</kbd>.</p>`;
    else if (ph === 'pads') body = `<p>${TIPS.pads}</p><div class="chest">
      <svg viewBox="0 0 200 220"><path d="M40 20 Q100 0 160 20 L175 200 Q100 215 25 200 Z" fill="#c98f6b" stroke="#7a5236" stroke-width="3"/><circle cx="100" cy="95" r="4" fill="#7a5236"/></svg>
      <button class="pad ${s.pads[0] ? 'on' : ''}" data-a="pad0" style="left:22%;top:16%">Upper right chest</button>
      <button class="pad ${s.pads[1] ? 'on' : ''}" data-a="pad1" style="left:58%;top:62%">Lower left side</button></div>`;
    else if (ph === 'shock') body = `<p>${TIPS.shock}</p><div class="row"><button class="danger" data-a="shock">“Stand clear!” Press shock</button></div>`;
    else body = '<p>Keep going until the paramedics take over…</p>';
    const q = Math.round(s.quality() * 100);
    this.el.innerHTML = `<div class="cpr-card"><h3>CPR · Basic life support</h3>${body}<div class="qual">Rhythm quality <b>${s.total ? q + '%' : '–'}</b></div></div>`;
    this.el.querySelectorAll('button[data-a]').forEach(b => b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'ok' || a === 'bad') { if (a === 'bad') audio.buzz(); else audio.chime(); s.choose(ph, a === 'ok'); }
      if (a === 'breath') { s.breath(); audio.tone(300, 0.6, 0.03, 'triangle'); }
      if (a === 'pad0') s.placePad(0); if (a === 'pad1') s.placePad(1);
      if (a === 'shock') { s.shock(); audio.tone(200, 0.5, 0.1, 'sawtooth'); this.onShock?.(); }
      this.render();
    });
  }
  destroy() { this.el.remove(); }
}
