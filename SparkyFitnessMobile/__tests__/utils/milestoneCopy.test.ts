import type { TFunction } from 'i18next';
import i18n, { initializeI18n } from '../../src/localization/i18n';
import {
  milestoneProgressText,
  milestoneTitle,
} from '../../src/utils/milestoneCopy';
import { closestMilestone } from '../../src/components/milestones/NextMilestoneCard';

let t: TFunction;

beforeAll(async () => {
  await initializeI18n('en');
  t = i18n.t.bind(i18n) as TFunction;
});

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
    expect(milestoneTitle(t, id, 'km')).toBe(text);
  });

  it('names a running total in the account unit', () => {
    expect(milestoneTitle(t, 'running_km_500', 'km')).toBe(
      '500 km run in total'
    );
    expect(milestoneTitle(t, 'running_km_500', 'miles')).toBe(
      '311 mi run in total'
    );
  });

  it('falls back to the id for one this app does not know', () => {
    expect(milestoneTitle(t, 'something_new', 'km')).toBe('something_new');
  });
});

describe('milestoneProgressText', () => {
  it('counts toward the target, never past it', () => {
    expect(milestoneProgressText(t, 'logging_streak', 12, 30, 'km')).toBe(
      '12 of 30'
    );
    expect(milestoneProgressText(t, 'logging_streak', 45, 30, 'km')).toBe(
      '30 of 30'
    );
  });

  it('shows the longest run and fast so far', () => {
    expect(milestoneProgressText(t, 'race_distance', 7200, 10000, 'km')).toBe(
      'Longest run so far: 7.2 km'
    );
    expect(milestoneProgressText(t, 'long_fast', 14.5, 16, 'km')).toBe(
      'Longest fast so far: 14.5 h'
    );
  });

  it('says nothing when the number is unknown', () => {
    expect(milestoneProgressText(t, 'workouts', null, 10, 'km')).toBeNull();
  });
});

describe('closestMilestone', () => {
  const group = (id: string, progress: number, next = true) => ({
    group: id,
    earned: 0,
    total: 2,
    next: next ? { id: `${id}_x`, threshold: 10 } : null,
    value: progress * 10,
    progress,
  });

  it('picks the group with the most progress that is not complete', () => {
    expect(
      closestMilestone([
        group('a', 0.2),
        group('b', 1, false),
        group('c', 0.7),
        group('d', 0),
      ])?.group
    ).toBe('c');
  });

  it('is null until something has progress', () => {
    expect(closestMilestone([group('a', 0)])).toBeNull();
  });
});
