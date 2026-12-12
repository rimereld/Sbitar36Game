// Mission system: each day is a mission with a title, a briefing, ordered objectives (each with a
// GPS target), and a reward. Scenes report what happened with game.missions.event('id').
import { grant } from './progress.js';

const FIRST = {
  code: 'MISSION 01', title: 'A Healthy Start',
  intro: '07:30. Your alarm rings in a small flat above the Corniche. Today you start as a resident at Sbitar 36, the oldest public hospital in Dar Lbida. The head doctor is expecting you at 08:00. Don’t be late.',
  objectives: [
    { id: 'kit', text: 'Pick up your stethoscope and hospital badge from the desk' },
    { id: 'leave', text: 'Leave the apartment: take the lift or the stairs' },
    { id: 'drive', text: 'Drive to Sbitar 36', gps: 'hospital' },
    { id: 'enter', text: 'Enter the hospital', gps: 'hospital' },
    { id: 'chief', text: 'Meet the head doctor and get your first patient' },
    { id: 'patients', text: 'Treat your first patient in Theatre 1' },
  ],
  reward: { xp: 250, rep: 3, money: 200, knowledge: 3 },
};

/** Today's mission: the hand-written first day, then one built from the story or free-play shift. */
export function missionFor(day, shift) {
  const n = shift.missions.length;
  const def = day === 1 ? FIRST : {
    code: `MISSION ${String(day).padStart(2, '0')}`, title: (shift.title || '').replace(/^Day \d+ · /, '') || 'Another shift',
    intro: shift.morning,
    objectives: [
      { id: 'leave', text: 'Leave the apartment' },
      { id: 'enter', text: 'Get to Sbitar 36 and walk in', gps: 'hospital' },
      { id: 'chief', text: 'Hear today’s briefing from the staff' },
      { id: 'patients', text: n > 1 ? `Treat all ${n} patients` : 'Treat your patient' },
      { id: 'home', text: 'Go home and rest', gps: 'home' },
    ],
    reward: { xp: 120 + 60 * n, rep: 2, money: 100, knowledge: 2 },
  };
  return { ...def, objectives: def.objectives.map(o => ({ ...o, done: false })), done: false };
}

export class Missions {
  constructor(game) { this.game = game; }
  get m() { return this.game.shift?.mission || null; }
  current() { return this.m?.objectives.find(o => !o.done) || null; }
  /** Something happened in the world. Ticks the matching objective; completes the mission when all are done. */
  event(id) {
    const m = this.m; if (!m || m.done) return;
    const o = m.objectives.find(x => x.id === id && !x.done); if (!o) return;
    // anything before it is implied (you can't enter the hospital without having left home)
    for (const x of m.objectives) { if (x === o) break; x.done = true; }
    o.done = true;
    this.game.hud?.flashObjective();
    if (m.objectives.every(x => x.done)) this.complete();
  }
  complete() {
    const m = this.m, g = this.game; m.done = true;
    const r = grant(g.career, m.reward); g.career.missionsDone = (g.career.missionsDone || 0) + 1; g.save();
    g.hud?.missionComplete(m, r);
  }
}
