import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { useCSSVariable } from 'uniwind';
import type { MilestoneGroupProgressResponse } from '@workspace/shared';
import Icon from '../Icon';
import { useMilestones } from '../../hooks/useMilestones';
import { usePreferences } from '../../hooks/usePreferences';
import {
  milestoneProgressText,
  milestoneTitle,
} from '../../utils/milestoneCopy';

interface NextMilestoneCardProps {
  onPress: () => void;
}

/** The milestone the person is closest to, among those with any progress. */
export function closestMilestone(
  groups: readonly MilestoneGroupProgressResponse[]
): MilestoneGroupProgressResponse | null {
  let best: MilestoneGroupProgressResponse | null = null;
  for (const group of groups) {
    if (!group.next || group.progress <= 0) continue;
    if (!best || group.progress > best.progress) best = group;
  }
  return best;
}

/**
 * Dashboard "Next milestone": the one the person is closest to and how far
 * along they are. Renders nothing until one has some progress.
 */
const NextMilestoneCard: React.FC<NextMilestoneCardProps> = ({ onPress }) => {
  const { t } = useTranslation();
  const [accent, track] = useCSSVariable([
    '--color-accent-primary',
    '--color-border-subtle',
  ]) as [string, string];
  const { data } = useMilestones();
  const { preferences } = usePreferences();
  const unit = preferences?.default_distance_unit === 'miles' ? 'miles' : 'km';
  const group = data ? closestMilestone(data.groups) : null;
  if (!group?.next) return null;
  const progress = milestoneProgressText(
    t,
    group.group,
    group.value,
    group.next.threshold,
    unit
  );

  return (
    <Pressable
      className="bg-surface rounded-xl p-4 mb-3 shadow-sm"
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}
      testID="next-milestone-card"
    >
      <View className="flex-row items-center justify-between mb-2">
        <Text className="text-md font-bold text-text-secondary">
          {t('milestones.nextCard.title', { defaultValue: 'Next milestone' })}
        </Text>
        <Icon name="trophy" size={18} color={accent} />
      </View>
      <Text className="text-base text-text-primary">
        {milestoneTitle(t, group.next.id, unit)}
      </Text>
      <View
        className="h-1.5 rounded-full mt-2 overflow-hidden"
        style={{ backgroundColor: track }}
      >
        <View
          className="h-1.5 rounded-full"
          style={{
            width: `${Math.round(group.progress * 100)}%`,
            backgroundColor: accent,
          }}
        />
      </View>
      {progress ? (
        <Text className="text-sm text-text-secondary mt-1">{progress}</Text>
      ) : null}
    </Pressable>
  );
};

export default NextMilestoneCard;
