import type { TFunction } from 'i18next';
import {
  milestoneById,
  type MilestoneCategory,
  type MilestoneGroupProgressResponse,
} from '@workspace/shared';

export type MilestoneDistanceUnit = 'km' | 'miles';

const KM_PER_MILE = 1.609344;

function numberText(value: number, language: string, digits = 0): string {
  return value.toLocaleString(language, { maximumFractionDigits: digits });
}

/** A distance in km in the person's unit, rounded for a milestone. */
export function milestoneDistanceText(
  t: TFunction,
  km: number,
  unit: MilestoneDistanceUnit,
  language: string,
  digits = 0
): string {
  if (unit === 'miles') {
    return t('milestones.units.miles', '{{value}} mi', {
      value: numberText(km / KM_PER_MILE, language, digits),
    });
  }
  return t('milestones.units.km', '{{value}} km', {
    value: numberText(km, language, digits),
  });
}

export function milestoneCategoryTitle(
  t: TFunction,
  category: MilestoneCategory
): string {
  switch (category) {
    case 'logging':
      return t('milestones.categories.logging', 'Logging');
    case 'nutrition':
      return t('milestones.categories.nutrition', 'Nutrition');
    case 'training':
      return t('milestones.categories.training', 'Training');
    case 'running':
      return t('milestones.categories.running', 'Running');
    case 'fasting':
      return t('milestones.categories.fasting', 'Fasting');
    case 'wellbeing':
      return t('milestones.categories.wellbeing', 'Wellbeing');
    case 'challenges':
      return t('milestones.categories.challenges', 'Challenges');
  }
}

/** A milestone's name, e.g. "30-day logging streak" or "First 10K". */
export function milestoneTitle(
  t: TFunction,
  id: string,
  unit: MilestoneDistanceUnit,
  language: string
): string {
  const milestone = milestoneById(id);
  if (!milestone) return id;
  const count = milestone.threshold;
  switch (milestone.group) {
    case 'logging_streak':
      return t('milestones.titles.loggingStreak', {
        defaultValue: '{{count}}-day logging streak',
        count,
      });
    case 'days_logged':
      return t('milestones.titles.daysLogged', {
        defaultValue_one: '{{count}} day logged',
        defaultValue_other: '{{count}} days logged',
        count,
      });
    case 'protein_streak':
      return t('milestones.titles.proteinStreak', {
        defaultValue: 'Protein goal {{count}} days in a row',
        count,
      });
    case 'calorie_streak':
      return t('milestones.titles.calorieStreak', {
        defaultValue: 'Calories on target {{count}} days in a row',
        count,
      });
    case 'water_streak':
      return t('milestones.titles.waterStreak', {
        defaultValue: 'Water goal {{count}} days in a row',
        count,
      });
    case 'workouts':
      return count === 1
        ? t('milestones.titles.firstWorkout', 'First workout')
        : t('milestones.titles.workouts', {
            defaultValue: '{{count}} workouts',
            count,
          });
    case 'training_streak':
      return t('milestones.titles.trainingStreak', {
        defaultValue: 'Trained {{count}} weeks in a row',
        count,
      });
    case 'strength_prs':
      return count === 1
        ? t('milestones.titles.firstStrengthRecord', 'First strength record')
        : t('milestones.titles.strengthRecords', {
            defaultValue: '{{count}} strength records',
            count,
          });
    case 'race_distance':
      if (id === 'first_5k') return t('milestones.titles.first5k', 'First 5K');
      if (id === 'first_10k') {
        return t('milestones.titles.first10k', 'First 10K');
      }
      if (id === 'first_half_marathon') {
        return t('milestones.titles.firstHalfMarathon', 'First half marathon');
      }
      return t('milestones.titles.firstMarathon', 'First marathon');
    case 'running_distance':
      return t(
        'milestones.titles.runningDistance',
        '{{distance}} run in total',
        {
          distance: milestoneDistanceText(t, count, unit, language),
        }
      );
    case 'long_fast':
      return t('milestones.titles.longFast', {
        defaultValue: 'First {{count}}-hour fast',
        count,
      });
    case 'fasts':
      return t('milestones.titles.fasts', {
        defaultValue: '{{count}} fasts completed',
        count,
      });
    case 'mindfulness':
      return t('milestones.titles.mindfulness', {
        defaultValue: '{{count}} mindful minutes',
        count,
      });
    case 'medication_adherence':
      return t('milestones.titles.medicationStreak', {
        defaultValue: 'Every dose taken {{count}} days in a row',
        count,
      });
    case 'brushing_streak':
      return t('milestones.titles.brushingStreak', {
        defaultValue: 'Brushing goal {{count}} days in a row',
        count,
      });
    case 'challenges_finished':
      return t(
        'milestones.titles.firstChallengeFinished',
        'First challenge finished'
      );
    case 'challenges_won':
      return t('milestones.titles.firstChallengeWon', 'First challenge won');
    default:
      return id;
  }
}

/** Where the person stands toward a group's next milestone. */
export function milestoneProgressText(
  t: TFunction,
  group: Pick<MilestoneGroupProgressResponse, 'group' | 'value' | 'next'>,
  metric: string | undefined,
  unit: MilestoneDistanceUnit,
  language: string
): string | null {
  if (group.value === null || !group.next) return null;
  const { value } = group;
  const { threshold } = group.next;
  if (metric === 'longest_run_m') {
    return t(
      'milestones.progress.longestRun',
      'Longest run so far: {{distance}}',
      {
        distance: milestoneDistanceText(t, value / 1000, unit, language, 1),
      }
    );
  }
  if (metric === 'running_km') {
    return t('milestones.progress.of', '{{value}} of {{target}}', {
      value: milestoneDistanceText(t, value, unit, language),
      target: milestoneDistanceText(t, threshold, unit, language),
    });
  }
  if (metric === 'longest_fast_hours') {
    return t(
      'milestones.progress.longestFast',
      'Longest fast so far: {{hours}} h',
      {
        hours: numberText(value, language, 1),
      }
    );
  }
  return t('milestones.progress.of', '{{value}} of {{target}}', {
    value: numberText(Math.min(value, threshold), language),
    target: numberText(threshold, language),
  });
}
