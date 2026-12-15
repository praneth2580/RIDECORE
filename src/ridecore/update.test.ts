import { describe, expect, it } from 'vitest';
import { compareVersions, parseLatest, SITE_URL, updateWords } from './update';

/** download/latest.json as the Pages workflow writes it for a RIDECORE release. */
const LATEST = {
  version: '3.2.0',
  tag: 'ridecore-v3.2.0',
  apk: 'download/ridecore-3.2.0.apk',
  apkName: 'ridecore-3.2.0.apk',
  size: 10_444_761,
  notes: '## The dash over the map\n\n- The map fills the screen\n- **Updates** from Settings\n\n3\n4\n5\n6',
  publishedAt: '2026-12-15T10:00:00Z',
  releaseUrl: 'https://github.com/praneth2580/RIDECORE/releases/tag/ridecore-v3.2.0',
};

describe('parseLatest', () => {
  it('reads the website copy of a release, the APK from the website', () => {
    expect(parseLatest(LATEST)).toEqual({
      version: '3.2.0',
      apkUrl: `${SITE_URL}download/ridecore-3.2.0.apk`,
      apkName: 'ridecore-3.2.0.apk',
      sizeBytes: 10_444_761,
      notes: ['The dash over the map', 'The map fills the screen', 'Updates from Settings', '3', '4'],
    });
  });

  it('refuses what it cannot install', () => {
    expect(parseLatest(null)).toBeNull();
    expect(parseLatest({ ...LATEST, version: 'ridecore-v3.2.0' })).toBeNull();
    expect(parseLatest({ ...LATEST, apk: 'https://example.com/evil.apk' })).toBeNull();
    expect(parseLatest({ ...LATEST, apk: 'download/../x.apk' })).toBeNull();
  });
});

describe('compareVersions', () => {
  it('compares numerically', () => {
    expect(compareVersions('3.10.0', '3.9.0')).toBeGreaterThan(0);
    expect(compareVersions('3.1.0', '3.1.0')).toBe(0);
    expect(compareVersions('3.0.9', '3.1.0')).toBeLessThan(0);
  });
});

describe('updateWords', () => {
  const release = parseLatest(LATEST)!;
  it('says what the key does next, in a word or two', () => {
    expect(updateWords({ state: 'idle', current: '3.1.0' })).toBe('Tap to check');
    expect(updateWords({ state: 'found', current: '3.1.0', release })).toBe('Get 3.2.0');
    expect(updateWords({ state: 'getting', current: '3.1.0', release, bytes: 5, total: 10 })).toBe('50%');
    expect(updateWords({ state: 'latest', current: '3.2.0' })).toBe('Up to date');
    expect(updateWords({ state: 'phone-only' })).toBe('Phone only');
  });
});
