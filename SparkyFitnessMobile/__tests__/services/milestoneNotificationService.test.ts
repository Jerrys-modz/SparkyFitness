import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { notifyNewMilestones } from '../../src/services/milestoneNotificationService';
import { initializeI18n } from '../../src/localization/i18n';
import { useAppPreferencesStore } from '../../src/stores/appPreferencesStore';

const mockFetchMilestones = jest.fn();
const mockFetchChoices = jest.fn();
const mockFetchPreferences = jest.fn();
const mockHasPermission = jest.fn();
const mockServerId = jest.fn();
jest.mock('../../src/services/api/milestonesApi', () => ({
  fetchMilestones: () => mockFetchMilestones(),
}));
jest.mock('../../src/services/api/featureChoicesApi', () => ({
  fetchFeatureChoices: () => mockFetchChoices(),
}));
jest.mock('../../src/services/api/preferencesApi', () => ({
  fetchPreferences: () => mockFetchPreferences(),
}));
jest.mock('../../src/services/notificationServerScope', () => ({
  currentServerId: () => mockServerId(),
  belongsToOtherServer: jest.fn(),
}));
jest.mock('../../src/services/notifications', () => ({
  MILESTONES_CHANNEL_ID: 'milestones',
  MILESTONE_EARNED_KIND: 'milestone-earned',
  ensureMilestonesChannel: jest.fn(),
  hasNotificationPermission: () => mockHasPermission(),
}));

const mockSchedule = Notifications.scheduleNotificationAsync as jest.Mock;

const earned = (id: string) => ({
  id,
  group: 'x',
  earned_at: '2026-11-30T10:00:00.000Z',
  value: 1,
  seen: false,
});

const response = (ids: string[]) => ({
  earned: ids.map(earned),
  groups: [],
  unseen: ids.map(earned),
  history: null,
});

beforeAll(async () => {
  await initializeI18n('en');
});

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockHasPermission.mockResolvedValue(true);
  mockServerId.mockResolvedValue('server-1');
  mockFetchChoices.mockResolvedValue({ feature_choices: {} });
  mockFetchPreferences.mockResolvedValue({ default_distance_unit: 'km' });
  mockFetchMilestones.mockResolvedValue(response([]));
  await useAppPreferencesStore.persist.rehydrate();
  useAppPreferencesStore.setState({
    notificationsEnabled: true,
    milestoneNotificationsEnabled: true,
  });
});

describe('notifyNewMilestones', () => {
  it('shows one notification per unseen milestone, named in English', async () => {
    mockFetchMilestones.mockResolvedValue(
      response(['first_workout', 'logging_streak_30'])
    );
    expect(await notifyNewMilestones()).toBe(2);
    const request = mockSchedule.mock.calls[0][0];
    expect(request.identifier).toBe('milestone_first_workout');
    expect(request.content.title).toBe('Milestone earned');
    expect(request.content.body).toBe('First workout');
    expect(request.content.data).toEqual({
      kind: 'milestone-earned',
      milestoneId: 'first_workout',
      serverId: 'server-1',
    });
    expect(mockSchedule.mock.calls[1][0].content.body).toBe(
      '30-day logging streak'
    );
  });

  it('never notifies the same milestone twice on one server', async () => {
    mockFetchMilestones.mockResolvedValue(response(['first_workout']));
    expect(await notifyNewMilestones()).toBe(1);
    expect(await notifyNewMilestones()).toBe(0);
    mockServerId.mockResolvedValue('server-2');
    expect(await notifyNewMilestones()).toBe(1);
  });

  it('shows at most three at once and the rest next time', async () => {
    mockFetchMilestones.mockResolvedValue(
      response(['first_workout', 'workouts_10', 'first_5k', 'first_10k'])
    );
    expect(await notifyNewMilestones()).toBe(3);
    expect(await notifyNewMilestones()).toBe(1);
  });

  it('names a running total in miles for a miles account', async () => {
    mockFetchPreferences.mockResolvedValue({ default_distance_unit: 'miles' });
    mockFetchMilestones.mockResolvedValue(response(['running_km_100']));
    await notifyNewMilestones();
    expect(mockSchedule.mock.calls[0][0].content.body).toBe(
      '62 mi run in total'
    );
  });

  it.each([
    ['notifications are off', { notificationsEnabled: false }],
    [
      'milestone notifications are off',
      { milestoneNotificationsEnabled: false },
    ],
  ])('does nothing when %s', async (_name, prefs) => {
    useAppPreferencesStore.setState(prefs);
    expect(await notifyNewMilestones()).toBe(0);
    expect(mockFetchMilestones).not.toHaveBeenCalled();
  });

  it('does nothing without permission, a server, or with Milestones off', async () => {
    mockHasPermission.mockResolvedValue(false);
    expect(await notifyNewMilestones()).toBe(0);
    mockHasPermission.mockResolvedValue(true);
    mockServerId.mockResolvedValue(null);
    expect(await notifyNewMilestones()).toBe(0);
    mockServerId.mockResolvedValue('server-1');
    mockFetchChoices.mockResolvedValue({
      feature_choices: { mobile: { milestones: false } },
    });
    expect(await notifyNewMilestones()).toBe(0);
    expect(mockFetchMilestones).not.toHaveBeenCalled();
  });

  it('never throws', async () => {
    mockFetchMilestones.mockRejectedValueOnce(new Error('offline'));
    expect(await notifyNewMilestones()).toBe(0);
  });
});
