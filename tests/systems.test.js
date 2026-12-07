import { describe, it, expect } from 'vitest';
import { lightState, canGo, canWalk, CYCLE } from '../src/world/trafficLights.js';
import { laneEntry, laneExit } from '../src/world/npcs.js';
import { stepCar, bounce, collideBoxes } from '../src/world/physics.js';
import { selector, sequence, cond, act, S, F, R } from '../src/ai/bt.js';
import { LANE, roadC } from '../src/world/cityGen.js';

describe('traffic lights', () => {
  it('never give green to both directions, and pedestrians only cross stopped traffic', () => {
    for (let t = 0; t < CYCLE * 2; t += 0.25) {
      expect(canGo(2, 3, 'x', t) && canGo(2, 3, 'z', t)).toBe(false);
      if (canWalk(2, 3, 'z', t)) expect(canGo(2, 3, 'z', t)).toBe(false);
    }
  });
  it('cycles through every phase', () => {
    const seen = new Set(); for (let t = 0; t < CYCLE; t += 0.5) { const s = lightState(1, 1, t); seen.add(s.axis + s.amber); }
    expect(seen.size).toBe(4);
  });
});

describe('lanes (drive on the right)', () => {
  it('a car heading +z keeps to the -x side of the road', () => {
    const [x] = laneEntry(2, 2, 1); expect(x).toBeCloseTo(roadC(2) - LANE);
    const [x2] = laneExit(2, 2, 3); expect(x2).toBeCloseTo(roadC(2) + LANE);
  });
});

describe('car physics', () => {
  it('the handbrake makes the car slide sideways (drift) more than normal grip', () => {
    const run = hb => { const c = { x: 0, z: 0, heading: 0, speed: 20 }; for (let i = 0; i < 30; i++) stepCar(c, { throttle: true, steer: 1, handbrake: hb }, 1 / 60); return Math.abs(c.slip); };
    expect(run(true)).toBeGreaterThan(run(false));
  });
  it('hitting a wall removes the velocity into the wall', () => {
    const c = { x: 0, z: 1.5, heading: 0, speed: 15, vx: 0, vz: 15 };
    const before = { x: c.x, z: c.z }; collideBoxes(c, 1.9, [{ x0: -5, x1: 5, z0: 2, z1: 6 }]);
    const impact = bounce(c, before);
    expect(impact).toBeGreaterThan(10); expect(c.vz).toBeLessThanOrEqual(0);
  });
});

describe('behaviour tree', () => {
  it('selector falls through failures; sequence stops at the first failure', () => {
    const log = [];
    const tree = selector(sequence(cond(() => false), act(() => log.push('never'))), sequence(cond(() => true), act(() => { log.push('ran'); return R; })));
    expect(tree({}, {})).toBe(R); expect(log).toEqual(['ran']);
    expect(selector(cond(() => false))({}, {})).toBe(F);
    expect(sequence(cond(() => true), act(() => {}))({}, {})).toBe(S);
  });
});
