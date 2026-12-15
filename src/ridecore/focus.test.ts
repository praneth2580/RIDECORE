import { describe, expect, it } from 'vitest';
import { stepIndex } from './focus';

describe('stepIndex', () => {
  it('starts at the first key going down, the last going up', () => {
    expect(stepIndex(-1, 1, 5)).toBe(0);
    expect(stepIndex(-1, -1, 5)).toBe(4);
  });

  it('moves one along and stops at the ends, without wrapping', () => {
    expect(stepIndex(2, 1, 5)).toBe(3);
    expect(stepIndex(4, 1, 5)).toBe(4);
    expect(stepIndex(0, -1, 5)).toBe(0);
  });

  it('has nowhere to go on a screen with no keys', () => {
    expect(stepIndex(-1, 1, 0)).toBe(-1);
  });
});
