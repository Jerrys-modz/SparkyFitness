import type { TFunction } from 'i18next';
import {
  milestoneById,
  milestoneGroupById,
  type MilestoneCategory,
} from '@workspace/shared';
import { formatLocalizedNumber } from '../localization';
import { kmToMiles } from './unitConversions';

export type MilestoneDistanceUnit = 'km' | 'miles';

/** A distance in km in the person's unit, rounded for a milestone. */
export function milestoneDistanceText(
  t: TFunction,
  km: number,
  unit: MilestoneDistanceUnit,
  fractionDigits = 0
): string {
  const value = unit === 'miles' ? kmToMiles(km) : km;
  const number = formatLocalizedNumber(value, {
    maximumFractionDigits: fractionDigits,
  });
  return unit === 'miles'
    ? t('milestones.units.miles', {
        defaultValue: '{{value}} mi',
        value: number,
      })
    : t('milestones.units.km', { defaultValue: '{{value}} km', value: number });
}

/** A section of the Milestones screen. */
export function milestoneCategoryTitle(
  t: TFunction,
  category: MilestoneCategory
): string {
  switch (category) {
    case 'logging':
      return t('milestones.categories.logging', { defaultValue: 'Logging' });
    case 'nutrition':
      return t('milestones.categories.nutrition', {
        defaultValue: 'Nutrition',
      });
    case 'training':
      return t('milestones.categories.training', { defaultValue: 'Training' });
    case 'running':
      return t('milestones.categories.running', { defaultValue: 'Running' });
    case 'fasting':
      return t('milestones.categories.fasting', { defaultValue: 'Fasting' });
    case 'wellbeing':
      return t('milestones.categories.wellbeing', {
        defaultValue: 'Wellbeing',
      });
    case 'challenges':
      return t('milestones.categories.challenges', {
        defaultValue: 'Challenges',
      });
  }
}

/** A milestone's name, e.g. "30-day logging streak" or "First 10K". */
export function milestoneTitle(
  t: TFunction,
  id: string,
  unit: MilestoneDistanceUnit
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
        defaultValue: '{{count}} days logged',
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
        ? t('milestones.titles.firstWorkout', {
            defaultValue: 'First workout',
          })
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
        ? t('milestones.titles.firstStrengthRecord', {
            defaultValue: 'First strength record',
          })
        : t('milestones.titles.strengthRecords', {
            defaultValue: '{{count}} strength records',
            count,
          });
    case 'race_distance':
      if (id === 'first_5k') {
        return t('milestones.titles.first5k', { defaultValue: 'First 5K' });
      }
      if (id === 'first_10k') {
        return t('milestones.titles.first10k', { defaultValue: 'First 10K' });
      }
      if (id === 'first_half_marathon') {
        return t('milestones.titles.firstHalfMarathon', {
          defaultValue: 'First half marathon',
        });
      }
      return t('milestones.titles.firstMarathon', {
        defaultValue: 'First marathon',
      });
    case 'running_distance':
      return t('milestones.titles.runningDistance', {
        defaultValue: '{{distance}} run in total',
        distance: milestoneDistanceText(t, count, unit),
      });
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
      return t('milestones.titles.firstChallengeFinished', {
        defaultValue: 'First challenge finished',
      });
    case 'challenges_won':
      return t('milestones.titles.firstChallengeWon', {
        defaultValue: 'First challenge won',
      });
    default:
      return id;
  }
}

/** Where the person stands toward a group's next milestone, e.g. "12 of 30". */
export function milestoneProgressText(
  t: TFunction,
  groupId: string,
  value: number | null,
  threshold: number,
  unit: MilestoneDistanceUnit
): string | null {
  if (value === null) return null;
  const group = milestoneGroupById(groupId);
  if (group?.metric === 'longest_run_m') {
    return t('milestones.progress.longestRun', {
      defaultValue: 'Longest run so far: {{distance}}',
      distance: milestoneDistanceText(t, value / 1000, unit, 1),
    });
  }
  if (group?.metric === 'running_km') {
    return t('milestones.progress.of', {
      defaultValue: '{{value}} of {{target}}',
      value: milestoneDistanceText(t, value, unit),
      target: milestoneDistanceText(t, threshold, unit),
    });
  }
  if (group?.metric === 'longest_fast_hours') {
    return t('milestones.progress.longestFast', {
      defaultValue: 'Longest fast so far: {{hours}} h',
      hours: formatLocalizedNumber(value, { maximumFractionDigits: 1 }),
    });
  }
  return t('milestones.progress.of', {
    defaultValue: '{{value}} of {{target}}',
    value: formatLocalizedNumber(Math.min(value, threshold)),
    target: formatLocalizedNumber(threshold),
  });
}
