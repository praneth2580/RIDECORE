import { describe, expect, it } from 'vitest';
import { sunElevation, themeAt } from './daylight';

const BENGALURU = { latitude: 12.97, longitude: 77.59 };
const OSLO = { latitude: 59.91, longitude: 10.75 };

describe('sunElevation', () => {
  it('puts the sun high over Bengaluru at noon and below the horizon at midnight (IST is UTC+5:30)', () => {
    expect(sunElevation(BENGALURU.latitude, BENGALURU.longitude, Date.UTC(2026, 2, 21, 6, 30))).toBeGreaterThan(70);
    expect(sunElevation(BENGALURU.latitude, BENGALURU.longitude, Date.UTC(2026, 2, 20, 18, 30))).toBeLessThan(-60);
  });

  it('matches the equinox: about 90° minus the latitude at local noon', () => {
    // Oslo's solar noon on 20 March is near 11:22 UTC.
    expect(sunElevation(OSLO.latitude, OSLO.longitude, Date.UTC(2026, 2, 20, 11, 22))).toBeCloseTo(90 - OSLO.latitude, 0);
  });
});

describe('themeAt', () => {
  it('follows the sun round sunrise in Bengaluru (about 06:25 IST in mid-December)', () => {
    expect(themeAt(BENGALURU, Date.UTC(2026, 11, 15, 0, 15))).toBe('night'); // 05:45 IST
    expect(themeAt(BENGALURU, Date.UTC(2026, 11, 15, 1, 15))).toBe('day'); // 06:45 IST
  });

  it('falls back to the clock with no place', () => {
    expect(themeAt(null, new Date(2026, 11, 15, 12).getTime())).toBe('day');
    expect(themeAt(null, new Date(2026, 11, 15, 23).getTime())).toBe('night');
  });
});
