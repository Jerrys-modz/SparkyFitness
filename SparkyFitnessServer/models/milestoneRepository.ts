import type { PoolClient } from 'pg';
import { getClient, getSystemClient } from '../db/poolManager.js';
import { bodyWeightJoinSql, setLoadSql } from '../utils/exerciseLoadSql.js';

/**
 * Milestones (`user_milestones`, owner-only) and the lifetime numbers they are
 * measured on. Every query runs as the owner (`getClient(userId, userId)`).
 */

export interface UserMilestoneRow {
  milestone_id: string;
  earned_at: Date;
  value: number | null;
  seen_at: Date | null;
}

export interface NewMilestoneRow {
  milestone_id: string;
  value: number | null;
  /** Recorded as already seen (past history, or a feature that is off). */
  seen: boolean;
}

export interface WorkoutRow {
  id: string;
  exercise_name: string | null;
  duration_minutes: number | string | null;
  entry_date: string;
  exercise_preset_entry_id: string | null;
}

export interface DistanceRow {
  exercise_name: string | null;
  category: string | null;
  notes: string | null;
  distance: number | string;
  provider_name: string | null;
  detail_data: unknown;
  exercise_source_id: string | null;
}

export interface FastingTotals {
  completed: number;
  longest_minutes: number | null;
}

export interface ChallengeTotals {
  finished: number;
  won: number;
}

async function asOwner<T>(
  userId: string,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getClient(userId, userId);
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

async function listUserMilestones(userId: string): Promise<UserMilestoneRow[]> {
  return asOwner(userId, async (client) => {
    const { rows } = await client.query(
      `SELECT milestone_id, earned_at, value, seen_at
         FROM user_milestones
        WHERE user_id = $1
        ORDER BY earned_at DESC, milestone_id`,
      [userId]
    );
    return rows as UserMilestoneRow[];
  });
}

/** Records milestones once; a milestone already recorded is left alone.
 * Returns the ids actually inserted. */
async function insertMilestones(
  userId: string,
  milestones: readonly NewMilestoneRow[]
): Promise<string[]> {
  if (milestones.length === 0) return [];
  return asOwner(userId, async (client) => {
    const { rows } = await client.query(
      `INSERT INTO user_milestones (user_id, milestone_id, value, seen_at)
       SELECT $1, m.milestone_id, m.value, CASE WHEN m.seen THEN now() END
         FROM jsonb_to_recordset($2::jsonb)
           AS m(milestone_id text, value double precision, seen boolean)
       ON CONFLICT (user_id, milestone_id) DO NOTHING
       RETURNING milestone_id`,
      [userId, JSON.stringify(milestones)]
    );
    return (rows as { milestone_id: string }[]).map((row) => row.milestone_id);
  });
}

async function markSeen(
  userId: string,
  milestoneIds: readonly string[]
): Promise<number> {
  if (milestoneIds.length === 0) return 0;
  return asOwner(userId, async (client) => {
    const result = await client.query(
      `UPDATE user_milestones SET seen_at = now()
        WHERE user_id = $1 AND milestone_id = ANY($2::text[]) AND seen_at IS NULL`,
      [userId, milestoneIds]
    );
    return result.rowCount ?? 0;
  });
}

/** Exercise entries up to `today`, for counting workouts and training weeks. */
async function getWorkoutRows(
  userId: string,
  today: string
): Promise<WorkoutRow[]> {
  return asOwner(userId, async (client) => {
    const { rows } = await client.query(
      `SELECT id, exercise_name, duration_minutes,
              entry_date::text AS entry_date, exercise_preset_entry_id
         FROM exercise_entries
        WHERE user_id = $1 AND entry_date <= $2::date`,
      [userId, today]
    );
    return rows as WorkoutRow[];
  });
}

/** Every activity with a distance, with what decides its sport. */
async function getDistanceRows(
  userId: string,
  today: string
): Promise<DistanceRow[]> {
  return asOwner(userId, async (client) => {
    const { rows } = await client.query(
      `SELECT ee.exercise_name, ee.category, ee.notes, ee.distance,
              d.provider_name, d.detail_data, x.source_id AS exercise_source_id
         FROM exercise_entries ee
         LEFT JOIN exercises x ON x.id = ee.exercise_id
         LEFT JOIN LATERAL (
           SELECT provider_name, detail_data
             FROM exercise_entry_activity_details
            WHERE exercise_entry_id = ee.id
            ORDER BY CASE WHEN detail_type LIKE '%activity_data%' THEN 0 ELSE 1 END
            LIMIT 1
         ) d ON TRUE
        WHERE ee.user_id = $1 AND ee.entry_date <= $2::date
          AND ee.distance > 0 AND ee.duration_minutes > 0
          AND ee.exercise_name != 'Active Calories'`,
      [userId, today]
    );
    return rows as DistanceRow[];
  });
}

/**
 * How many times a strength record was beaten: per exercise, every entry whose
 * best estimated 1RM (Epley, as the PR matrix) is above every earlier entry's.
 * The first entry of an exercise sets the mark and is not a record.
 */
async function countStrengthRecords(
  userId: string,
  today: string
): Promise<number> {
  return asOwner(userId, async (client) => {
    const { rows } = await client.query(
      `WITH per_entry AS (
         SELECT e.id, e.exercise_name, e.entry_date,
                MAX((${setLoadSql('e', 's')}) * (1 + s.reps / 30.0)) AS best
           FROM exercise_entry_sets s
           JOIN exercise_entries e ON s.exercise_entry_id = e.id
           ${bodyWeightJoinSql('e')}
           LEFT JOIN exercise_preset_entries epe ON epe.id = e.exercise_preset_entry_id
          WHERE e.user_id = $1 AND e.entry_date <= $2::date
            AND (${setLoadSql('e', 's')}) > 0 AND s.reps > 0
            AND COALESCE(s.set_type, '') NOT ILIKE 'warm%'
            AND COALESCE(epe.workout_format, 'standard') = 'standard'
          GROUP BY e.id, e.exercise_name, e.entry_date
       ),
       ranked AS (
         SELECT best,
                MAX(best) OVER (
                  PARTITION BY exercise_name ORDER BY entry_date, id
                  ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
                ) AS before
           FROM per_entry
       )
       SELECT COUNT(*)::int AS records FROM ranked
        WHERE before IS NOT NULL AND best > before`,
      [userId, today]
    );
    return Number((rows[0] as { records?: number } | undefined)?.records ?? 0);
  });
}

async function getFastingTotals(userId: string): Promise<FastingTotals> {
  return asOwner(userId, async (client) => {
    const { rows } = await client.query(
      `SELECT COUNT(*)::int AS completed, MAX(duration_minutes) AS longest_minutes
         FROM fasting_logs
        WHERE user_id = $1 AND status = 'COMPLETED' AND duration_minutes > 0`,
      [userId]
    );
    const row = rows[0] as
      | { completed: number; longest_minutes: number | string | null }
      | undefined;
    return {
      completed: Number(row?.completed ?? 0),
      longest_minutes:
        row?.longest_minutes === null || row?.longest_minutes === undefined
          ? null
          : Number(row.longest_minutes),
    };
  });
}

async function getMindfulnessMinutes(userId: string): Promise<number> {
  return asOwner(userId, async (client) => {
    const { rows } = await client.query(
      `SELECT COALESCE(SUM(duration_seconds), 0) AS seconds
         FROM mindfulness_sessions
        WHERE user_id = $1 AND duration_seconds > 0`,
      [userId]
    );
    return Math.floor(
      Number((rows[0] as { seconds?: unknown } | undefined)?.seconds ?? 0) / 60
    );
  });
}

/**
 * Challenges the person took part in that have ended, and those where they
 * were a winner of the last scored period.
 */
async function getChallengeTotals(userId: string): Promise<ChallengeTotals> {
  return asOwner(userId, async (client) => {
    const { rows } = await client.query(
      `SELECT
         (SELECT COUNT(*)::int FROM challenge_members m
            JOIN challenges c ON c.id = m.challenge_id
           WHERE m.user_id = $1 AND c.ended_at IS NOT NULL) AS finished,
         (SELECT COUNT(DISTINCT r.challenge_id)::int FROM challenge_results r
            JOIN challenges c ON c.id = r.challenge_id
           WHERE r.user_id = $1 AND r.is_winner AND c.ended_at IS NOT NULL
             AND r.period_start = (
               SELECT MAX(last.period_start) FROM challenge_results last
                WHERE last.challenge_id = r.challenge_id
             )) AS won`,
      [userId]
    );
    const row = rows[0] as { finished?: number; won?: number } | undefined;
    return {
      finished: Number(row?.finished ?? 0),
      won: Number(row?.won ?? 0),
    };
  });
}

/** People to evaluate in the daily job, with their feature choices. */
async function listMilestoneCandidates(): Promise<
  { user_id: string; feature_choices: unknown }[]
> {
  const client = await getSystemClient();
  try {
    const { rows } = await client.query(
      `SELECT u.id AS user_id, up.feature_choices
         FROM public."user" u
         LEFT JOIN user_preferences up ON up.user_id = u.id`
    );
    return rows as { user_id: string; feature_choices: unknown }[];
  } finally {
    client.release();
  }
}

export default {
  listUserMilestones,
  insertMilestones,
  markSeen,
  getWorkoutRows,
  getDistanceRows,
  countStrengthRecords,
  getFastingTotals,
  getMindfulnessMinutes,
  getChallengeTotals,
  listMilestoneCandidates,
};
