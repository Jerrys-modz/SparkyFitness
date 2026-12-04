import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  garminWorkoutName,
  pushNextRunWorkoutToGarmin,
  toGarminRunSteps,
} from '../services/garminWorkoutPushService.js';
import { getRunProgram } from '../models/runProgramRepository.js';
import garminConnectService from '../integrations/garminconnect/garminConnectService.js';

vi.mock('../utils/timezoneLoader.js', () => ({
  loadUserTimezone: vi.fn().mockResolvedValue('UTC'),
}));
vi.mock('../models/runProgramRepository.js', () => ({
  getRunProgram: vi.fn(),
}));
vi.mock('../integrations/garminconnect/garminConnectService.js', () => ({
  default: { pushRunWorkout: vi.fn() },
}));

const steps = [
  { kind: 'warmup' as const, seconds: 300 },
  {
    kind: 'work' as const,
    seconds: 600,
    pace: { minSecondsPerKm: 300, maxSecondsPerKm: 330 },
  },
  {
    kind: 'recovery' as const,
    seconds: 90,
    heartRate: { minBpm: 100, maxBpm: 130 },
  },
];

const program = {
  id: 'p1',
  program_id: 'custom:abc',
  name: '10K build',
  activity: 'run' as const,
  enabled: true,
  next_index: 1,
  workouts: [
    { week: 0, day: 1, plan: { style: 'fastEasy' as const, steps } },
    {
      week: 0,
      day: 3,
      title: 'Tempo',
      plan: { style: 'fastEasy' as const, steps },
    },
  ],
  adjustment_log: [],
  effort_log: [],
  completion_log: [],
  run_days: [],
  start_date: null,
  end_date: null,
  last_done_date: null,
  updated_at: '2026-12-01T00:00:00.000Z',
};

beforeEach(() => vi.clearAllMocks());

describe('garmin workout push', () => {
  it('maps paces and heart-rate bands to watch targets, effort-only steps to time', () => {
    expect(toGarminRunSteps(steps)).toEqual([
      { kind: 'warmup', seconds: 300 },
      {
        kind: 'work',
        seconds: 600,
        pace_min_seconds_per_km: 300,
        pace_max_seconds_per_km: 330,
      },
      {
        kind: 'recovery',
        seconds: 90,
        heart_rate_min_bpm: 100,
        heart_rate_max_bpm: 130,
      },
    ]);
  });

  it('names the workout after the program, week and day', () => {
    expect(garminWorkoutName('10K build', 0, 3, 'Tempo')).toBe(
      '10K build W1D4: Tempo'
    );
    expect(garminWorkoutName(null, 2, 0, null)).toBe('Sparky run W3D1');
  });

  it('uploads the due workout on the given day', async () => {
    vi.mocked(getRunProgram).mockResolvedValue(program);
    vi.mocked(garminConnectService.pushRunWorkout).mockResolvedValue(555);
    const result = await pushNextRunWorkoutToGarmin('u', 'u', '2026-12-05');
    expect(result).toEqual({
      status: 'pushed',
      workoutId: 555,
      date: '2026-12-05',
      name: '10K build W1D4: Tempo',
      steps: 3,
    });
    expect(garminConnectService.pushRunWorkout).toHaveBeenCalledWith(
      'u',
      expect.objectContaining({ date: '2026-12-05', activity: 'run' })
    );
  });

  it('says there is no workout when the program is off or finished', async () => {
    vi.mocked(getRunProgram).mockResolvedValue({ ...program, enabled: false });
    expect(await pushNextRunWorkoutToGarmin('u', 'u')).toEqual({
      status: 'no_workout',
    });
    vi.mocked(getRunProgram).mockResolvedValue({ ...program, next_index: 2 });
    expect(await pushNextRunWorkoutToGarmin('u', 'u')).toEqual({
      status: 'no_workout',
    });
    expect(garminConnectService.pushRunWorkout).not.toHaveBeenCalled();
  });
});
