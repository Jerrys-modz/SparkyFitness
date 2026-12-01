import type { TFunction } from 'i18next';
import { translateForTest } from '@/tests/mocks/reactI18next';
import { milestoneProgressText, milestoneTitle } from '@/utils/milestoneCopy';

const t = translateForTest as unknown as TFunction;

describe('milestoneTitle', () => {
  it.each([
    ['logging_streak_7', '7-day logging streak'],
    ['days_logged_1000', '1000 days logged'],
    ['first_workout', 'First workout'],
    ['workouts_50', '50 workouts'],
    ['first_strength_pr', 'First strength record'],
    ['first_half_marathon', 'First half marathon'],
    ['first_16h_fast', 'First 16-hour fast'],
    ['medication_streak_30', 'Every dose taken 30 days in a row'],
    ['first_challenge_won', 'First challenge won'],
  ])('names %s', (id, text) => {
    expect(milestoneTitle(t, id, 'km', 'en')).toBe(text);
  });

  it('names a running total in the account unit', () => {
    expect(milestoneTitle(t, 'running_km_500', 'km', 'en')).toBe(
      '500 km run in total'
    );
    expect(milestoneTitle(t, 'running_km_500', 'miles', 'en')).toBe(
      '311 mi run in total'
    );
  });

  it('falls back to the id for one this build does not know', () => {
    expect(milestoneTitle(t, 'from_a_later_catalog', 'km', 'en')).toBe(
      'from_a_later_catalog'
    );
  });
});

describe('milestoneProgressText', () => {
  const group = (value: number | null, threshold = 30) => ({
    group: 'g',
    value,
    next: { id: 'x', threshold },
  });

  it('counts toward the target, never past it', () => {
    expect(
      milestoneProgressText(t, group(12), 'logging_streak_days', 'km', 'en')
    ).toBe('12 of 30');
    expect(
      milestoneProgressText(t, group(45), 'logging_streak_days', 'km', 'en')
    ).toBe('30 of 30');
  });

  it('shows the longest run and fast so far', () => {
    expect(
      milestoneProgressText(t, group(7200, 10000), 'longest_run_m', 'km', 'en')
    ).toBe('Longest run so far: 7.2 km');
    expect(
      milestoneProgressText(
        t,
        group(14.5, 16),
        'longest_fast_hours',
        'km',
        'en'
      )
    ).toBe('Longest fast so far: 14.5 h');
  });

  it('says nothing when the number is unknown or all are earned', () => {
    expect(
      milestoneProgressText(t, group(null), 'workouts', 'km', 'en')
    ).toBeNull();
    expect(
      milestoneProgressText(
        t,
        { group: 'g', value: 5, next: null },
        'workouts',
        'km',
        'en'
      )
    ).toBeNull();
  });
});
