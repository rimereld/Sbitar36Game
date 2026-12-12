import { describe, it, expect } from 'vitest';
import { levelFor, xpFor, levelProgress, grant } from '../src/core/progress.js';
import { missionFor, Missions } from '../src/core/missions.js';

describe('progression', () => {
  it('levels grow with the square root of XP', () => {
    expect(levelFor(0)).toBe(1); expect(levelFor(99)).toBe(1); expect(levelFor(100)).toBe(2); expect(levelFor(400)).toBe(3);
    expect(xpFor(levelFor(950))).toBeLessThanOrEqual(950);
    expect(levelProgress(250)).toBeGreaterThan(0); expect(levelProgress(250)).toBeLessThan(1);
  });
  it('grant reports level-ups and clamps stats', () => {
    const c = { rep: 98, money: 0 };
    const r = grant(c, { xp: 120, rep: 10, money: 50, knowledge: 3 });
    expect(r.levelUp).toBe(true); expect(c.rep).toBe(100); expect(c.money).toBe(50); expect(c.knowledge).toBe(3);
  });
});

describe('missions', () => {
  const shift = { title: 'Day 2 · Glass and nerves', morning: 'x', missions: [{}, {}] };
  it('day 1 is the scripted first mission; later days are built from the shift', () => {
    expect(missionFor(1, shift).title).toBe('A Healthy Start');
    const m2 = missionFor(2, shift); expect(m2.title).toBe('Glass and nerves'); expect(m2.objectives.some(o => o.text.includes('2 patients'))).toBe(true);
  });
  it('events tick objectives in order and complete the mission with a reward', () => {
    const game = { shift: { mission: missionFor(1, shift) }, career: { rep: 50, money: 0 }, save() {}, hud: { flashObjective() {}, missionComplete(m, r) { this.done = r; } } };
    const M = new Missions(game);
    expect(M.current().id).toBe('kit');
    M.event('enter'); // entering the hospital implies the earlier steps
    expect(M.current().id).toBe('chief');
    M.event('chief'); M.event('patients');
    expect(game.shift.mission.done).toBe(true); expect(game.career.xp).toBe(250); expect(game.hud.done.levelUp).toBe(true);
  });
});
