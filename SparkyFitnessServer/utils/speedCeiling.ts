/**
 * Whether covering `meters` in `seconds` is faster than `maxSpeedMps`. A speed
 * exactly at the ceiling is allowed; one that is not a number counts as faster.
 */
export function aboveSpeedCeiling(
  meters: number,
  seconds: number,
  maxSpeedMps: number
): boolean {
  return !(meters / seconds <= maxSpeedMps);
}
