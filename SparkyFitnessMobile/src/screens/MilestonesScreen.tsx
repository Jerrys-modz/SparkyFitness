import React, { useEffect, useMemo, useRef } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useCSSVariable } from 'uniwind';
import {
  MILESTONE_CATEGORIES,
  milestoneGroupById,
  type MilestoneCategory,
  type MilestoneGroupProgressResponse,
} from '@workspace/shared';
import { useScreenHeader } from '../hooks/useScreenHeader';
import {
  useMarkMilestonesSeen,
  useMilestones,
  useMilestonesAvailable,
} from '../hooks/useMilestones';
import { usePreferences } from '../hooks/usePreferences';
import { getAppLocale } from '../localization';
import ReportScreenLayout from '../components/reports/ReportScreenLayout';
import StatusView from '../components/StatusView';
import Icon from '../components/Icon';
import {
  milestoneCategoryTitle,
  milestoneProgressText,
  milestoneTitle,
  type MilestoneDistanceUnit,
} from '../utils/milestoneCopy';
import type { RootStackScreenProps } from '../types/navigation';

type Props = RootStackScreenProps<'Milestones'>;

function earnedDate(iso: string): string {
  return new Date(iso).toLocaleDateString(getAppLocale(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function GroupRow({
  group,
  unit,
  first,
}: {
  group: MilestoneGroupProgressResponse;
  unit: MilestoneDistanceUnit;
  first: boolean;
}) {
  const { t } = useTranslation();
  const [accent, track] = useCSSVariable([
    '--color-accent-primary',
    '--color-border-subtle',
  ]) as [string, string];
  const title = group.next
    ? milestoneTitle(t, group.next.id, unit)
    : t('milestones.allEarned', { defaultValue: 'All earned' });
  const progress = group.next
    ? milestoneProgressText(
        t,
        group.group,
        group.value,
        group.next.threshold,
        unit
      )
    : null;
  return (
    <View
      className={`px-4 py-3 ${first ? '' : 'border-t border-border-subtle'}`}
      testID={`milestone-group-${group.group}`}
    >
      <View className="flex-row items-center justify-between">
        <Text className="flex-1 text-base text-text-primary mr-3">{title}</Text>
        <Text className="text-sm text-text-secondary">
          {t('milestones.earnedCount', {
            defaultValue: '{{earned}} of {{total}}',
            earned: group.earned,
            total: group.total,
          })}
        </Text>
      </View>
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
    </View>
  );
}

/** Milestones: what was earned and what comes next, reached from the Library
 * and the Reports hub. */
const MilestonesScreen: React.FC<Props> = ({ navigation }) => {
  const { t } = useTranslation();
  const available = useMilestonesAvailable();
  const { preferences } = usePreferences();
  const unit: MilestoneDistanceUnit =
    preferences?.default_distance_unit === 'miles' ? 'miles' : 'km';
  const query = useMilestones();
  const markSeen = useMarkMilestonesSeen();
  const markedRef = useRef(false);

  useEffect(() => {
    if (!available) navigation.goBack();
  }, [available, navigation]);

  const header = useScreenHeader({
    title: t('milestones.title', { defaultValue: 'Milestones' }),
    left: { kind: 'back' },
  });

  const data = query.data;
  // What this screen shows as new is seen once it has been shown here.
  const newIds = useMemo(
    () => new Set((data?.unseen ?? []).map((item) => item.id)),
    [data?.unseen]
  );
  const { mutate } = markSeen;
  useEffect(() => {
    if (!data || markedRef.current) return;
    const historyUnseen = data.history !== null && !data.history.seen;
    if (data.unseen.length === 0 && !historyUnseen) return;
    markedRef.current = true;
    mutate({
      ids: data.unseen.map((item) => item.id),
      history: historyUnseen || undefined,
    });
  }, [data, mutate]);

  const sections = useMemo(() => {
    const byCategory = new Map<
      MilestoneCategory,
      MilestoneGroupProgressResponse[]
    >();
    for (const group of data?.groups ?? []) {
      const category = milestoneGroupById(group.group)?.category;
      if (!category) continue;
      const list = byCategory.get(category) ?? [];
      list.push(group);
      byCategory.set(category, list);
    }
    return MILESTONE_CATEGORIES.filter((c) => byCategory.has(c)).map((c) => ({
      category: c,
      groups: byCategory.get(c) ?? [],
    }));
  }, [data?.groups]);

  if (query.isPending) {
    return (
      <ReportScreenLayout header={header}>
        <StatusView loading inline />
      </ReportScreenLayout>
    );
  }
  if (query.isError || !data) {
    return (
      <ReportScreenLayout header={header}>
        <StatusView
          inline
          icon="alert-circle"
          title={t('milestones.loadFailed', {
            defaultValue: 'Could not load your milestones.',
          })}
          action={{
            label: t('common.retry', { defaultValue: 'Retry' }),
            onPress: () => void query.refetch(),
          }}
        />
      </ReportScreenLayout>
    );
  }

  return (
    <ReportScreenLayout header={header}>
      <Text className="text-lg font-semibold text-text-primary mb-2">
        {t('milestones.nextUp', { defaultValue: 'Next up' })}
      </Text>
      {sections.map((section) => (
        <View key={section.category} className="mb-4">
          <Text className="text-sm font-semibold text-text-secondary mb-1 uppercase">
            {milestoneCategoryTitle(t, section.category)}
          </Text>
          <View className="bg-surface rounded-xl overflow-hidden shadow-sm">
            {section.groups.map((group, index) => (
              <GroupRow
                key={group.group}
                group={group}
                unit={unit}
                first={index === 0}
              />
            ))}
          </View>
        </View>
      ))}

      <Text className="text-lg font-semibold text-text-primary mt-2 mb-2">
        {t('milestones.earned', { defaultValue: 'Earned' })}
      </Text>
      {data.earned.length === 0 ? (
        <Text className="text-sm text-text-secondary">
          {t('milestones.noneYet', {
            defaultValue:
              'Nothing yet. Keep logging and your first milestone will show up here.',
          })}
        </Text>
      ) : (
        <View className="bg-surface rounded-xl overflow-hidden shadow-sm">
          {data.earned.map((item, index) => (
            <View
              key={item.id}
              className={`px-4 py-3 flex-row items-center ${
                index > 0 ? 'border-t border-border-subtle' : ''
              }`}
            >
              <View className="mr-3">
                <Icon name="trophy" size={20} color="#F5A623" />
              </View>
              <View className="flex-1">
                <Text className="text-base text-text-primary">
                  {milestoneTitle(t, item.id, unit)}
                </Text>
                <Text className="text-sm text-text-secondary mt-0.5">
                  {earnedDate(item.earned_at)}
                </Text>
              </View>
              {newIds.has(item.id) ? (
                <Text className="text-xs font-semibold text-accent-primary">
                  {t('milestones.new', { defaultValue: 'New' })}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </ReportScreenLayout>
  );
};

export default MilestonesScreen;
