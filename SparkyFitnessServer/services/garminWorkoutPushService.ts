import { todayInZone, type RunProgramNextResponse } from '@workspace/shared';
import { loadUserTimezone } from '../utils/timezoneLoader.js';
import { getRunProgram } from '../models/runProgramRepository.js';
import garminConnectService from '../integrations/garminconnect/garminConnectService.js';

type NextWorkout = NonNullable<RunProgramNextResponse['workout']>;
type ProgramStep = NextWorkout['steps'][number];

/** One step as the Garmin microservice's `/workouts/push_run` takes it. */
export interface GarminRunStep {
  kind: ProgramStep['kind'];
  seconds: number;
  pace_min_seconds_per_km?: number;
  pace_max_seconds_per_km?: number;
  heart_rate_min_bpm?: number;
  heart_rate_max_bpm?: number;
}

export type PushNextRunWorkoutResult =
  | { status: 'no_workout' }
  | {
      status: 'pushed';
      workoutId: number | string;
      date: string;
      name: string;
      steps: number;
    };

/**
 * Only the person's own paces and heart-rate bands travel as watch targets;
 * a step with just an effort (the built-in programs) goes up as time only.
 */
export function toGarminRunSteps(steps: ProgramStep[]): GarminRunStep[] {
  return steps.map((step) => ({
    kind: step.kind,
    seconds: step.seconds,
    ...(step.pace
      ? {
          pace_min_seconds_per_km: step.pace.minSecondsPerKm,
          pace_max_seconds_per_km: step.pace.maxSecondsPerKm,
        }
      : {}),
    ...(step.heartRate
      ? {
          heart_rate_min_bpm: step.heartRate.minBpm,
          heart_rate_max_bpm: step.heartRate.maxBpm,
        }
      : {}),
  }));
}

export function garminWorkoutName(
  programName: string | null,
  week: number,
  day: number,
  title: string | null
): string {
  const base = programName?.trim() || 'Sparky run';
  const where = `W${week + 1}D${day + 1}`;
  return title ? `${base} ${where}: ${title}` : `${base} ${where}`;
}

/**
 * Sends the run program's next workout to Garmin Connect, scheduled on `date`
 * (the person's today by default). Garmin Connect delivers it to the watch.
 */
export async function pushNextRunWorkoutToGarmin(
  userId: string,
  authenticatedUserId: string,
  date?: string
): Promise<PushNextRunWorkoutResult> {
  const program = await getRunProgram(userId, authenticatedUserId);
  const due = program?.enabled ? program.workouts[program.next_index] : null;
  if (!program || !due) return { status: 'no_workout' };

  const day = date ?? todayInZone(await loadUserTimezone(userId));
  const name = garminWorkoutName(
    program.name,
    due.week,
    due.day,
    due.title ?? null
  );
  const steps = toGarminRunSteps(due.plan.steps);
  const workoutId = await garminConnectService.pushRunWorkout(userId, {
    name,
    date: day,
    activity: program.activity ?? 'run',
    steps,
  });
  return { status: 'pushed', workoutId, date: day, name, steps: steps.length };
}
