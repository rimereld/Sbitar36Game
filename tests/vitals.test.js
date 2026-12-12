import { describe, it, expect } from 'vitest';
import { newVitals, damage, addHeat, tickVitals, starsLit, cooling, MAX_HEAT } from '../src/core/vitals.js';

describe('vitals and heat', () => {
  it('armor soaks most of a hit until it runs out', () => {
    const v = newVitals();
    damage(v, 20);
    expect(v.armor).toBeCloseTo(86); expect(v.health).toBeCloseTo(94);
    v.armor = 0; damage(v, 20);
    expect(v.health).toBeCloseTo(74);
  });
  it('reports a knockout at zero health', () => {
    const v = newVitals(); v.armor = 0;
    expect(damage(v, 150)).toBe(true); expect(v.health).toBe(0);
  });
  it('heat caps at five stars and cools after a clean stretch', () => {
    const v = newVitals();
    addHeat(v, 9); expect(starsLit(v)).toBe(MAX_HEAT);
    for (let i = 0; i < 100; i++) tickVitals(v, 0.1, { inCar: true, speedKmh: 50 }); // 10 s clean
    expect(v.heat).toBe(MAX_HEAT); expect(cooling(v)).toBe(false);
    for (let i = 0; i < 300; i++) tickVitals(v, 0.1, { inCar: true, speedKmh: 50 });
    expect(v.heat).toBeLessThan(MAX_HEAT); expect(cooling(v)).toBe(true);
  });
  it('speeding builds heat and stops it cooling', () => {
    const v = newVitals();
    for (let i = 0; i < 100; i++) tickVitals(v, 0.1, { inCar: true, speedKmh: 130 });
    expect(starsLit(v)).toBe(1); expect(v.calm).toBe(0);
  });
  it('health comes back slowly on foot, but not past the cap or while driving', () => {
    const v = newVitals(); v.health = 20; v.hurtT = 0;
    for (let i = 0; i < 100; i++) tickVitals(v, 0.1, { inCar: true });
    expect(v.health).toBe(20);
    for (let i = 0; i < 1000; i++) tickVitals(v, 0.1, { inCar: false });
    expect(v.health).toBe(70);
  });
});
