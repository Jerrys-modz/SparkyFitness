import {
  adaptiveTdeeRangeResponseSchema,
  type AdaptiveTdeeRangeResponse,
  type ExerciseDashboardSummary,
  type RunningEstimatesResponse,
  type FitnessFatigueResponse,
  type TrainingCalendarResponse,
  type TrainingConsistency,
  type StrengthVolume,
  type TrainingConsistencyModality,
  type TrainingLoad,
} from '@workspace/shared';
import { apiFetch } from './apiClient';
import { getCacheRow, putCacheRows } from '../../offline/cacheStore';
import { CACHE_COLLECTIONS } from '../../offline/collections';
import { withOfflineFallback } from '../../offline/withOfflineFallback';

export interface NutritionTrendPoint {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  saturated_fat: number;
  polyunsaturated_fat: number;
  monounsaturated_fat: number;
  trans_fat: number;
  cholesterol: number;
  sodium: number;
  potassium: number;
  dietary_fiber: number;
  sugars: number;
  vitamin_a: number;
  vitamin_c: number;
  calcium: number;
  iron: number;
  caffeine_mg: number;
  water_ml: number;
  alcohol_g: number;
  [customNutrient: string]: string | number;
}

export const fetchNutritionTrends = (
  startDate: string,
  endDate: string
): Promise<NutritionTrendPoint[]> =>
  apiFetch<NutritionTrendPoint[]>({
    endpoint: `/api/reports/mini-nutrition-trends?startDate=${encodeURIComponent(
      startDate
    )}&endDate=${encodeURIComponent(endDate)}`,
    serviceName: 'Reports API',
    operation: 'fetch nutrition trends',
  });

export const fetchExerciseDashboard = (
  startDate: string,
  endDate: string
): Promise<ExerciseDashboardSummary> =>
  apiFetch<ExerciseDashboardSummary>({
    endpoint: `/api/reports/exercise-dashboard?startDate=${encodeURIComponent(
      startDate
    )}&endDate=${encodeURIComponent(endDate)}`,
    serviceName: 'Reports API',
    operation: 'fetch exercise dashboard',
  });

/**
 * `modality` picks which entries count as training days. A server that
 * predates the parameter ignores it and counts every entry.
 */
export const fetchTrainingConsistency = (
  modality: TrainingConsistencyModality = 'all'
): Promise<TrainingConsistency> =>
  apiFetch<TrainingConsistency>({
    endpoint: `/api/reports/training-consistency?modality=${encodeURIComponent(
      modality
    )}`,
    serviceName: 'Reports API',
    operation: 'fetch training consistency',
  });

export const fetchStrengthVolume = (): Promise<StrengthVolume> =>
  apiFetch<StrengthVolume>({
    endpoint: '/api/reports/strength-volume',
    serviceName: 'Reports API',
    operation: 'fetch strength volume',
  });

export const fetchTrainingLoad = (): Promise<TrainingLoad> =>
  apiFetch<TrainingLoad>({
    endpoint: '/api/reports/training-load',
    serviceName: 'Reports API',
    operation: 'fetch training load',
  });

export const fetchFitnessFatigue = (): Promise<FitnessFatigueResponse> =>
  apiFetch<FitnessFatigueResponse>({
    endpoint: '/api/reports/fitness-fatigue',
    serviceName: 'Reports API',
    operation: 'fetch fitness and fatigue',
  });

/**
 * The adaptive TDEE estimate across a range, for the expenditure chart: a point a day up
 * to six months, a point a week beyond. Nothing is stored; the server works each day out
 * from the logs and the calorie settings in force on it.
 */
export const fetchAdaptiveTdeeRange = async (
  startDate: string,
  endDate: string
): Promise<AdaptiveTdeeRangeResponse> =>
  adaptiveTdeeRangeResponseSchema.parse(
    await apiFetch<unknown>({
      endpoint: `/api/adaptive-tdee/range?startDate=${encodeURIComponent(
        startDate
      )}&endDate=${encodeURIComponent(endDate)}`,
      serviceName: 'Reports API',
      operation: 'fetch expenditure history',
    })
  );

export const fetchRunEstimates = (): Promise<RunningEstimatesResponse> =>
  apiFetch<RunningEstimatesResponse>({
    endpoint: '/api/reports/run-estimates',
    serviceName: 'Reports API',
    operation: 'fetch running estimates',
  });

export const trainingCalendarCacheKey = (start: string, end: string) =>
  `${start}_${end}`;

export const fetchTrainingCalendarFromServer = (
  start: string,
  end: string
): Promise<TrainingCalendarResponse> =>
  apiFetch<TrainingCalendarResponse>({
    endpoint: `/api/reports/training-calendar?start=${encodeURIComponent(
      start
    )}&end=${encodeURIComponent(end)}`,
    serviceName: 'Reports API',
    operation: 'fetch training calendar',
  });

/** Answers from the phone's copy of that range when the server is away. */
export const fetchTrainingCalendar = (
  start: string,
  end: string
): Promise<TrainingCalendarResponse> =>
  withOfflineFallback<TrainingCalendarResponse>({
    fetch: () => fetchTrainingCalendarFromServer(start, end),
    store: (db, serverConfigId, value) =>
      putCacheRows(db, serverConfigId, CACHE_COLLECTIONS.trainingCalendar, [
        { key: trainingCalendarCacheKey(start, end), payload: value },
      ]),
    read: async (db, serverConfigId) => {
      const row = await getCacheRow(
        db,
        serverConfigId,
        CACHE_COLLECTIONS.trainingCalendar,
        trainingCalendarCacheKey(start, end)
      );
      return row ? (row.payload as TrainingCalendarResponse) : null;
    },
  });
