import * as Notifications from 'expo-notifications';

import {
  addNotificationResponseListener,
  MILESTONE_EARNED_KIND,
} from './notifications';
import { navigationRef } from '../components/ActiveWorkoutBar';
import { COACH_MESSAGE_KIND } from './coachNotificationService';
import {
  currentServerId,
  belongsToOtherServer,
} from './notificationServerScope';
import { whenNavigationReady } from '../hooks/useQuickActions';

// On Android the launch tap can arrive through both the listener and
// getLastNotificationResponse(); remember the last one so it opens once.
let lastHandledKey: string | null = null;

async function openCoachThreadIfTapped(
  response: Notifications.NotificationResponse
): Promise<boolean> {
  const data = response.notification.request.content.data;
  if (
    response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER ||
    data?.kind !== COACH_MESSAGE_KIND ||
    typeof data.coachId !== 'string'
  ) {
    return false;
  }
  const key = `${response.notification.request.identifier}:${response.notification.date}`;
  if (key === lastHandledKey) return true;
  lastHandledKey = key;
  // A message from another saved server must not open this server's chat.
  const serverId = typeof data.serverId === 'string' ? data.serverId : null;
  if (belongsToOtherServer(serverId, await currentServerId())) return true;
  const coachId = data.coachId;
  whenNavigationReady(() => navigationRef.navigate('Chat', { coachId }));
  return true;
}

async function openMilestonesIfTapped(
  response: Notifications.NotificationResponse
): Promise<boolean> {
  const data = response.notification.request.content.data;
  if (
    response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER ||
    data?.kind !== MILESTONE_EARNED_KIND
  ) {
    return false;
  }
  const key = `${response.notification.request.identifier}:${response.notification.date}`;
  if (key === lastHandledKey) return true;
  lastHandledKey = key;
  // A milestone from another saved server must not open this server's list.
  const serverId = typeof data.serverId === 'string' ? data.serverId : null;
  if (belongsToOtherServer(serverId, await currentServerId())) return true;
  whenNavigationReady(() => navigationRef.navigate('Milestones'));
  return true;
}

async function openIfTapped(
  response: Notifications.NotificationResponse
): Promise<boolean> {
  return (
    (await openCoachThreadIfTapped(response)) ||
    (await openMilestonesIfTapped(response))
  );
}

/**
 * Opens the coach's thread when its message notification is tapped, and the
 * Milestones screen for a milestone notification, including the tap that
 * launched the app. Returns an unsubscribe function.
 */
export function initCoachNotificationResponses(): () => void {
  const subscription = addNotificationResponseListener((response) => {
    void openIfTapped(response);
  });

  const last = Notifications.getLastNotificationResponse();
  if (last) {
    void openIfTapped(last).then((handled) => {
      if (handled) Notifications.clearLastNotificationResponse();
    });
  }
  return () => subscription.remove();
}
