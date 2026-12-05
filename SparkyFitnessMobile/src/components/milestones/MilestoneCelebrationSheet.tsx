import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet';
import { useCSSVariable } from 'uniwind';
import type { MilestonesResponse } from '@workspace/shared';
import Button from '../ui/Button';
import Icon from '../Icon';
import {
  sheetContainer,
  useSheetBackdrop,
  useSheetHardwareBack,
} from '../ui/sheetChrome';
import {
  useMarkMilestonesSeen,
  useMilestones,
} from '../../hooks/useMilestones';
import { usePreferences } from '../../hooks/usePreferences';
import { useServerConnection } from '../../hooks/useServerConnection';
import { navigationRef } from '../ActiveWorkoutBar';
import { milestoneTitle } from '../../utils/milestoneCopy';

/** Most milestones named one by one; the rest are counted. */
const MAX_LISTED = 4;

function hasNews(data: MilestonesResponse | undefined): boolean {
  if (!data) return false;
  return (
    data.unseen.length > 0 || (data.history !== null && !data.history.seen)
  );
}

/** What a set of news is, to tell a new set from one already shown. */
function newsKeyOf(data: MilestonesResponse): string {
  const ids = data.unseen.map((item) => item.id).join(',');
  const history = data.history && !data.history.seen ? data.history.count : 0;
  return `${ids}|${history}`;
}

/**
 * Celebrates milestones earned since they were last shown, when the app opens
 * or comes back to the front: one sheet for all of them. The first time
 * milestones run, what was already reached in past history is one summary
 * line, not a celebration each. Closing the sheet marks them seen.
 */
export default function MilestoneCelebrationSheet() {
  const { t } = useTranslation();
  const { isConnected } = useServerConnection();
  const query = useMilestones({ enabled: isConnected });
  const { preferences } = usePreferences({ enabled: isConnected });
  const unit = preferences?.default_distance_unit === 'miles' ? 'miles' : 'km';
  const markSeen = useMarkMilestonesSeen();
  const sheetRef = useRef<BottomSheetModal>(null);
  // Whether the sheet is up, for Android Back (set from the sheet's own
  // callbacks), and the news it was opened for, so a dismissed set is not
  // shown again while the server is still marking it seen.
  const [open, setOpen] = useState(false);
  const presentedRef = useRef<string | null>(null);
  const renderBackdrop = useSheetBackdrop();
  const [surfaceBg, textMuted] = useCSSVariable([
    '--color-surface',
    '--color-text-muted',
  ]) as [string, string];

  const { refetch } = query;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && isConnected) void refetch();
    });
    return () => subscription.remove();
  }, [isConnected, refetch]);

  const data = query.data;
  const news = hasNews(data) ? data : undefined;
  const newsKey = news ? newsKeyOf(news) : null;
  useEffect(() => {
    if (!newsKey || presentedRef.current === newsKey) return;
    presentedRef.current = newsKey;
    sheetRef.current?.present();
  }, [newsKey]);

  const { mutate } = markSeen;
  const close = useCallback(() => {
    sheetRef.current?.dismiss();
  }, []);
  const onDismiss = useCallback(() => {
    setOpen(false);
    if (!news) return;
    mutate({
      ids: news.unseen.map((item) => item.id),
      history: (news.history !== null && !news.history.seen) || undefined,
    });
  }, [mutate, news]);
  const onChange = useCallback((index: number) => {
    if (index >= 0) setOpen(true);
  }, []);
  useSheetHardwareBack(open, close);

  const openList = useCallback(() => {
    close();
    if (navigationRef.isReady()) navigationRef.navigate('Milestones');
  }, [close]);

  const unseen = news?.unseen ?? [];
  const history = news?.history && !news.history.seen ? news.history.count : 0;
  const listed = unseen.slice(-MAX_LISTED).reverse();
  const more = unseen.length - listed.length;

  return (
    <BottomSheetModal
      ref={sheetRef}
      enableDynamicSizing
      containerComponent={sheetContainer}
      backdropComponent={renderBackdrop}
      backgroundStyle={{ backgroundColor: surfaceBg }}
      handleIndicatorStyle={{ backgroundColor: textMuted }}
      onDismiss={onDismiss}
      onChange={onChange}
      onAnimate={(_from: number, to: number) => onChange(to)}
    >
      <BottomSheetView className="px-5 pb-safe-or-8 items-center">
        <Icon name="trophy" size={44} color="#F5A623" />
        <Text className="text-xl font-semibold text-text-primary text-center mt-2">
          {unseen.length > 0
            ? t('milestones.celebration.title', {
                defaultValue: 'Milestones earned!',
                defaultValue_one: 'Milestone earned!',
                defaultValue_other: 'Milestones earned!',
                count: unseen.length,
              })
            : t('milestones.celebration.historyTitle', {
                defaultValue: 'Your milestones',
              })}
        </Text>
        {listed.map((item) => (
          <Text
            key={item.id}
            className="text-base text-text-primary text-center mt-2"
          >
            {milestoneTitle(t, item.id, unit)}
          </Text>
        ))}
        {more > 0 ? (
          <Text className="text-sm text-text-secondary text-center mt-2">
            {t('milestones.celebration.more', {
              defaultValue: 'and {{count}} more',
              count: more,
            })}
          </Text>
        ) : null}
        {history > 0 ? (
          <Text className="text-sm text-text-secondary text-center mt-3">
            {t('milestones.celebration.history', {
              defaultValue:
                'You had already earned {{count}} milestones before they arrived. See them all in Milestones.',
              defaultValue_one:
                'You had already earned {{count}} milestone before they arrived. See it in Milestones.',
              defaultValue_other:
                'You had already earned {{count}} milestones before they arrived. See them all in Milestones.',
              count: history,
            })}
          </Text>
        ) : null}
        <View className="w-full mt-5 gap-2">
          <Button variant="primary" onPress={close}>
            {t('milestones.celebration.done', { defaultValue: 'Nice!' })}
          </Button>
          <Button variant="ghost" onPress={openList}>
            {t('milestones.celebration.seeAll', {
              defaultValue: 'See all milestones',
            })}
          </Button>
        </View>
      </BottomSheetView>
    </BottomSheetModal>
  );
}
