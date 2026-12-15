import { useEffect, useMemo, useState } from 'react';
import type { GpsFix } from './engine';

/**
 * Day or night for the screen. Dark text on a light screen reads best in daylight; at
 * night the screen must be dark, so it doesn't glare. Auto follows the sun at the
 * rider's position (no network: worked out on the phone); the rider can pin either.
 */
export type ScreenTheme = 'day' | 'night';
export type ScreenMode = 'auto' | ScreenTheme;

const MODE_KEY = 'ridecore.screen';
/** Where the sun was last worked out for: a start without GPS still knows. Rounded. */
const PLACE_KEY = 'ridecore.sunPlace';

/** The sun this far below the horizon or higher: light enough for the day screen. */
export const DAY_FROM_DEG = -2;

const RAD = Math.PI / 180;
const J2000_MS = Date.UTC(2000, 0, 1, 12);
const DAY_MS = 86_400_000;

/** The sun's height above the horizon, degrees, at a place and moment (good to about 1°). */
export function sunElevation(latitude: number, longitude: number, at: number): number {
  const d = (at - J2000_MS) / DAY_MS;
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const lambda = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const tilt = (23.439 - 0.00000036 * d) * RAD;
  const rightAscension = Math.atan2(Math.cos(tilt) * Math.sin(lambda), Math.cos(lambda));
  const declination = Math.asin(Math.sin(tilt) * Math.sin(lambda));
  const siderealDeg = (18.697374558 + 24.06570982441908 * d) * 15 + longitude;
  const hourAngle = siderealDeg * RAD - rightAscension;
  const lat = latitude * RAD;
  const sin = Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle);
  return Math.asin(Math.max(-1, Math.min(1, sin))) / RAD;
}

/** Day or night by the sun; with no place known, by the phone's clock (6 am to 6 pm). */
export function themeAt(place: { latitude: number; longitude: number } | null, at: number): ScreenTheme {
  if (!place) {
    const hour = new Date(at).getHours();
    return hour >= 6 && hour < 18 ? 'day' : 'night';
  }
  return sunElevation(place.latitude, place.longitude, at) >= DAY_FROM_DEG ? 'day' : 'night';
}

export function loadScreenMode(): ScreenMode {
  const saved = localStorage.getItem(MODE_KEY);
  return saved === 'day' || saved === 'night' ? saved : 'auto';
}

export function saveScreenMode(mode: ScreenMode): void {
  if (mode === 'auto') localStorage.removeItem(MODE_KEY);
  else localStorage.setItem(MODE_KEY, mode);
}

function loadPlace(): { latitude: number; longitude: number } | null {
  try {
    const place = JSON.parse(localStorage.getItem(PLACE_KEY) ?? 'null') as { latitude?: unknown; longitude?: unknown } | null;
    return place && typeof place.latitude === 'number' && typeof place.longitude === 'number'
      ? { latitude: place.latitude, longitude: place.longitude }
      : null;
  } catch {
    return null;
  }
}

/**
 * The screen's theme: the rider's pick, or the sun's, looked at again each minute. The
 * place is kept to a tenth of a degree (about 10 km), plenty for sunrise.
 */
export function useScreenTheme(fix: GpsFix | null, now: number) {
  const [mode, setModeState] = useState(loadScreenMode);
  const [saved] = useState(loadPlace);
  const lat = fix ? Math.round(fix.latitude * 10) / 10 : null;
  const lon = fix ? Math.round(fix.longitude * 10) / 10 : null;
  const place = useMemo(() => (lat != null && lon != null ? { latitude: lat, longitude: lon } : saved), [lat, lon, saved]);

  // Kept for the next start, which may come before a GPS fix.
  useEffect(() => {
    if (lat != null && lon != null) localStorage.setItem(PLACE_KEY, JSON.stringify({ latitude: lat, longitude: lon }));
  }, [lat, lon]);

  const minute = Math.floor(now / 60_000);
  const sun = useMemo(() => themeAt(place, minute * 60_000), [place, minute]);
  const setMode = (next: ScreenMode) => {
    saveScreenMode(next);
    setModeState(next);
  };
  return { theme: mode === 'auto' ? sun : mode, mode, setMode };
}
