// Title: key art, continue / new career, optional webcam setup.
import { art } from '../core/art.js';
import { audio } from '../core/audio.js';
import { rankFor } from '../core/career.js';
import { clearCareer } from '../core/save.js';

export class TitleScreen {
  constructor(game) { this.game = game; }
  mount(root) {
    const c = this.game.career;
    const keyart = art('title-keyart') || art('hospital-exterior');
    root.innerHTML = `<div class="title2" style="${keyart ? `background-image:url('${keyart}')` : 'background:linear-gradient(160deg,#3a4f8f,#f08a6a 60%,#ffd2a0)'}">
      <div class="t2-shade"></div>
      <div class="t2-col">
        <span class="t2-kicker">Dar Lbida · Casablanca-inspired · 2026</span>
        <h1 class="t2-logo">SBITAR<span>36</span></h1>
        <p class="t2-tag">Drive through the city, live your day your way, and save its oldest public hospital, operating with your bare hands.</p>
        <div class="t2-menu">
          ${c ? `<button class="t2-btn pri" data-a="cont"><b>Continue</b><small>Day ${c.day} · ${rankFor(c.rep)} · ${c.money ?? 0} MAD</small></button>` : ''}
          <button class="t2-btn ${c ? '' : 'pri'}" data-a="new"><b>New career</b><small>Choose your doctor and your car</small></button>
          <button class="t2-btn ghost" data-a="cam"><b>${this.game.input.cameraOn ? 'Webcam hand tracking: on' : 'Turn on webcam hand tracking'}</b><small>Pinch to hold instruments, push to do CPR</small></button>
        </div>
        <ul class="t2-feats"><li><i>✚</i>Real surgery steps</li><li><i>◎</i>Open city &amp; GPS</li><li><i>✋</i>Webcam hand tracking</li></ul>
        <p class="t2-note">Video stays on your device. Keyboard and mouse work too. A game, simplified, not medical training. In a real emergency in Morocco call 15, or 112 from a mobile.</p>
      </div>
      <div class="t2-credit">Built with Claude · Art by Artlist (Nano Banana 2, Tripo)</div></div>`;
    root.querySelectorAll('button').forEach(b => b.onclick = async () => {
      audio.unlock();
      const a = b.dataset.a;
      if (a === 'cont') this.game.startDay();
      if (a === 'new') { clearCareer(); this.game.career = null; this.game.go('select'); }
      if (a === 'cam') { const lab = b.querySelector('b'); lab.textContent = 'Starting…'; try { await this.game.input.enableCamera(t => lab.textContent = t); lab.textContent = 'Webcam hand tracking: on'; } catch (e) { lab.textContent = e?.name === 'NotAllowedError' ? 'Camera permission refused' : (e.message || 'Camera unavailable'); } }
    });
  }
  update() {} render() {} destroy() {}
}
