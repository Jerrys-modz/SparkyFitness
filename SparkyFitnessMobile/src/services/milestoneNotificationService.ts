import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { isFeatureEnabled } from '@workspace/shared';
import i18n from '../localization/i18n';
import { fetchMilestones } from './api/milestonesApi';
import { fetchFeatureChoices } from './api/featureChoicesApi';
import { fetchPreferences } from './api/preferencesApi';
import { addLog } from './LogService';
import { currentServerId } from './notificationServerScope';
import {
  ensureMilestonesChannel,
  hasNotificationPermission,
  MILESTONES_CHANNEL_ID,
  MILESTONE_EARNED_KIND,
} from './notifications';
import { useAppPreferencesStore } from '../stores/appPreferencesStore';
import { milestoneTitle } from '../utils/milestoneCopy';

const STATE_KEY_PREFIX = '@SparkyFitness/milestoneNotifications:';
const MAX_REMEMBERED_IDS = 100;
const MAX_NOTIFICATIONS_PER_RUN = 3;

async function readShown(serverId: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(`${STATE_KEY_PREFIX}${serverId}`);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string');
    }
  } catch {
    // A damaged record starts over; it only prevents repeats.
  }
  return [];
}

/**
 * Shows a local notification for each newly earned milestone not yet seen in
 * the app (at most three a run), once each per server. Runs from the
 * background sync. Milestones of features turned off in the app are never
 * sent by the server for `mobile`, and none are announced while Milestones is
 * off. Never prompts for permission and never throws.
 */
export async function notifyNewMilestones(): Promise<number> {
  try {
    const prefs = useAppPreferencesStore.getState();
    if (!prefs.notificationsEnabled || !prefs.milestoneNotificationsEnabled) {
      return 0;
    }
    if (!(await hasNotificationPermission())) return 0;
    const serverId = await currentServerId();
    if (!serverId) return 0;

    const choices = await fetchFeatureChoices();
    if (
      !isFeatureEnabled('milestones', 'mobile', {
        choices: choices?.feature_choices,
        cycleEnabled: null,
      })
    ) {
      return 0;
    }

    const { unseen } = await fetchMilestones();
    const shown = await readShown(serverId);
    const fresh = unseen
      .filter((item) => !shown.includes(item.id))
      .slice(0, MAX_NOTIFICATIONS_PER_RUN);
    if (fresh.length === 0) return 0;

    let unit: 'km' | 'miles' = 'km';
    try {
      const preferences = await fetchPreferences();
      if (preferences?.default_distance_unit === 'miles') unit = 'miles';
    } catch {
      // Kilometres when the preference cannot be read.
    }
    const t = i18n.t.bind(i18n);
    await ensureMilestonesChannel();
    for (const item of fresh) {
      await Notifications.scheduleNotificationAsync({
        identifier: `milestone_${item.id}`,
        content: {
          title: i18n.t('milestones.notificationTitle', {
            defaultValue: 'Milestone earned',
          }),
          body: milestoneTitle(t, item.id, unit),
          sound: true,
          data: { kind: MILESTONE_EARNED_KIND, milestoneId: item.id, serverId },
        },
        trigger:
          Platform.OS === 'android'
            ? { channelId: MILESTONES_CHANNEL_ID }
            : null,
      });
    }
    // Every unseen one is remembered, so one held back by the per-run limit
    // is the only kind that notifies later.
    await AsyncStorage.setItem(
      `${STATE_KEY_PREFIX}${serverId}`,
      JSON.stringify(
        [...shown, ...fresh.map((item) => item.id)].slice(-MAX_REMEMBERED_IDS)
      )
    );
    return fresh.length;
  } catch (error) {
    addLog(
      `Milestone notification check failed: ${error instanceof Error ? error.message : String(error)}`,
      'WARNING'
    );
    return 0;
  }
}
