import {
  addDays,
  classifyActivitySport,
  computeAdherence,
  dayStreaks,
  evaluateMilestones,
  featureChoicesSchema,
  instantToDay,
  isFeatureEnabled,
  isFeatureEnabledAnywhere,
  isPassiveEntry,
  MILESTONE_HISTORY_MARKER_ID,
  milestoneById,
  milestoneGroupById,
  weekStreaks,
  type AdherenceEntry,
  type EarnedMilestone,
  type FeatureChoices,
  type FeaturePlatform,
  type FeatureSources,
  type MarkMilestonesSeenBody,
  type MilestoneGroup,
  type MilestoneStat,
  type MilestoneStats,
  type MilestonesResponse,
  type SharedMedication,
} from '@workspace/shared';
import milestoneRepository, {
  type UserMilestoneRow,
} from '../models/milestoneRepository.js';
import engagementRepository from '../models/engagementRepository.js';
import { getNutritionData } from '../models/reportRepository.js';
import measurementRepository from '../models/measurementRepository.js';
import medicationRepository from '../models/medicationRepository.js';
import medicationEntryRepository from '../models/medicationEntryRepository.js';
import preferenceRepository from '../models/preferenceRepository.js';
import goalService from './goalService.js';
import { getBrushingStreak } from './oralCareService.js';
import { loadUserTimezone } from '../utils/timezoneLoader.js';
import { loadFirstDayOfWeek } from '../utils/firstDayOfWeek.js';
import { isShuttingDown } from '../utils/shutdownHooks.js';
import { log } from '../config/logging.js';

/**
 * Milestones: earned achievements (ids in the shared `milestones/catalog.ts`).
 * Stats are worked out from the person's history, `evaluateMilestones` says
 * what is newly earned, and new ones are recorded once (ON CONFLICT DO
 * NOTHING). Runs from the daily job, after a workout or fast is saved, and
 * when the apps read the list.
 *
 * The first evaluation for a person records everything already reached in
 * past history as seen, plus a `_history` marker row whose value is how many,
 * so the apps show one summary instead of a celebration per milestone.
 */

/** How far back the goal streaks (protein, calories, water) are read. The
 * coaches read 14 days; a milestone needs at most 30 in a row. */
const NUTRITION_LOOKBACK_DAYS = 90;
/** How far back medication adherence is read (the longest milestone is 90). */
const MEDICATION_LOOKBACK_DAYS = 365;
/** A list read reuses stats this fresh, so polling stays cheap. */
const STATS_TTL_MS = 10 * 60 * 1000;
/** People evaluated at once by the daily job. */
const CONCURRENT_USERS = 3;

const statsCache = new Map<string, { at: number; stats: MilestoneStats }>();

function dayOf(value: unknown): string {
  if (value instanceof Date) return instantToDay(value, 'UTC');
  return String(value).slice(0, 10);
}

function percentOf(total: unknown, goal: unknown): number | null {
  const goalValue = Number(goal);
  if (!Number.isFinite(goalValue) || goalValue <= 0) return null;
  const totalValue = Number(total);
  return ((Number.isFinite(totalValue) ? totalValue : 0) / goalValue) * 100;
}

/** The longest run of days that meet a rule, and the current one. */
function streakOf(days: Iterable<string>, today: string): MilestoneStat {
  return dayStreaks(days, today);
}

async function loggingStats(
  userId: string,
  today: string
): Promise<MilestoneStats> {
  const rows = (await engagementRepository.getLoggedDates(userId)) as {
    entry_date: unknown;
  }[];
  const days = rows
    .map((row) => dayOf(row.entry_date))
    .filter((d) => d <= today);
  const total = new Set(days).size;
  return {
    logging_streak_days: streakOf(days, today),
    days_logged: { best: total },
  };
}

async function nutritionStats(
  userId: string,
  today: string
): Promise<MilestoneStats> {
  const from = addDays(today, -NUTRITION_LOOKBACK_DAYS);
  const [rows, goals, water] = await Promise.all([
    getNutritionData(userId, from, today, []),
    goalService.getUserGoalsForRange(userId, from, today, true),
    measurementRepository.getWaterTotalsByDateRange(userId, from, today),
  ]);
  const goalFor = goals as Record<string, Record<string, unknown>>;
  const protein: string[] = [];
  const calories: string[] = [];
  for (const row of rows as {
    date: unknown;
    protein?: unknown;
    calories?: unknown;
  }[]) {
    const day = dayOf(row.date);
    const goal = goalFor[day];
    const proteinPct = percentOf(row.protein, goal?.protein);
    const caloriePct = percentOf(row.calories, goal?.calories);
    if (proteinPct !== null && proteinPct >= 100) protein.push(day);
    // As the coaches count it: within 10% of the goal.
    if (caloriePct !== null && caloriePct >= 90 && caloriePct <= 110) {
      calories.push(day);
    }
  }
  const waterDays: string[] = [];
  for (const row of water as { entry_date: unknown; total_ml: unknown }[]) {
    const day = dayOf(row.entry_date);
    const pct = percentOf(row.total_ml, goalFor[day]?.water_goal_ml);
    if (pct !== null && pct >= 100) waterDays.push(day);
  }
  return {
    protein_goal_streak_days: streakOf(protein, today),
    calorie_range_streak_days: streakOf(calories, today),
    water_goal_streak_days: streakOf(waterDays, today),
  };
}

async function workoutStats(
  userId: string,
  today: string
): Promise<MilestoneStats> {
  const [rows, firstDayOfWeek] = await Promise.all([
    milestoneRepository.getWorkoutRows(userId, today),
    loadFirstDayOfWeek(userId),
  ]);
  const sessions = new Set<string>();
  const days: string[] = [];
  for (const row of rows) {
    if (
      isPassiveEntry({
        name: row.exercise_name ?? '',
        durationMinutes: Number(row.duration_minutes),
      })
    ) {
      continue;
    }
    // A logged workout preset is one workout, whatever it holds.
    sessions.add(row.exercise_preset_entry_id ?? row.id);
    days.push(dayOf(row.entry_date));
  }
  return {
    workouts: { best: sessions.size },
    training_streak_weeks: weekStreaks(days, today, firstDayOfWeek),
  };
}

async function runningStats(
  userId: string,
  today: string
): Promise<MilestoneStats> {
  const rows = await milestoneRepository.getDistanceRows(userId, today);
  let totalKm = 0;
  let longestKm = 0;
  for (const row of rows) {
    const km = Number(row.distance);
    if (!(km > 0)) continue;
    const { sport } = classifyActivitySport({
      exerciseName: row.exercise_name,
      category: row.category,
      notes: row.notes,
      providerName: row.provider_name,
      detailData: row.detail_data,
      exerciseSourceId: row.exercise_source_id,
    });
    if (sport !== 'running') continue;
    totalKm += km;
    longestKm = Math.max(longestKm, km);
  }
  return {
    running_km: { best: Math.floor(totalKm) },
    longest_run_m: { best: Math.round(longestKm * 1000) },
  };
}

async function strengthStats(
  userId: string,
  today: string
): Promise<MilestoneStats> {
  return {
    strength_prs: {
      best: await milestoneRepository.countStrengthRecords(userId, today),
    },
  };
}

async function fastingStats(userId: string): Promise<MilestoneStats> {
  const totals = await milestoneRepository.getFastingTotals(userId);
  return {
    fasts_completed: { best: totals.completed },
    longest_fast_hours: {
      best:
        totals.longest_minutes === null
          ? 0
          : Math.floor((totals.longest_minutes / 60) * 10) / 10,
    },
  };
}

async function mindfulnessStats(userId: string): Promise<MilestoneStats> {
  return {
    mindfulness_minutes: {
      best: await milestoneRepository.getMindfulnessMinutes(userId),
    },
  };
}

async function medicationStats(
  userId: string,
  tz: string,
  today: string
): Promise<MilestoneStats> {
  const from = addDays(today, -(MEDICATION_LOOKBACK_DAYS - 1));
  const [medications, entries] = await Promise.all([
    medicationRepository.listMedications(userId),
    medicationEntryRepository.listEntriesWithInjections(userId, {
      fromDate: from,
      toDate: today,
    }),
  ]);
  if ((medications as unknown[]).length === 0) {
    return { medication_streak_days: { best: 0, current: 0 } };
  }
  const adherence = computeAdherence({
    medications: medications as SharedMedication[],
    entries: (entries as (AdherenceEntry & { entry_date: unknown })[]).map(
      (entry) => ({ ...entry, entry_date: dayOf(entry.entry_date) })
    ),
    endDate: today,
    timezone: tz,
    windowDays: MEDICATION_LOOKBACK_DAYS,
  });
  // A day with nothing due or logged neither counts nor breaks a run, as in
  // the adherence streak.
  let best = 0;
  let run = 0;
  for (const day of adherence.days) {
    if (day.due === 0 && day.prnTaken === 0) continue;
    const perfect = day.due > 0 ? day.taken === day.due : day.prnTaken > 0;
    run = perfect ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return {
    medication_streak_days: {
      best: Math.max(best, adherence.streak),
      current: adherence.streak,
    },
  };
}

async function brushingStats(userId: string): Promise<MilestoneStats> {
  return { brushing_streak_days: await getBrushingStreak(userId) };
}

async function challengeStats(userId: string): Promise<MilestoneStats> {
  const totals = await milestoneRepository.getChallengeTotals(userId);
  return {
    challenges_finished: { best: totals.finished },
    challenges_won: { best: totals.won },
  };
}

/** One part failing leaves its metrics out, so their milestones wait for the
 * next run instead of the whole evaluation failing. */
async function settle(
  name: string,
  userId: string,
  part: Promise<MilestoneStats>
): Promise<MilestoneStats> {
  try {
    return await part;
  } catch (error) {
    log('warn', `Milestone stats (${name}) failed for user ${userId}:`, error);
    return {};
  }
}

/** The numbers milestones are measured on, from the person's history. */
export async function buildMilestoneStats(
  userId: string,
  tz: string,
  now: Date = new Date()
): Promise<MilestoneStats> {
  const today = instantToDay(now, tz);
  const parts = await Promise.all([
    settle('logging', userId, loggingStats(userId, today)),
    settle('nutrition', userId, nutritionStats(userId, today)),
    settle('workouts', userId, workoutStats(userId, today)),
    settle('running', userId, runningStats(userId, today)),
    settle('strength', userId, strengthStats(userId, today)),
    settle('fasting', userId, fastingStats(userId)),
    settle('mindfulness', userId, mindfulnessStats(userId)),
    settle('medications', userId, medicationStats(userId, tz, today)),
    settle('brushing', userId, brushingStats(userId)),
    settle('challenges', userId, challengeStats(userId)),
  ]);
  return Object.assign({}, ...parts) as MilestoneStats;
}

function sourcesOf(choices: unknown): FeatureSources {
  const parsed = featureChoicesSchema.safeParse(choices ?? {});
  return {
    choices: parsed.success ? (parsed.data as FeatureChoices) : null,
    cycleEnabled: null,
  };
}

/** Whether a group shows: on this platform, or in at least one app. */
function groupShown(
  sources: FeatureSources,
  platform: FeaturePlatform | undefined
): (group: MilestoneGroup) => boolean {
  return (group) => {
    if (!group.feature) return true;
    return platform
      ? isFeatureEnabled(group.feature, platform, sources)
      : isFeatureEnabledAnywhere(group.feature, sources);
  };
}

export interface MilestoneRefresh {
  stats: MilestoneStats;
  /** Milestones recorded by this run, as unseen (to announce). */
  announced: string[];
}

/**
 * Works out the stats, records what is newly earned and returns what was
 * announced. `reuseStats` takes stats from the last few minutes instead of
 * reading the history again.
 */
export async function refreshMilestones(
  userId: string,
  options: { now?: Date; reuseStats?: boolean } = {}
): Promise<MilestoneRefresh> {
  const now = options.now ?? new Date();
  const [rows, preferences, tz] = await Promise.all([
    milestoneRepository.listUserMilestones(userId),
    preferenceRepository.getUserPreferences(userId),
    loadUserTimezone(userId),
  ]);
  const cached = statsCache.get(userId);
  let stats: MilestoneStats;
  if (
    options.reuseStats &&
    cached &&
    now.getTime() - cached.at < STATS_TTL_MS
  ) {
    stats = cached.stats;
  } else {
    stats = await buildMilestoneStats(userId, tz, now);
    statsCache.set(userId, { at: now.getTime(), stats });
  }

  const sources = sourcesOf(preferences?.feature_choices);
  const firstRun = !rows.some(
    (row) => row.milestone_id === MILESTONE_HISTORY_MARKER_ID
  );
  const { newlyEarned } = evaluateMilestones(
    stats,
    rows.map((row) => row.milestone_id)
  );
  const shownAnywhere = groupShown(sources, undefined);
  const toInsert = newlyEarned.map((milestone) => {
    const definition = milestoneById(milestone.id);
    const group = definition ? milestoneGroupById(definition.group) : undefined;
    // A feature that is off everywhere is recorded quietly: never announced.
    const quiet = firstRun || (group ? !shownAnywhere(group) : true);
    return { milestone_id: milestone.id, value: milestone.value, seen: quiet };
  });
  if (firstRun) {
    toInsert.push({
      milestone_id: MILESTONE_HISTORY_MARKER_ID,
      value: newlyEarned.length,
      seen: newlyEarned.length === 0,
    });
  }
  const inserted = new Set(
    await milestoneRepository.insertMilestones(userId, toInsert)
  );
  const announced = toInsert
    .filter(
      (row) =>
        !row.seen &&
        row.milestone_id !== MILESTONE_HISTORY_MARKER_ID &&
        inserted.has(row.milestone_id)
    )
    .map((row) => row.milestone_id);
  return { stats, announced };
}

/** Best effort after a workout or fast is saved: never fails the request. */
export function refreshMilestonesInBackground(userId: string): void {
  statsCache.delete(userId);
  const run = async () => {
    const preferences = await preferenceRepository.getUserPreferences(userId);
    if (
      !isFeatureEnabledAnywhere(
        'milestones',
        sourcesOf(preferences?.feature_choices)
      )
    ) {
      return;
    }
    await refreshMilestones(userId);
  };
  run().catch((error: unknown) => {
    log('warn', `Milestone refresh failed for user ${userId}:`, error);
  });
}

function toEarned(row: UserMilestoneRow, group: string): EarnedMilestone {
  return {
    id: row.milestone_id,
    group,
    earned_at: new Date(row.earned_at).toISOString(),
    value: row.value === null ? null : Number(row.value),
    seen: row.seen_at !== null,
  };
}

/** Earned milestones, each group's next target and the unseen ones. */
export async function getMilestones(
  userId: string,
  platform?: FeaturePlatform
): Promise<MilestonesResponse> {
  const { stats } = await refreshMilestones(userId, { reuseStats: true });
  const [rows, preferences] = await Promise.all([
    milestoneRepository.listUserMilestones(userId),
    preferenceRepository.getUserPreferences(userId),
  ]);
  const shown = groupShown(sourcesOf(preferences?.feature_choices), platform);

  const earned: EarnedMilestone[] = [];
  let history: MilestonesResponse['history'] = null;
  for (const row of rows) {
    if (row.milestone_id === MILESTONE_HISTORY_MARKER_ID) {
      const count = Number(row.value ?? 0);
      if (count > 0) history = { count, seen: row.seen_at !== null };
      continue;
    }
    const definition = milestoneById(row.milestone_id);
    const group = definition ? milestoneGroupById(definition.group) : undefined;
    // An id this build does not know (a later catalog) is left out.
    if (!definition || !group || !shown(group)) continue;
    earned.push(toEarned(row, definition.group));
  }
  const { groups } = evaluateMilestones(
    stats,
    earned.map((item) => item.id),
    shown
  );
  const unseen = earned
    .filter((item) => !item.seen)
    .sort((a, b) => a.earned_at.localeCompare(b.earned_at));
  return { earned, groups, unseen, history };
}

export async function markMilestonesSeen(
  userId: string,
  body: MarkMilestonesSeenBody
): Promise<{ updated: number }> {
  const ids = [...(body.ids ?? [])].filter(
    (id) => id !== MILESTONE_HISTORY_MARKER_ID
  );
  if (body.history) ids.push(MILESTONE_HISTORY_MARKER_ID);
  return { updated: await milestoneRepository.markSeen(userId, ids) };
}

/** The daily job: everyone with milestones on in at least one app. */
export async function runMilestoneJob(now: Date = new Date()): Promise<void> {
  const candidates = (await milestoneRepository.listMilestoneCandidates())
    .filter((candidate) =>
      isFeatureEnabledAnywhere(
        'milestones',
        sourcesOf(candidate.feature_choices)
      )
    )
    .map((candidate) => candidate.user_id);
  for (
    let i = 0;
    i < candidates.length && !isShuttingDown();
    i += CONCURRENT_USERS
  ) {
    await Promise.all(
      candidates.slice(i, i + CONCURRENT_USERS).map(async (userId) => {
        try {
          await refreshMilestones(userId, { now });
        } catch (error) {
          log('error', `Milestone job failed for user ${userId}:`, error);
        }
      })
    );
  }
  statsCache.clear();
}

/** For tests: forget cached stats. */
export function clearMilestoneStatsCache(): void {
  statsCache.clear();
}

export default {
  buildMilestoneStats,
  refreshMilestones,
  refreshMilestonesInBackground,
  getMilestones,
  markMilestonesSeen,
  runMilestoneJob,
};
