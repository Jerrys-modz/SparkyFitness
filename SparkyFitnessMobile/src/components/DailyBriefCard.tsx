import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { useCSSVariable } from 'uniwind';
import { hasSupplementNutrition } from '@workspace/shared';
import { useDailyBrief } from '../hooks/useDailyBrief';
import { useEnergyUnit } from '../hooks/useEnergyUnit';
import type { DailySummary } from '../types/dailySummary';
import Icon from './Icon';

interface DailyBriefCardProps {
  summary: DailySummary;
  /** True when the dashboard is showing today; the brief is only written for today. */
  isToday: boolean;
}

/**
 * A short sentence about where today stands, written on this phone by Apple Intelligence from numbers
 * worked out in code and checked before it is shown. Renders nothing while there is no vetted brief
 * (feature off, model unavailable, still writing, or a reply that did not pass), so the dashboard
 * never waits on it and never shows a sentence the app cannot stand behind.
 */
const DailyBriefCard: React.FC<DailyBriefCardProps> = ({
  summary,
  isToday,
}) => {
  const { t } = useTranslation();
  const [accentColor] = useCSSVariable(['--color-accent-primary']) as [string];
  const energyUnit = useEnergyUnit();
  // The facts speak in calories; a person who reads kilojoules would see numbers that do not match.
  // The calorie ring's own numbers (`calorieBalance`), so the brief states the same eaten, goal and
  // remaining as the card above it. A day with only a supplement counts as logged, as it does there.
  const { eaten, burned, remaining } = summary.calorieBalance;
  const input =
    isToday && energyUnit === 'kcal'
      ? {
          hourOfDay: new Date().getHours(),
          isToday,
          hasLoggedFood:
            summary.foodEntries.length > 0 ||
            hasSupplementNutrition(summary.supplementTotals),
          caloriesConsumed: eaten,
          calorieGoal: summary.calorieBalance.goal > 0 ? eaten + remaining : 0,
          caloriesBurned: burned,
          proteinConsumed: summary.protein.consumed,
          proteinGoal: summary.protein.goal,
          exerciseMinutes: summary.exerciseMinutes,
          exerciseMinutesGoal: summary.exerciseMinutesGoal,
          waterConsumedMl: summary.waterConsumed,
          waterGoalMl: summary.waterGoal,
        }
      : null;
  const brief = useDailyBrief(input, summary.date);
  if (!brief) return null;

  return (
    <View
      testID="daily-brief-card"
      className="bg-surface rounded-lg px-4 py-3 mb-3 shadow-sm"
    >
      <View className="flex-row items-start">
        <View className="mt-0.5">
          <Icon name="sparkles" size={16} color={accentColor} />
        </View>
        <View className="flex-1 ml-3">
          <Text className="text-text-primary text-base">{brief}</Text>
          <Text className="text-text-muted text-xs mt-1">
            {t('dashboard.brief.byline', {
              defaultValue: 'Written on this iPhone by Apple Intelligence',
            })}
          </Text>
        </View>
      </View>
    </View>
  );
};

export default DailyBriefCard;
