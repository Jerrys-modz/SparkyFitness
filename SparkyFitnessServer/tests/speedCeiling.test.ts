import { describe, it, expect } from 'vitest';
import { aboveSpeedCeiling } from '../utils/speedCeiling.js';

describe('aboveSpeedCeiling', () => {
  it('allows a speed up to the ceiling and refuses one above it', () => {
    expect(aboveSpeedCeiling(3000, 250, 12)).toBe(false);
    expect(aboveSpeedCeiling(5000, 2, 12)).toBe(true);
    expect(aboveSpeedCeiling(5000, 2, Infinity)).toBe(false);
  });

  it('counts a speed that cannot be worked out as too fast', () => {
    expect(aboveSpeedCeiling(1000, 0, 12)).toBe(true);
    expect(aboveSpeedCeiling(0, 0, 12)).toBe(true);
  });
});
