// Sound for the whole game. Everything except the music is synthesised with the Web Audio API
// (no sound files): footsteps, doors, the lift bell, the garage shutter, engine, siren, heart monitor,
// city / hospital / garage ambience and the trailer whooshes. Music is the Artlist theme (src/intro/theme.mp3).
import { VOICE_LINES } from '../data/voiceLines.js';
const VOICE_FILES = import.meta.glob('../voices/*.mp3', { eager: true, query: '?url', import: 'default' });

class Audio {
  constructor() { this.ac = null; this.on = true; this.engine = null; this.siren = null; this.amb = null; this.ambKind = null; this.musicEl = null; }
  unlock() {
    try {
      if (!this.ac) {
        this.ac = new (window.AudioContext || window.webkitAudioContext)();
        const comp = this.ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
        this.out = this.ac.createGain(); this.out.gain.value = 1; this.out.connect(comp).connect(this.ac.destination);
        if (this.ambKind) { const k = this.ambKind; this.ambKind = null; this.ambience(k); }
      }
      this.ac.resume();
    } catch { /* no audio */ }
  }
  get dest() { return this.out || this.ac.destination; }
  /** One second of white noise, made once and reused by every noisy sound. */
  noise() {
    if (this._noise) return this._noise;
    const n = this.ac.sampleRate * 2, b = this.ac.createBuffer(1, n, this.ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return (this._noise = b);
  }
  /** Brown noise: deep rumble for wind, traffic and room tone. */
  brown() {
    if (this._brown) return this._brown;
    const n = this.ac.sampleRate * 4, b = this.ac.createBuffer(1, n, this.ac.sampleRate), d = b.getChannelData(0); let l = 0;
    for (let i = 0; i < n; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; }
    return (this._brown = b);
  }
  tone(f, d, v = 0.06, type = 'sine', when = 0) {
    if (!this.ac || !this.on) return;
    try {
      const o = this.ac.createOscillator(), g = this.ac.createGain(), t = this.ac.currentTime + when;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(this.dest); o.start(t); o.stop(t + d + 0.02);
    } catch { /* ignore */ }
  }
  /** Filtered noise burst: the building block for steps, thuds and whooshes. */
  burst({ dur = 0.1, vol = 0.1, type = 'lowpass', freq = 800, q = 0.8, to = null, when = 0, attack = 0.003 } = {}) {
    if (!this.ac || !this.on) return;
    try {
      const t = this.ac.currentTime + when, s = this.ac.createBufferSource(), f = this.ac.createBiquadFilter(), g = this.ac.createGain();
      s.buffer = this.noise(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
      if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(this.dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
    } catch { /* ignore */ }
  }
  // ── short sounds ──────────────────────────────────────────────
  chime() { this.tone(660, 0.18, 0.06); this.tone(990, 0.3, 0.05, 'sine', 0.11); }
  buzz() { this.tone(140, 0.2, 0.07, 'square'); }
  tick() { this.tone(1200, 0.04, 0.03); }
  blip() { this.tone(520, 0.05, 0.03, 'triangle'); }
  click() { this.burst({ dur: 0.03, vol: 0.08, type: 'highpass', freq: 3000 }); this.tone(1800, 0.03, 0.02); }
  notify() { this.tone(1319, 0.12, 0.05); this.tone(1760, 0.2, 0.05, 'sine', 0.1); }
  /** One footstep. surface: 'hard' (marble, tiles), 'soft' (carpet), 'street' (asphalt). */
  step(surface = 'hard', run = false) {
    const v = run ? 0.16 : 0.1, r = 0.85 + Math.random() * 0.3;
    if (surface === 'soft') return this.burst({ dur: 0.08, vol: v * 0.6, freq: 500 * r, q: 0.5 });
    this.burst({ dur: 0.05, vol: v, type: 'bandpass', freq: (surface === 'street' ? 1300 : 2200) * r, q: 1.2 });   // heel click
    this.burst({ dur: 0.09, vol: v * 0.7, freq: 260 * r, q: 0.7, when: 0.012 });                                  // body of the step
  }
  /** Door opening / closing: wooden thud plus latch click. */
  door() { this.burst({ dur: 0.25, vol: 0.18, freq: 220, q: 1 }); this.tone(70, 0.18, 0.08, 'sine', 0.01); this.burst({ dur: 0.03, vol: 0.06, type: 'highpass', freq: 2500, when: 0.02 }); }
  carDoor() { this.burst({ dur: 0.18, vol: 0.3, freq: 160, q: 1.2 }); this.tone(55, 0.22, 0.15); this.burst({ dur: 0.04, vol: 0.08, type: 'highpass', freq: 3000, when: 0.01 }); }
  /** Lift arrival bell: two bell strikes with inharmonic partials. */
  ding() {
    const bell = (f, w) => { for (const [m, v] of [[1, 0.06], [2.76, 0.025], [5.4, 0.012]]) this.tone(f * m, 1.4, v, 'sine', w); };
    bell(1046, 0); bell(831, 0.35);
  }
  /** Garage shutter: motor whine plus rattling slats. */
  shutter(dur = 3.5) {
    if (!this.ac || !this.on) return;
    try {
      const t = this.ac.currentTime, s = this.ac.createBufferSource(), f = this.ac.createBiquadFilter(), g = this.ac.createGain(), lfo = this.ac.createOscillator(), lg = this.ac.createGain();
      s.buffer = this.noise(); s.loop = true; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 2;
      lfo.frequency.value = 14; lg.gain.value = 0.05; lfo.connect(lg).connect(g.gain);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.3); g.gain.setValueAtTime(0.07, t + dur - 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(this.dest); s.start(t); s.stop(t + dur + 0.1); lfo.start(t); lfo.stop(t + dur + 0.1);
      const m = this.ac.createOscillator(), mg = this.ac.createGain(); m.type = 'sawtooth'; m.frequency.value = 95;
      const mf = this.ac.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 400;
      mg.gain.setValueAtTime(0.0001, t); mg.gain.exponentialRampToValueAtTime(0.02, t + 0.3); mg.gain.setValueAtTime(0.02, t + dur - 0.4); mg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      m.connect(mf).connect(mg).connect(this.dest); m.start(t); m.stop(t + dur + 0.1);
      this.burst({ dur: 0.3, vol: 0.2, freq: 180, when: dur - 0.05 }); // clunk at the end
    } catch { /* ignore */ }
  }
  /** Heart monitor beep (pitch follows SpO2 like a real oximeter). */
  monitor(pitch = 880) { this.tone(pitch, 0.09, 0.05, 'sine'); }
  heartbeat() { this.tone(62, 0.14, 0.22); this.burst({ dur: 0.08, vol: 0.12, freq: 120 }); this.tone(55, 0.12, 0.16, 'sine', 0.22); this.burst({ dur: 0.07, vol: 0.08, freq: 110, when: 0.22 }); }
  /** Trailer whoosh into a deep impact. */
  whoosh(dur = 0.7) { this.burst({ dur, vol: 0.25, type: 'bandpass', freq: 300, to: 3500, q: 1.5, attack: dur * 0.8 }); }
  impact() { this.tone(48, 1.6, 0.35); this.tone(36, 2.2, 0.25, 'triangle'); this.burst({ dur: 1.2, vol: 0.3, freq: 900, to: 80, q: 0.6 }); }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => { this.tone(f, 0.5, 0.05, 'triangle', i * 0.09); this.tone(f / 2, 0.6, 0.03, 'sine', i * 0.09); }); }
  horn() { this.tone(370, 0.45, 0.07, 'square'); this.tone(466, 0.45, 0.05, 'square'); }
  // ── continuous sounds ──────────────────────────────────────────
  /** Engine: two detuned oscillators plus intake noise; pitch follows speed (0..1), -1 stops it. */
  setEngine(level) {
    if (!this.ac || (level < 0 && !this.engine)) return;
    if (!this.engine) {
      const o = this.ac.createOscillator(), o2 = this.ac.createOscillator(), g = this.ac.createGain(), f = this.ac.createBiquadFilter();
      const n = this.ac.createBufferSource(), nf = this.ac.createBiquadFilter(), ng = this.ac.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = 0;
      n.buffer = this.brown(); n.loop = true; nf.type = 'lowpass'; nf.frequency.value = 300; ng.gain.value = 0.6;
      o.connect(f); o2.connect(f); n.connect(nf).connect(ng).connect(f); f.connect(g).connect(this.dest); o.start(); o2.start(); n.start();
      this.engine = { o, o2, g, f, n };
    }
    const e = this.engine, t = this.ac.currentTime;
    e.o.frequency.setTargetAtTime(42 + level * 120, t, 0.08);
    e.o2.frequency.setTargetAtTime(21.3 + level * 61, t, 0.08);
    e.f.frequency.setTargetAtTime(380 + Math.max(0, level) * 900, t, 0.1);
    e.g.gain.setTargetAtTime(this.on && level >= 0 ? 0.03 + level * 0.035 : 0, t, 0.1);
  }
  stopEngine() { if (this.engine) { try { this.engine.o.stop(); this.engine.o2.stop(); this.engine.n.stop(); } catch { /* */ } this.engine = null; } }
  /** Two-tone European-style siren with volume set by distance (0..1). */
  setSiren(vol) {
    if (!this.ac) return;
    if (!this.siren) {
      const o = this.ac.createOscillator(), o2 = this.ac.createOscillator(), g = this.ac.createGain();
      o.type = 'triangle'; o2.type = 'square'; const g2 = this.ac.createGain(); g2.gain.value = 0.15;
      g.gain.value = 0; o.connect(g); o2.connect(g2).connect(g); g.connect(this.dest); o.start(); o2.start();
      this.siren = { o, o2, g, t0: this.ac.currentTime };
    }
    const s = this.siren, t = this.ac.currentTime, f = Math.floor((t - s.t0) / 0.6) % 2 ? 660 : 880;
    s.o.frequency.setValueAtTime(f, t); s.o2.frequency.setValueAtTime(f, t);
    s.g.gain.setTargetAtTime(this.on ? vol * 0.06 : 0, t, 0.05);
  }
  stopSiren() { if (this.siren) { try { this.siren.o.stop(); this.siren.o2.stop(); } catch { /* */ } this.siren = null; } }
  /** Tyre squeal from filtered noise; level 0..1. */
  setSkid(level) {
    if (!this.ac) return;
    if (!this.skid) {
      const src = this.ac.createBufferSource(); src.buffer = this.noise(); src.loop = true;
      const f = this.ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 3;
      const g = this.ac.createGain(); g.gain.value = 0; src.connect(f).connect(g).connect(this.dest); src.start();
      this.skid = { src, g };
    }
    this.skid.g.gain.setTargetAtTime(this.on ? Math.min(1, level) * 0.06 : 0, this.ac.currentTime, 0.05);
  }
  stopSkid() { if (this.skid) { try { this.skid.src.stop(); } catch { /* */ } this.skid = null; } }
  /** Lift cabin hum while riding. */
  setHum(on) {
    if (!this.ac) return;
    if (on && !this.hum) {
      const o = this.ac.createOscillator(), g = this.ac.createGain(), n = this.ac.createBufferSource(), nf = this.ac.createBiquadFilter();
      o.frequency.value = 58; g.gain.value = 0; n.buffer = this.brown(); n.loop = true; nf.type = 'lowpass'; nf.frequency.value = 250;
      o.connect(g); n.connect(nf).connect(g); g.connect(this.dest); o.start(); n.start();
      g.gain.setTargetAtTime(0.05, this.ac.currentTime, 0.4); this.hum = { o, n, g };
    } else if (!on && this.hum) { const h = this.hum; this.hum = null; h.g.gain.setTargetAtTime(0, this.ac.currentTime, 0.2); setTimeout(() => { try { h.o.stop(); h.n.stop(); } catch { /* */ } }, 800); }
  }
  /**
   * Background bed for each place: 'city', 'room', 'hospital', 'garage', 'or', 'mall' or null.
   * A looping noise layer plus occasional details (distant cars, birds, PA chimes, beeps, chatter).
   */
  ambience(kind) {
    if (kind === this.ambKind) return;
    this.ambKind = kind;
    if (this.amb) { const a = this.amb; this.amb = null; clearInterval(a.timer); if (this.ac) a.g.gain.setTargetAtTime(0, this.ac.currentTime, 0.4); setTimeout(() => a.nodes.forEach(n => { try { n.stop(); } catch { /* */ } }), 1500); }
    if (!kind || !this.ac) return;
    const P = { city: [0.18, 'lowpass', 420], room: [0.05, 'lowpass', 200], hospital: [0.06, 'lowpass', 300], garage: [0.09, 'lowpass', 160], or: [0.05, 'lowpass', 260], mall: [0.1, 'bandpass', 700] }[kind];
    if (!P) return;
    const g = this.ac.createGain(), f = this.ac.createBiquadFilter(), s = this.ac.createBufferSource(), nodes = [s];
    s.buffer = this.brown(); s.loop = true; f.type = P[1]; f.frequency.value = P[2]; f.Q.value = 0.5;
    g.gain.value = 0; s.connect(f).connect(g).connect(this.dest); s.start();
    if (kind === 'hospital' || kind === 'or') { const o = this.ac.createOscillator(), og = this.ac.createGain(); o.frequency.value = 100; og.gain.value = 0.004; o.connect(og).connect(this.dest); o.start(); nodes.push(o); g.connect(og.gain); }
    g.gain.setTargetAtTime(this.on ? P[0] : 0, this.ac.currentTime, 0.8);
    const extra = () => {
      if (!this.on || this.ambKind !== kind) return;
      const r = Math.random();
      if (kind === 'city') {
        if (r < 0.35) this.burst({ dur: 2.5 + Math.random() * 2, vol: 0.05, type: 'bandpass', freq: 250, to: 600, q: 1, attack: 1.2 }); // car passing
        else if (r < 0.5) for (let i = 0; i < 3; i++) this.tone(3000 + Math.random() * 1500, 0.06, 0.008, 'sine', i * 0.12); // bird
        else if (r < 0.55) this.tone(400, 0.3, 0.012, 'square', 0.5); // far horn
      } else if (kind === 'hospital') {
        if (r < 0.3) this.tone(880, 0.09, 0.012); else if (r < 0.4) { this.tone(784, 0.4, 0.02); this.tone(659, 0.6, 0.02, 'sine', 0.35); } // PA chime
        else if (r < 0.7) this.burst({ dur: 1.4, vol: 0.02, type: 'bandpass', freq: 500, q: 3, attack: 0.5 }); // voices down the hall
      } else if (kind === 'mall') { if (r < 0.6) this.burst({ dur: 1.2, vol: 0.03, type: 'bandpass', freq: 600, q: 2.5, attack: 0.4 }); }
      else if (kind === 'garage') { if (r < 0.25) this.burst({ dur: 1.5, vol: 0.03, freq: 120, attack: 0.6 }); if (r > 0.85) this.tone(1500, 0.05, 0.006, 'sine'); } // drip
      else if (kind === 'room') { if (r < 0.15) this.burst({ dur: 3, vol: 0.015, type: 'bandpass', freq: 300, to: 500, attack: 1.5 }); } // city through the window
    };
    this.amb = { g, nodes, timer: setInterval(extra, kind === 'city' ? 1400 : 2200) };
  }
  /** Music from a file (the Artlist theme). Fades in/out; returns the element. */
  music(url, vol = 0.6, { loop = false, from = 0 } = {}) {
    if (!url) return null;
    if (this.musicEl && this.musicEl.dataset.url === url) { this.musicEl.loop = loop; this._fadeMusic(vol); return this.musicEl; }
    this.stopMusic(0.4);
    const el = new window.Audio(url); el.dataset.url = url; el.loop = loop; el.volume = 0; if (from) el.currentTime = from;
    el.play().catch(() => {}); this.musicEl = el; this._fadeMusic(this.on ? vol : 0);
    return el;
  }
  _fadeMusic(to, secs = 0.8) {
    const el = this.musicEl; if (!el) return; clearInterval(el._f);
    const from = el.volume, t0 = performance.now();
    el._f = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / (secs * 1000)); el.volume = Math.max(0, Math.min(1, from + (to - from) * k)); if (k >= 1) clearInterval(el._f); }, 40);
  }
  stopMusic(secs = 1) { const el = this.musicEl; if (!el) return; this.musicEl = null; clearInterval(el._f); const from = el.volume, t0 = performance.now(); const f = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / (secs * 1000)); el.volume = from * (1 - k); if (k >= 1) { clearInterval(f); el.pause(); } }, 40); }
  setOn(on) { this.on = on; if (this.out) this.out.gain.value = on ? 1 : 0; if (this.musicEl) this.musicEl.muted = !on; }
  /** Dialogue voice: the recorded line if there is one (Artlist voice-over), else the most natural browser voice. */
  speak(text, voice = {}) {
    this.hush();
    if (!this.on) return;
    const id = VOICE_LINES[text], url = id && VOICE_FILES[`../voices/${id}.mp3`];
    if (url) { const el = new window.Audio(url); el.volume = 0.95; el.play().catch(() => {}); this.voiceEl = el; return; }
    if (!('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = voice.rate || 1.0; u.pitch = voice.pitch || 1; u.lang = 'en-GB';
      const v = this.bestVoice(voice.pitch > 1.05 ? 'f' : voice.pitch < 0.9 ? 'm' : null); if (v) { u.voice = v; u.lang = v.lang; u.pitch = 1 + ((voice.pitch || 1) - 1) * 0.4; }
      speechSynthesis.speak(u);
    } catch { /* */ }
  }
  /** Prefer neural / premium English voices over the robotic defaults. */
  bestVoice(gender) {
    const vs = (window.speechSynthesis?.getVoices() || []).filter(v => /^en/i.test(v.lang));
    if (!vs.length) return null;
    const F = /female|samantha|serena|karen|moira|tessa|fiona|victoria|aria|jenny|sonia|libby|emma|zira|susan|kate/i, M = /male|daniel|arthur|oliver|guy|ryan|thomas|george|alex|david|mark|fred/i;
    const score = v => (/natural|neural|premium|enhanced|online/i.test(v.name) ? 6 : 0) + (/google/i.test(v.name) ? 4 : 0) + (/en-gb/i.test(v.lang) ? 1 : 0) + (gender === 'f' && F.test(v.name) && !/\bmale/i.test(v.name) ? 3 : 0) + (gender === 'm' && M.test(v.name) ? 3 : 0) - (/compact|espeak/i.test(v.name) ? 5 : 0);
    return vs.sort((a, b) => score(b) - score(a))[0];
  }
  hush() { try { speechSynthesis.cancel(); } catch { /* */ } if (this.voiceEl) { this.voiceEl.pause(); this.voiceEl = null; } }
}
export const audio = new Audio();
