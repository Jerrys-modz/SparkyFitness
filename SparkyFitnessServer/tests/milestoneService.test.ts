import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  repo: {
    listUserMilestones: vi.fn(),
    insertMilestones: vi.fn(),
    markSeen: vi.fn(),
    getWorkoutRows: vi.fn(),
    getDistanceRows: vi.fn(),
    countStrengthRecords: vi.fn(),
    getFastingTotals: vi.fn(),
    getMindfulnessMinutes: vi.fn(),
    getChallengeTotals: vi.fn(),
    listMilestoneCandidates: vi.fn(),
  },
  getLoggedDates: vi.fn(),
  getUserPreferences: vi.fn(),
  getBrushingStreak: vi.fn(),
}));

vi.mock('../models/milestoneRepository.js', () => ({ default: mocks.repo }));
vi.mock('../models/engagementRepository.js', () => ({
  default: { getLoggedDates: mocks.getLoggedDates },
}));
vi.mock('../models/reportRepository.js', () => ({
  getNutritionData: vi.fn().mockResolvedValue([]),
}));
vi.mock('../models/measurementRepository.js', () => ({
  default: { getWaterTotalsByDateRange: vi.fn().mockResolvedValue([]) },
}));
vi.mock('../models/medicationRepository.js', () => ({
  default: { listMedications: vi.fn().mockResolvedValue([]) },
}));
vi.mock('../models/medicationEntryRepository.js', () => ({
  default: { listEntriesWithInjections: vi.fn().mockResolvedValue([]) },
}));
vi.mock('../models/preferenceRepository.js', () => ({
  default: { getUserPreferences: mocks.getUserPreferences },
}));
vi.mock('../services/goalService.js', () => ({
  default: { getUserGoalsForRange: vi.fn().mockResolvedValue({}) },
}));
vi.mock('../services/oralCareService.js', () => ({
  getBrushingStreak: mocks.getBrushingStreak,
}));
vi.mock('../utils/timezoneLoader.js', () => ({
  loadUserTimezone: vi.fn().mockResolvedValue('UTC'),
}));
vi.mock('../utils/firstDayOfWeek.js', () => ({
  loadFirstDayOfWeek: vi.fn().mockResolvedValue(1),
}));
vi.mock('../config/logging.js', () => ({ log: vi.fn() }));

import {
  clearMilestoneStatsCache,
  getMilestones,
  markMilestonesSeen,
  refreshMilestones,
} from '../services/milestoneService.js';

const NOW = new Date('2026-03-10T12:00:00Z');

function days(from: string, count: number): { entry_date: string }[] {
  const start = Date.parse(`${from}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => ({
    entry_date: new Date(start + i * 86_400_000).toISOString().slice(0, 10),
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  clearMilestoneStatsCache();
  mocks.repo.getWorkoutRows.mockResolvedValue([]);
  mocks.repo.getDistanceRows.mockResolvedValue([]);
  mocks.repo.countStrengthRecords.mockResolvedValue(0);
  mocks.repo.getFastingTotals.mockResolvedValue({
    completed: 0,
    longest_minutes: null,
  });
  mocks.repo.getMindfulnessMinutes.mockResolvedValue(0);
  mocks.repo.getChallengeTotals.mockResolvedValue({ finished: 0, won: 0 });
  mocks.repo.insertMilestones.mockImplementation(
    async (_user: string, rows: { milestone_id: string }[]) =>
      rows.map((row) => row.milestone_id)
  );
  mocks.getLoggedDates.mockResolvedValue([]);
  mocks.getBrushingStreak.mockResolvedValue({ current: 0, best: 0 });
  mocks.getUserPreferences.mockResolvedValue({ feature_choices: null });
});

const marker = {
  milestone_id: '_history',
  earned_at: new Date('2026-01-01T00:00:00Z'),
  value: 0,
  seen_at: new Date('2026-01-01T00:00:00Z'),
};

describe('refreshMilestones', () => {
  it('records past history as seen on the first run, with a summary marker', async () => {
    mocks.repo.listUserMilestones.mockResolvedValue([]);
    mocks.getLoggedDates.mockResolvedValue(days('2026-02-01', 10));
    const result = await refreshMilestones('u1', { now: NOW });
    expect(result.announced).toEqual([]);
    const rows = mocks.repo.insertMilestones.mock.calls[0]?.[1];
    expect(rows).toEqual([
      { milestone_id: 'logging_streak_7', value: 10, seen: true },
      { milestone_id: '_history', value: 1, seen: false },
    ]);
  });

  it('writes a seen marker when the first run finds nothing', async () => {
    mocks.repo.listUserMilestones.mockResolvedValue([]);
    await refreshMilestones('u1', { now: NOW });
    expect(mocks.repo.insertMilestones.mock.calls[0]?.[1]).toEqual([
      { milestone_id: '_history', value: 0, seen: true },
    ]);
  });

  it('announces what is newly earned after the first run', async () => {
    mocks.repo.listUserMilestones.mockResolvedValue([marker]);
    mocks.repo.getWorkoutRows.mockResolvedValue([
      {
        id: 'e1',
        exercise_name: 'Bench press',
        duration_minutes: 40,
        entry_date: '2026-03-10',
        exercise_preset_entry_id: null,
      },
    ]);
    const result = await refreshMilestones('u1', { now: NOW });
    expect(result.announced).toEqual(['first_workout']);
  });

  it('records a milestone of a feature off in both apps quietly', async () => {
    mocks.repo.listUserMilestones.mockResolvedValue([marker]);
    mocks.getUserPreferences.mockResolvedValue({
      feature_choices: {
        web: { oralCare: false },
        mobile: { oralCare: false },
      },
    });
    mocks.getBrushingStreak.mockResolvedValue({ current: 31, best: 31 });
    const result = await refreshMilestones('u1', { now: NOW });
    expect(result.announced).toEqual([]);
    expect(mocks.repo.insertMilestones.mock.calls[0]?.[1]).toEqual([
      { milestone_id: 'brushing_streak_30', value: 31, seen: true },
    ]);
  });

  it('does not announce a milestone another run already recorded', async () => {
    mocks.repo.listUserMilestones.mockResolvedValue([marker]);
    mocks.repo.getChallengeTotals.mockResolvedValue({ finished: 1, won: 0 });
    mocks.repo.insertMilestones.mockResolvedValue([]);
    const result = await refreshMilestones('u1', { now: NOW });
    expect(result.announced).toEqual([]);
  });
});

describe('getMilestones', () => {
  it('lists earned and unseen milestones, leaving out a feature off on the platform', async () => {
    mocks.getUserPreferences.mockResolvedValue({
      feature_choices: { mobile: { oralCare: false } },
    });
    mocks.repo.listUserMilestones.mockResolvedValue([
      {
        milestone_id: 'brushing_streak_30',
        earned_at: new Date('2026-03-02T00:00:00Z'),
        value: 30,
        seen_at: null,
      },
      {
        milestone_id: 'first_workout',
        earned_at: new Date('2026-03-01T00:00:00Z'),
        value: 1,
        seen_at: null,
      },
      { ...marker, value: 4, seen_at: null },
      {
        milestone_id: 'from_a_later_catalog',
        earned_at: new Date('2026-03-03T00:00:00Z'),
        value: 1,
        seen_at: null,
      },
    ]);
    const mobile = await getMilestones('u1', 'mobile');
    expect(mobile.earned.map((m) => m.id)).toEqual(['first_workout']);
    expect(mobile.unseen.map((m) => m.id)).toEqual(['first_workout']);
    expect(mobile.history).toEqual({ count: 4, seen: false });
    expect(mobile.groups.some((g) => g.group === 'brushing_streak')).toBe(
      false
    );

    const web = await getMilestones('u1', 'web');
    expect(web.unseen.map((m) => m.id)).toEqual([
      'first_workout',
      'brushing_streak_30',
    ]);
    expect(web.groups.some((g) => g.group === 'brushing_streak')).toBe(true);
  });
});

describe('markMilestonesSeen', () => {
  it('marks the ids and the summary, never the marker by id', async () => {
    mocks.repo.markSeen.mockResolvedValue(2);
    await markMilestonesSeen('u1', {
      ids: ['first_workout', '_history'],
      history: true,
    });
    expect(mocks.repo.markSeen).toHaveBeenCalledWith('u1', [
      'first_workout',
      '_history',
    ]);
    await markMilestonesSeen('u1', { ids: ['_history'] });
    expect(mocks.repo.markSeen).toHaveBeenLastCalledWith('u1', []);
  });
});
