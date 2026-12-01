import type { FeatureKey } from '../features/optionalFeatures.ts';

/**
 * Milestones: achievements a person earns once, such as a 30-day logging
 * streak or a first 10K. Ids only; each app words them in its own locale files
 * (`milestones.items.<id>` and `milestones.groups.<group>`).
 *
 * A milestone belongs to one group, a ladder of thresholds on one number (the
 * group's `metric`). It is earned when the person's best value of that number
 * reaches its threshold, so a streak that ended still counts.
 */

/**
 * Built-in coach win rules that tell the same news as a logging-streak
 * milestone. While milestones are on they are skipped when a coach checks in
 * (the person's stored rule changes are never rewritten), so the same news is
 * not told twice.
 */
export const MILESTONE_COVERED_COACH_WINS: readonly string[] = [
  'streak_7',
  'streak_30',
];

/** The numbers milestones are measured on. */
export const MILESTONE_METRICS = [
  'logging_streak_days',
  'days_logged',
  'protein_goal_streak_days',
  'calorie_range_streak_days',
  'water_goal_streak_days',
  'workouts',
  'training_streak_weeks',
  'strength_prs',
  'longest_run_m',
  'running_km',
  'longest_fast_hours',
  'fasts_completed',
  'mindfulness_minutes',
  'medication_streak_days',
  'brushing_streak_days',
  'challenges_finished',
  'challenges_won',
] as const;
export type MilestoneMetric = (typeof MILESTONE_METRICS)[number];

/** Sections the apps show milestones in. */
export const MILESTONE_CATEGORIES = [
  'logging',
  'nutrition',
  'training',
  'running',
  'fasting',
  'wellbeing',
  'challenges',
] as const;
export type MilestoneCategory = (typeof MILESTONE_CATEGORIES)[number];

export interface MilestoneGroup {
  id: string;
  category: MilestoneCategory;
  metric: MilestoneMetric;
  /** The optional feature this group belongs to; hidden while it is off. */
  feature?: FeatureKey;
}

export interface MilestoneDefinition {
  id: string;
  group: string;
  threshold: number;
}

export const MILESTONE_GROUPS = [
  { id: 'logging_streak', category: 'logging', metric: 'logging_streak_days' },
  { id: 'days_logged', category: 'logging', metric: 'days_logged' },
  {
    id: 'protein_streak',
    category: 'nutrition',
    metric: 'protein_goal_streak_days',
  },
  {
    id: 'calorie_streak',
    category: 'nutrition',
    metric: 'calorie_range_streak_days',
  },
  {
    id: 'water_streak',
    category: 'nutrition',
    metric: 'water_goal_streak_days',
  },
  { id: 'workouts', category: 'training', metric: 'workouts' },
  {
    id: 'training_streak',
    category: 'training',
    metric: 'training_streak_weeks',
  },
  { id: 'strength_prs', category: 'training', metric: 'strength_prs' },
  { id: 'race_distance', category: 'running', metric: 'longest_run_m' },
  { id: 'running_distance', category: 'running', metric: 'running_km' },
  { id: 'long_fast', category: 'fasting', metric: 'longest_fast_hours' },
  { id: 'fasts', category: 'fasting', metric: 'fasts_completed' },
  {
    id: 'mindfulness',
    category: 'wellbeing',
    metric: 'mindfulness_minutes',
    feature: 'mindfulness',
  },
  {
    id: 'medication_adherence',
    category: 'wellbeing',
    metric: 'medication_streak_days',
    feature: 'medications',
  },
  {
    id: 'brushing_streak',
    category: 'wellbeing',
    metric: 'brushing_streak_days',
    feature: 'oralCare',
  },
  {
    id: 'challenges_finished',
    category: 'challenges',
    metric: 'challenges_finished',
  },
  { id: 'challenges_won', category: 'challenges', metric: 'challenges_won' },
] as const satisfies readonly MilestoneGroup[];

export type MilestoneGroupId = (typeof MILESTONE_GROUPS)[number]['id'];

function ladder(
  group: MilestoneGroupId,
  prefix: string,
  thresholds: readonly number[]
): MilestoneDefinition[] {
  return thresholds.map((threshold) => ({
    id: `${prefix}_${threshold}`,
    group,
    threshold,
  }));
}

/** Every milestone, each group's thresholds in ascending order. */
export const MILESTONES: readonly MilestoneDefinition[] = [
  ...ladder('logging_streak', 'logging_streak', [7, 30, 100, 365]),
  ...ladder('days_logged', 'days_logged', [50, 100, 365, 1000]),
  ...ladder('protein_streak', 'protein_streak', [7, 30]),
  ...ladder('calorie_streak', 'calorie_streak', [7, 30]),
  ...ladder('water_streak', 'water_streak', [7, 30]),
  { id: 'first_workout', group: 'workouts', threshold: 1 },
  ...ladder('workouts', 'workouts', [10, 50, 100, 500]),
  ...ladder('training_streak', 'training_streak_weeks', [4, 12, 52]),
  { id: 'first_strength_pr', group: 'strength_prs', threshold: 1 },
  ...ladder('strength_prs', 'strength_prs', [10, 50]),
  { id: 'first_5k', group: 'race_distance', threshold: 5000 },
  { id: 'first_10k', group: 'race_distance', threshold: 10000 },
  { id: 'first_half_marathon', group: 'race_distance', threshold: 21097 },
  { id: 'first_marathon', group: 'race_distance', threshold: 42195 },
  ...ladder('running_distance', 'running_km', [100, 500, 1000, 5000]),
  { id: 'first_16h_fast', group: 'long_fast', threshold: 16 },
  ...ladder('fasts', 'fasts', [10, 50]),
  ...ladder('mindfulness', 'mindfulness_minutes', [100, 1000]),
  ...ladder('medication_adherence', 'medication_streak', [30, 90]),
  ...ladder('brushing_streak', 'brushing_streak', [30]),
  {
    id: 'first_challenge_finished',
    group: 'challenges_finished',
    threshold: 1,
  },
  { id: 'first_challenge_won', group: 'challenges_won', threshold: 1 },
];

export const MILESTONE_IDS = MILESTONES.map((milestone) => milestone.id);

const milestonesById = new Map(MILESTONES.map((m) => [m.id, m]));
const groupsById = new Map<string, MilestoneGroup>(
  MILESTONE_GROUPS.map((group) => [group.id, group])
);

export function milestoneById(id: string): MilestoneDefinition | undefined {
  return milestonesById.get(id);
}

export function milestoneGroupById(id: string): MilestoneGroup | undefined {
  return groupsById.get(id);
}

/** The optional feature a milestone belongs to, if any. */
export function milestoneFeature(id: string): FeatureKey | undefined {
  const milestone = milestonesById.get(id);
  return milestone ? groupsById.get(milestone.group)?.feature : undefined;
}
