import { describe, it, expect } from 'vitest';
import { daylightAt, parseTime, KEYS } from '../src/world/daylight.js';

const lum = hex => 0.2126 * ((hex >> 16) & 255) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255);

describe('day/night cycle', () => {
  it('noon is brighter than midnight, and lamps are off at noon and on at night', () => {
    const noon = daylightAt(12 * 60), night = daylightAt(23 * 60);
    expect(noon.sunIntensity).toBeGreaterThan(night.sunIntensity * 4);
    expect(lum(noon.top)).toBeGreaterThan(lum(night.top));
    expect(noon.lamps).toBe(0); expect(night.lamps).toBe(1);
    expect(noon.isNight).toBe(false); expect(night.isNight).toBe(true);
  });

  it('keeps the original golden-hour look at the morning commute keyframe', () => {
    const d = daylightAt(KEYS.find(k => k.t === 470).t);
    expect(d.top).toBe(0x3a4f8f); expect(d.mid).toBe(0xf08a6a); expect(d.sunIntensity).toBeCloseTo(2.6);
  });

  it('wraps around midnight without a jump', () => {
    const a = daylightAt(1439.9), b = daylightAt(0), c = daylightAt(1440);
    expect(Math.abs(a.sunIntensity - b.sunIntensity)).toBeLessThan(0.01);
    expect(c.minutes).toBe(0);
    expect(daylightAt(-60).minutes).toBe(23 * 60);
  });

  it('gives finite values and a light above the horizon at every minute', () => {
    for (let m = 0; m < 1440; m += 7) {
      const d = daylightAt(m);
      for (const v of [...d.sunDir, d.sunIntensity, d.hemiIntensity, d.fogNear, d.fogFar, d.lamps]) expect(Number.isFinite(v)).toBe(true);
      expect(d.sunDir[1]).toBeGreaterThan(0);
      expect(d.fogFar).toBeGreaterThan(d.fogNear);
    }
  });

  it('sun moves from east in the morning to west in the evening', () => {
    expect(daylightAt(8 * 60).sunDir[0]).toBeGreaterThan(0);
    expect(daylightAt(19 * 60).sunDir[0]).toBeLessThan(0);
  });

  it('parses HH:MM test overrides', () => {
    expect(parseTime('21:30')).toBe(1290);
    expect(parseTime('7:05')).toBe(425);
    expect(parseTime('25:00')).toBeNull(); expect(parseTime(null)).toBeNull();
  });
});
