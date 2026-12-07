import { describe, it, expect } from 'vitest';
import { SurgerySim } from '../src/surgery/surgerySim.js';
import { CASES } from '../src/surgery/cases.js';
import { resample, zig } from '../src/surgery/geometry.js';
import { CprSim, PushDetector } from '../src/cpr/cprSim.js';
import { collideBoxes, collideCircle, stepCar } from '../src/world/physics.js';
import { generateCity, route, nearestNode, onRoad, N } from '../src/world/cityGen.js';
import { punctuality, surgeryReward, applyEffects, freePlayDay, rankFor } from '../src/core/career.js';
import { DAYS } from '../src/data/story.js';

const F = { w: 1, h: 1, U: 1 };
const idle = { nx: 0, ny: 0, inField: false, down: false, pressed: false, tool: null };

describe('surgery rules', () => {
  it('holding gauze on the wound completes the first arm step', () => {
    const s = new SurgerySim(CASES.arm), inp = { nx: 0.5, ny: 0.49, inField: true, down: true, pressed: false, tool: 'gauze' };
    for (let i = 0; i < 40; i++) s.update(0.1, inp, F);
    expect(s.done).toBe(1);
  });
  it('the wrong instrument costs stability and counts a mistake', () => {
    const s = new SurgerySim(CASES.arm), S0 = s.S;
    const ev = s.update(0.016, { nx: 0.5, ny: 0.5, inField: true, down: true, pressed: true, tool: 'scalpel' }, F);
    expect(ev.some(e => e.type === 'hurt')).toBe(true);
    expect(s.err).toBe(1); expect(s.S).toBeLessThan(S0);
  });
  it('an untreated patient eventually crashes', () => {
    const s = new SurgerySim(CASES.arm);
    for (let i = 0; i < 2000 && !s.over; i++) s.update(0.1, idle, F);
    expect(s.over).toBe(true); expect(s.win).toBe(false);
  });
  it('tracing a full path completes a trace step', () => {
    const s = new SurgerySim(CASES.arm); s.done = 1; const st = s.step;
    for (const p of st.path) s.update(0.016, { nx: p.x, ny: p.y, inField: true, down: true, pressed: false, tool: 'swab' }, F);
    expect(s.done).toBe(2);
  });
  it('perks change difficulty', () => {
    expect(new SurgerySim(CASES.arm, { bleed: 0.5 }).bleedRate()).toBeCloseTo(CASES.arm.bleed[0] * 0.5);
  });
  it('zig-zag stitches resample into evenly spaced checkpoints', () => {
    const pts = resample(zig([0, 0], [1, 0], 4, 0.1), 0.05);
    expect(pts.length).toBeGreaterThan(20);
  });
});

describe('CPR', () => {
  it('follows the life-support sequence and rewards a good rhythm', () => {
    const c = new CprSim(); c.choose('check', true); c.choose('call', true);
    let t = 0; for (let i = 0; i < 30; i++) c.compress(t += 60 / 110);
    expect(c.phase).toBe('breaths1'); c.breath(); c.breath();
    for (let i = 0; i < 30; i++) c.compress(t += 60 / 110);
    c.placePad(0); c.placePad(1); c.shock();
    for (let i = 0; i < 30; i++) c.compress(t += 60 / 110);
    expect(c.phase).toBe('done'); expect(c.quality()).toBeGreaterThan(0.9); expect(c.success()).toBe(true);
  });
  it('a rhythm that is too slow fails', () => {
    const c = new CprSim(); c.phase = 'compress1'; let t = 0;
    for (let i = 0; i < 30; i++) c.compress(t += 1);
    expect(c.quality()).toBeLessThan(0.1);
  });
  it('detects pushes from a hand moving up and down', () => {
    const d = new PushDetector(0.03); let n = 0;
    for (let i = 0; i < 200; i++) if (d.feed(0.5 + Math.sin(i / 5) * 0.06)) n++;
    expect(n).toBeGreaterThan(4);
  });
});

describe('world', () => {
  const city = generateCity(36);
  it('the hospital is reachable from home on the road grid', () => {
    const p = route(nearestNode(city.home.car.x, city.home.car.z), nearestNode(city.hospital.parking.x, city.hospital.parking.z));
    expect(p.length).toBeGreaterThan(2);
  });
  it('home spawn is on a road and inside the map', () => {
    expect(onRoad(city.home.car.x, city.home.car.z)).toBe(true);
    const [i, j] = nearestNode(city.home.car.x, city.home.car.z); expect(i).toBeLessThanOrEqual(N); expect(j).toBeGreaterThanOrEqual(0);
  });
  it('no building blocks a road', () => {
    for (const b of city.colliders) expect(onRoad((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)).toBe(false);
  });
  it('walls push you out', () => {
    const o = { x: 1, z: 0.5 }; collideBoxes(o, 0.5, [{ x0: 0, x1: 2, z0: 0, z1: 0.8 }]); expect(o.z).toBeGreaterThan(0.8);
    const a = { x: 0, z: 0 }; expect(collideCircle(a, 1, { x: 1, z: 0 }, 1)).toBeGreaterThan(0);
  });
  it('a car accelerates forward and turns with steering', () => {
    const c = { x: 0, z: 0, heading: 0, speed: 0 };
    for (let i = 0; i < 60; i++) stepCar(c, { throttle: true, steer: 0 }, 1 / 30);
    expect(c.z).toBeGreaterThan(5); expect(c.speed).toBeGreaterThan(5);
    stepCar(c, { throttle: true, steer: 1 }, 0.5); expect(c.heading).toBeGreaterThan(0);
  });
});

describe('career and story', () => {
  it('lateness costs reputation unless excused by an emergency', () => {
    expect(punctuality(8 * 60 - 1).rep).toBe(2);
    expect(punctuality(8 * 60 + 10).rep).toBeLessThan(0);
    expect(punctuality(8 * 60 + 10, true).rep).toBe(0);
  });
  it('better surgery pays more', () => {
    expect(surgeryReward(1000, { win: true, stars: 3, err: 0 }).money).toBeGreaterThan(surgeryReward(1000, { win: true, stars: 1, err: 2 }).money);
    expect(surgeryReward(1000, { win: false }).rep).toBeLessThan(0);
  });
  it('effects update reputation within 0–100 and set flags', () => {
    const c = { rep: 98, money: 0, flags: {}, trust: {} }; applyEffects(c, { rep: 10, flag: 'x', trust: { reda: 2 } });
    expect(c.rep).toBe(100); expect(c.flags.x).toBe(true); expect(c.trust.reda).toBe(2); expect(rankFor(c.rep)).toBe('Chief resident');
  });
  it('every story day has missions with known cases and scripts that run', () => {
    for (const d of Object.values(DAYS)) {
      expect(d.missions.length).toBeGreaterThan(0);
      for (const m of d.missions) expect(CASES[m.caseId]).toBeTruthy();
      expect(d.arrive({ late: 0, flags: {}, rep: 50 }).length).toBeGreaterThan(0);
      expect(d.done({ flags: {}, rep: 70 }).length).toBeGreaterThan(0);
    }
  });
  it('free play is deterministic per day', () => {
    expect(freePlayDay(9)).toEqual(freePlayDay(9));
  });
});
