import { z } from 'zod';
import {
  addDays,
  projectRuns,
  todayInZone,
  type RunProgramNextResponse,
} from '@workspace/shared';
import { loadUserTimezone } from '../utils/timezoneLoader.js';
import { getRunProgram } from '../models/runProgramRepository.js';
import { getWorkoutPresetById } from '../models/workoutPresetRepository.js';
import garminConnectService from '../integrations/garminconnect/garminConnectService.js';

type NextWorkout = NonNullable<RunProgramNextResponse['workout']>;
type ProgramStep = NextWorkout['steps'][number];

/** One step as the Garmin microservice's `/workouts/push_run` takes it. */
export interface GarminRunStep {
  kind: ProgramStep['kind'];
  seconds: number;
  meters?: number;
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
    ...(step.meters ? { meters: step.meters } : {}),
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
  date?: string,
  indoor = false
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
    indoor,
    steps,
  });
  return { status: 'pushed', workoutId, date: day, name, steps: steps.length };
}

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

/** Days ahead (today included) a week push schedules. */
const WEEK_DAYS = 7;

/** The Garmin service takes this many workouts per request. */
const PUSH_BATCH_SIZE = 14;

/** `week`: the next 7 days. `program`: every workout the program has left. */
export type PushRunScope = 'week' | 'program';

/**
 * Sends the run program's workouts for the coming week (or all it has left,
 * with `scope: 'program'`) to Garmin Connect, each
 * on the day the program's calendar puts it. With no weekdays chosen the
 * program only knows its next workout, so that one goes up for today.
 */
export async function pushRunProgramWeekToGarmin(
  userId: string,
  authenticatedUserId: string,
  indoor = false,
  scope: PushRunScope = 'week'
): Promise<PushRunWeekResult> {
  const program = await getRunProgram(userId, authenticatedUserId);
  if (!program?.enabled || program.next_index >= program.workouts.length) {
    return { status: 'no_workout' };
  }
  const today = todayInZone(await loadUserTimezone(userId));
  const wholeProgram = scope === 'program';
  const lastDay = addDays(today, WEEK_DAYS - 1);
  const runs =
    program.run_days.length === 0
      ? [{ index: program.next_index, day: today }]
      : projectRuns({
          total: program.workouts.length,
          next: program.next_index,
          schedule: {
            runDays: program.run_days,
            startDay: program.start_date,
            endDay: program.end_date,
          },
          today,
          doneToday: program.last_done_date === today,
          limit: wholeProgram ? program.workouts.length : WEEK_DAYS,
        }).filter((run) => wholeProgram || run.day <= lastDay);
  if (runs.length === 0) return { status: 'no_workout' };

  const workouts = runs.flatMap((run) => {
    const due = program.workouts[run.index];
    if (!due) return [];
    return [
      {
        name: garminWorkoutName(
          program.name,
          due.week,
          due.day,
          due.title ?? null
        ),
        date: run.day,
        activity: program.activity ?? 'run',
        indoor,
        steps: toGarminRunSteps(due.plan.steps),
      },
    ];
  });
  const pushed: Awaited<ReturnType<typeof garminConnectService.pushRunWeek>> =
    [];
  for (let from = 0; from < workouts.length; from += PUSH_BATCH_SIZE) {
    pushed.push(
      ...(await garminConnectService.pushRunWeek(
        userId,
        workouts.slice(from, from + PUSH_BATCH_SIZE)
      ))
    );
  }
  return { status: 'pushed', workouts: pushed };
}

const num = z.coerce.number().nullable();

/** What the push reads of a saved workout; weights are kilograms. */
const presetForGarminSchema = z.object({
  name: z.string(),
  exercises: z.array(
    z.object({
      exercise_name: z.string(),
      sets: z.array(
        z.object({
          reps: num,
          weight: num,
          duration: num,
          rest_time: num,
        })
      ),
    })
  ),
});

export type PushStrengthWorkoutResult =
  | { status: 'not_found' }
  | { status: 'empty' }
  | {
      status: 'pushed';
      workoutId: number | string;
      date: string;
      name: string;
      exercises: number;
      unmatched: string[];
    };

/** Sends a saved strength workout to Garmin Connect, scheduled on `date`. */
export async function pushPresetToGarmin(
  userId: string,
  presetId: number | string,
  date?: string
): Promise<PushStrengthWorkoutResult> {
  const row: unknown = await getWorkoutPresetById(presetId, userId);
  const parsed = presetForGarminSchema.safeParse(row);
  if (!parsed.success) return { status: 'not_found' };
  const preset = parsed.data;
  if (preset.exercises.length === 0) return { status: 'empty' };

  const day = date ?? todayInZone(await loadUserTimezone(userId));
  const { workoutId, unmatched } =
    await garminConnectService.pushStrengthWorkout(userId, {
      name: preset.name,
      date: day,
      exercises: preset.exercises.map((exercise) => ({
        name: exercise.exercise_name,
        sets: exercise.sets.map((set) => ({
          reps: set.reps && set.reps > 0 ? set.reps : null,
          weight_kg: set.weight && set.weight > 0 ? set.weight : null,
          duration_seconds:
            set.duration && set.duration > 0 ? set.duration : null,
          rest_seconds:
            set.rest_time && set.rest_time > 0 ? set.rest_time : null,
        })),
      })),
    });
  return {
    status: 'pushed',
    workoutId,
    date: day,
    name: preset.name,
    exercises: preset.exercises.length,
    unmatched,
  };
}
