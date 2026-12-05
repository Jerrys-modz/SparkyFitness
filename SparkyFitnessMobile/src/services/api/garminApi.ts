import { apiFetch } from './apiClient';

const SERVICE = 'Garmin API';

interface GarminStatusResponse {
  isLinked: boolean;
}

export type PushRunWorkoutResult =
  | { status: 'no_workout' }
  | {
      status: 'pushed';
      workoutId: number | string;
      date: string;
      name: string;
      steps: number;
    };

export type PushRunWeekResult =
  | { status: 'no_workout' }
  | {
      status: 'pushed';
      workouts: {
        date: string;
        name: string;
        workoutId: number | string;
        replaced: boolean;
      }[];
    };

/** Sends the program's workouts for the coming week to Garmin Connect. */
export const pushRunWeekToGarmin = (
  indoor = false,
  scope: 'week' | 'program' = 'week'
): Promise<PushRunWeekResult> =>
  apiFetch<PushRunWeekResult>({
    endpoint: '/api/integrations/garmin/push-run-week',
    serviceName: SERVICE,
    operation: 'send run week to Garmin',
    method: 'POST',
    body: {
      ...(indoor ? { indoor } : {}),
      ...(scope === 'program' ? { scope } : {}),
    },
  });

export interface PushStrengthWorkoutResult {
  status: 'pushed';
  workoutId: number | string;
  date: string;
  name: string;
  exercises: number;
  /** Exercises Garmin's catalog had no name for; they go up as generic steps. */
  unmatched: string[];
}

/** Whether a Garmin Connect account is linked on the server. */
export const fetchGarminLinked = async (): Promise<boolean> => {
  const status = await apiFetch<GarminStatusResponse>({
    endpoint: '/api/integrations/garmin/status',
    serviceName: SERVICE,
    operation: 'fetch Garmin status',
  });
  return Boolean(status.isLinked);
};

/** Sends the run program's next workout to Garmin Connect, scheduled on `date`. */
export const pushRunWorkoutToGarmin = (
  date: string,
  indoor = false
): Promise<PushRunWorkoutResult> =>
  apiFetch<PushRunWorkoutResult>({
    endpoint: '/api/integrations/garmin/push-run-workout',
    serviceName: SERVICE,
    operation: 'send run workout to Garmin',
    method: 'POST',
    body: indoor ? { date, indoor } : { date },
  });

/** Sends a saved strength workout to Garmin Connect, scheduled on `date`. */
export const pushStrengthWorkoutToGarmin = (
  presetId: string,
  date: string
): Promise<PushStrengthWorkoutResult> =>
  apiFetch<PushStrengthWorkoutResult>({
    endpoint: '/api/integrations/garmin/push-strength-workout',
    serviceName: SERVICE,
    operation: 'send strength workout to Garmin',
    method: 'POST',
    body: { preset_id: presetId, date },
  });
