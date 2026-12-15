import { describe, expect, it } from 'vitest';
import { MOVING_KMH, STOPPED, STOPPED_KMH, UNKNOWN_RELEASE_MS, stepRiding } from './riding';

describe('stepRiding', () => {
  it('starts riding at the moving speed, not below it', () => {
    expect(stepRiding(STOPPED, MOVING_KMH - 0.5, 1).riding).toBe(false);
    expect(stepRiding(STOPPED, MOVING_KMH, 1).riding).toBe(true);
  });

  it('keeps riding between the two speeds, so a walking pace never flickers', () => {
    const riding = stepRiding(STOPPED, 30, 1);
    expect(stepRiding(riding, (MOVING_KMH + STOPPED_KMH) / 2, 2).riding).toBe(true);
    expect(stepRiding(riding, STOPPED_KMH, 2).riding).toBe(false);
  });

  it('holds through a short loss of speed, then lets go', () => {
    const riding = stepRiding(STOPPED, 40, 1_000);
    expect(stepRiding(riding, null, 1_000 + UNKNOWN_RELEASE_MS).riding).toBe(true);
    expect(stepRiding(riding, null, 1_001 + UNKNOWN_RELEASE_MS).riding).toBe(false);
  });
});
