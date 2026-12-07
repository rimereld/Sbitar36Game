// CPR rules (pure, unit-tested). Follows the adult basic-life-support sequence:
// check response → call 15 & ask for a defibrillator (AED) → 30 compressions : 2 breaths
// → AED arrives → pads → shock → resume compressions until the ambulance takes over.

export const RATE_MIN = 100, RATE_MAX = 120;
export const PHASES = ['check', 'call', 'compress1', 'breaths1', 'compress2', 'pads', 'shock', 'compress3', 'done'];

export class CprSim {
  constructor() {
    this.phase = 'check';
    this.count = 0;
    this.times = [];
    this.good = 0;
    this.total = 0;
    this.rate = 0;
    this.breaths = 0;
    this.pads = [false, false];
    this.mistakes = 0;
    this.t = 0;
  }
  /** Register one chest compression at time `t` (seconds). Returns the instantaneous rate. */
  compress(t) {
    if (!this.phase.startsWith('compress')) return 0;
    const last = this.times.at(-1);
    this.times.push(t);
    this.count++;
    if (last !== undefined) {
      const r = 60 / Math.max(0.05, t - last);
      this.rate = this.rate ? this.rate * 0.6 + r * 0.4 : r;
      this.total++;
      if (r >= RATE_MIN - 4 && r <= RATE_MAX + 4) this.good++;
    }
    if (this.count >= 30) this.next();
    return this.rate;
  }
  quality() { return this.total ? this.good / this.total : 0; }
  breath() { if (this.phase !== 'breaths1') return; this.breaths++; if (this.breaths >= 2) this.next(); }
  placePad(i) { if (this.phase !== 'pads') return; this.pads[i] = true; if (this.pads.every(Boolean)) this.next(); }
  /** Answer the decision steps. Wrong answers are counted but you continue (and learn). */
  choose(phase, correct) { if (this.phase !== phase) return; if (!correct) this.mistakes++; this.next(); }
  shock() { if (this.phase === 'shock') this.next(); }
  next() {
    const i = PHASES.indexOf(this.phase);
    this.phase = PHASES[Math.min(PHASES.length - 1, i + 1)];
    if (this.phase.startsWith('compress')) { this.count = 0; this.times = []; this.rate = 0; }
  }
  /** Return of circulation if the compressions were mostly at the right rate. */
  success() { return this.quality() >= 0.5 && this.mistakes <= 1; }
}

/**
 * Turns a stream of hand heights (0 top .. 1 bottom of the camera image) into
 * compressions: one push = the hand moving down then back up by at least `amp`.
 */
export class PushDetector {
  constructor(amp = 0.035) { this.amp = amp; this.state = 'up'; this.lo = null; this.hi = null; }
  feed(y) {
    if (y == null) return false;
    if (this.lo === null) { this.lo = this.hi = y; return false; }
    if (this.state === 'up') {
      this.hi = Math.min(this.hi, y);
      if (y > this.hi + this.amp) { this.state = 'down'; this.lo = y; return true; }
    } else {
      this.lo = Math.max(this.lo, y);
      if (y < this.lo - this.amp) { this.state = 'up'; this.hi = y; }
    }
    return false;
  }
}
