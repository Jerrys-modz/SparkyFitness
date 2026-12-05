import { describe, expect, it } from 'vitest';
import {
  dayStreaks,
  evaluateMilestones,
  MILESTONE_GROUPS,
  MILESTONES,
  milestoneFeature,
  weekStreaks,
  isFeatureKey,
} from '@workspace/shared';

describe('milestone catalog', () => {
  it('has unique ids, known groups and ascending thresholds per group', () => {
    const ids = MILESTONES.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    const groups = new Set<string>(MILESTONE_GROUPS.map((g) => g.id));
    for (const group of groups) {
      const thresholds = MILESTONES.filter((m) => m.group === group).map(
        (m) => m.threshold
      );
      expect(thresholds.length).toBeGreaterThan(0);
      expect([...thresholds].sort((a, b) => a - b)).toEqual(thresholds);
    }
    for (const m of MILESTONES) expect(groups.has(m.group)).toBe(true);
    for (const g of MILESTONE_GROUPS) {
      if ('feature' in g) expect(isFeatureKey(g.feature)).toBe(true);
    }
  });

  it('ties medication, oral care and mindfulness milestones to their features', () => {
    expect(milestoneFeature('medication_streak_30')).toBe('medications');
    expect(milestoneFeature('brushing_streak_30')).toBe('oralCare');
    expect(milestoneFeature('mindfulness_minutes_100')).toBe('mindfulness');
    expect(milestoneFeature('first_10k')).toBeUndefined();
  });
});

describe('evaluateMilestones', () => {
  it('earns every threshold the best value reaches and points at the next', () => {
    const result = evaluateMilestones(
      { logging_streak_days: { best: 45, current: 12 } },
      []
    );
    expect(result.newlyEarned).toEqual([
      { id: 'logging_streak_7', value: 45 },
      { id: 'logging_streak_30', value: 45 },
    ]);
    const group = result.groups.find((g) => g.group === 'logging_streak');
    expect(group).toMatchObject({
      earned: 2,
      total: 4,
      next: { id: 'logging_streak_100', threshold: 100 },
      value: 12,
    });
    expect(group?.progress).toBeCloseTo(0.12);
  });

  it('keeps recorded milestones earned and never repeats them', () => {
    const result = evaluateMilestones({ workouts: { best: 0 } }, [
      'first_workout',
    ]);
    expect(result.newlyEarned).toEqual([]);
    const group = result.groups.find((g) => g.group === 'workouts');
    expect(group).toMatchObject({ earned: 1, next: { id: 'workouts_10' } });
  });

  it('leaves a group without stats unearned and unknown', () => {
    const result = evaluateMilestones({}, []);
    expect(result.newlyEarned).toEqual([]);
    const group = result.groups.find((g) => g.group === 'race_distance');
    expect(group).toMatchObject({ value: null, progress: 0, earned: 0 });
  });

  it('marks a finished group complete', () => {
    const result = evaluateMilestones({ challenges_won: { best: 3 } }, []);
    const group = result.groups.find((g) => g.group === 'challenges_won');
    expect(group).toMatchObject({ next: null, progress: 1, earned: 1 });
  });

  it('leaves out groups that are not shown', () => {
    const result = evaluateMilestones(
      { brushing_streak_days: { best: 40, current: 40 } },
      [],
      (group) => !('feature' in group)
    );
    expect(result.newlyEarned).toEqual([]);
    expect(result.groups.some((g) => g.group === 'brushing_streak')).toBe(
      false
    );
  });

  it('counts the race distances in metres', () => {
    const result = evaluateMilestones({ longest_run_m: { best: 21100 } }, []);
    expect(result.newlyEarned.map((m) => m.id)).toEqual([
      'first_5k',
      'first_10k',
      'first_half_marathon',
    ]);
  });
});

describe('dayStreaks', () => {
  it('finds the longest run ever and the run ending today', () => {
    const days = [
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
      '2026-01-05',
      '2026-01-06',
    ];
    expect(dayStreaks(days, '2026-01-06')).toEqual({ best: 3, current: 2 });
  });

  it('keeps the current run while today is still open', () => {
    expect(dayStreaks(['2026-01-04', '2026-01-05'], '2026-01-06')).toEqual({
      best: 2,
      current: 2,
    });
    expect(dayStreaks(['2026-01-03'], '2026-01-06')).toEqual({
      best: 1,
      current: 0,
    });
  });

  it('ignores duplicates and days after today', () => {
    expect(
      dayStreaks(['2026-01-05', '2026-01-05', '2026-01-07'], '2026-01-06')
    ).toEqual({ best: 1, current: 1 });
  });
});

describe('weekStreaks', () => {
  it('counts weeks in a row with any day, from Monday', () => {
    // Mondays: 2026-01-05, 2026-01-12, 2026-01-19, 2026-01-26.
    const days = ['2026-01-06', '2026-01-14', '2026-01-25'];
    expect(weekStreaks(days, '2026-01-27')).toEqual({ best: 3, current: 3 });
  });

  it('keeps the current run while this week is still empty', () => {
    expect(weekStreaks(['2026-01-14', '2026-01-21'], '2026-01-26')).toEqual({
      best: 2,
      current: 2,
    });
    expect(weekStreaks(['2026-01-06'], '2026-01-26')).toEqual({
      best: 1,
      current: 0,
    });
  });
});
