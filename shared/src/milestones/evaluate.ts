import { weekStartOf } from '../utils/trainingConsistency.ts';
import { addDays, compareDays } from '../utils/timezone.ts';
import {
  MILESTONE_GROUPS,
  MILESTONES,
  type MilestoneDefinition,
  type MilestoneGroup,
  type MilestoneMetric,
} from './catalog.ts';

/**
 * One number a group of milestones is measured on. `best` decides what is
 * earned (the longest streak ever, a lifetime total); `current`, when the
 * number is a streak, is where the person stands now, shown as progress.
 */
export interface MilestoneStat {
  best: number;
  current?: number;
}

/** Missing metrics could not be worked out; their milestones stay as they are. */
export type MilestoneStats = Partial<Record<MilestoneMetric, MilestoneStat>>;

export interface NewlyEarnedMilestone {
  id: string;
  /** The value that earned it (the best value at the time). */
  value: number;
}

export interface MilestoneGroupProgress {
  group: string;
  earned: number;
  total: number;
  /** The lowest milestone of the group not earned yet; null when all are. */
  next: { id: string; threshold: number } | null;
  /** Where the person stands toward `next`; null when unknown. */
  value: number | null;
  /** 0-1 toward `next`; 1 when the group is complete. */
  progress: number;
}

export interface MilestoneEvaluation {
  newlyEarned: NewlyEarnedMilestone[];
  groups: MilestoneGroupProgress[];
}

function milestonesOf(group: string): MilestoneDefinition[] {
  return MILESTONES.filter((m) => m.group === group).sort(
    (a, b) => a.threshold - b.threshold
  );
}

/**
 * Which milestones the stats newly earn, and each group's next target with the
 * progress toward it. `earnedIds` are those already recorded; they stay earned
 * whatever the stats say now. `isGroupShown` leaves groups out (an optional
 * feature that is off); their milestones are neither earned nor listed.
 */
export function evaluateMilestones(
  stats: MilestoneStats,
  earnedIds: Iterable<string>,
  isGroupShown: (group: MilestoneGroup) => boolean = () => true
): MilestoneEvaluation {
  const earned = new Set(earnedIds);
  const newlyEarned: NewlyEarnedMilestone[] = [];
  const groups: MilestoneGroupProgress[] = [];

  for (const group of MILESTONE_GROUPS) {
    if (!isGroupShown(group)) continue;
    const stat = stats[group.metric];
    const ladder = milestonesOf(group.id);
    let earnedCount = 0;
    let next: MilestoneDefinition | null = null;
    for (const milestone of ladder) {
      const reached =
        earned.has(milestone.id) ||
        (stat !== undefined && stat.best >= milestone.threshold);
      if (reached) {
        earnedCount += 1;
        if (!earned.has(milestone.id) && stat) {
          newlyEarned.push({ id: milestone.id, value: stat.best });
        }
      } else if (!next) {
        next = milestone;
      }
    }
    const value = stat ? (stat.current ?? stat.best) : null;
    groups.push({
      group: group.id,
      earned: earnedCount,
      total: ladder.length,
      next: next ? { id: next.id, threshold: next.threshold } : null,
      value,
      progress: next
        ? value === null
          ? 0
          : Math.max(0, Math.min(1, value / next.threshold))
        : 1,
    });
  }
  return { newlyEarned, groups };
}

/**
 * The longest run of consecutive days, and the run ending today (or yesterday
 * while today is still open). `days` are `YYYY-MM-DD`, any order, duplicates
 * allowed; days after `today` are ignored.
 */
export function dayStreaks(
  days: Iterable<string>,
  today: string
): { best: number; current: number } {
  const set = new Set<string>();
  for (const day of days) {
    const value = day.slice(0, 10);
    if (compareDays(value, today) <= 0) set.add(value);
  }
  const sorted = [...set].sort(compareDays);
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of sorted) {
    run = previous !== null && addDays(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  let current = 0;
  let day = set.has(today) ? today : addDays(today, -1);
  while (set.has(day)) {
    current += 1;
    day = addDays(day, -1);
  }
  return { best, current };
}

/**
 * The longest run of consecutive weeks with at least one of `days`, and the
 * run ending this week (or last week while this one is still empty).
 */
export function weekStreaks(
  days: Iterable<string>,
  today: string,
  firstDayOfWeek: number = 1
): { best: number; current: number } {
  const weeks = new Set<string>();
  for (const day of days) {
    const value = day.slice(0, 10);
    if (compareDays(value, today) <= 0) {
      weeks.add(weekStartOf(value, firstDayOfWeek));
    }
  }
  const sorted = [...weeks].sort(compareDays);
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const week of sorted) {
    run = previous !== null && addDays(previous, 7) === week ? run + 1 : 1;
    best = Math.max(best, run);
    previous = week;
  }
  const thisWeek = weekStartOf(today, firstDayOfWeek);
  let week = weeks.has(thisWeek) ? thisWeek : addDays(thisWeek, -7);
  let current = 0;
  while (weeks.has(week)) {
    current += 1;
    week = addDays(week, -7);
  }
  return { best, current };
}
