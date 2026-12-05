import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { garminKeys } from '@/api/keys/integrations';
import {
  pushRunWeekToGarmin,
  pushRunWorkoutToGarmin,
  pushStrengthWorkoutToGarmin,
} from '@/api/Integrations/integrations';
import { fetchGarminStatus } from '@/api/Settings/externalProviderService';
import { useToast } from '@/hooks/use-toast';

/** Whether a Garmin Connect account is linked (shares the status query's cache). */
export const useGarminLinked = (enabled: boolean): boolean => {
  const { data } = useQuery({
    queryKey: garminKeys.status,
    queryFn: fetchGarminStatus,
    enabled,
  });
  return Boolean(data?.isLinked);
};

/** Sends the next run program workout to Garmin Connect and says how it went. */
export const usePushRunWorkoutToGarminMutation = () => {
  const { t } = useTranslation();
  const { toast } = useToast();
  return useMutation({
    mutationFn: ({ date, indoor }: { date: string; indoor?: boolean }) =>
      pushRunWorkoutToGarmin(date, indoor),
    onSuccess: (result) => {
      if (result.status === 'pushed') {
        toast({
          title: t(
            'trainingPrograms.banner.garminSent',
            'Sent to Garmin Connect'
          ),
          description: t(
            'trainingPrograms.banner.garminSentHint',
            '{{name}} will reach your watch with its next sync, under Training → Workouts.',
            { name: result.name }
          ),
        });
      } else {
        toast({
          title: t(
            'trainingPrograms.banner.garminNothing',
            'No workout to send'
          ),
        });
      }
    },
    meta: {
      errorMessage: t(
        'trainingPrograms.banner.garminError',
        'Could not send the workout to Garmin Connect.'
      ),
    },
  });
};

/**
 * Sends the coming week of run program workouts to Garmin Connect, or with
 * `scope: 'program'` every workout the program has left.
 */
export const usePushRunWeekToGarminMutation = (
  scope: 'week' | 'program' = 'week'
) => {
  const { t } = useTranslation();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (indoor: boolean) => pushRunWeekToGarmin(indoor, scope),
    onSuccess: (result) => {
      if (result.status === 'pushed') {
        toast({
          title: t(
            'trainingPrograms.banner.garminWeekSent',
            'Sent to Garmin Connect'
          ),
          description: t(
            'trainingPrograms.banner.garminWeekSentHint',
            '{{count}} workouts are on your Garmin calendar and will reach your watch with its next sync.',
            { count: result.workouts.length }
          ),
        });
      } else {
        toast({
          title: t(
            'trainingPrograms.banner.garminNothing',
            'No workout to send'
          ),
        });
      }
    },
    meta: {
      errorMessage: t(
        'trainingPrograms.banner.garminError',
        'Could not send the workout to Garmin Connect.'
      ),
    },
  });
};

/** Sends a saved strength workout to Garmin Connect and says how it went. */
export const usePushStrengthWorkoutToGarminMutation = () => {
  const { t } = useTranslation();
  const { toast } = useToast();
  return useMutation({
    mutationFn: ({
      presetId,
      date,
    }: {
      presetId: string | number;
      date: string;
    }) => pushStrengthWorkoutToGarmin(presetId, date),
    onSuccess: (result) => {
      toast({
        title: t('workoutPresetsManager.garminSent', 'Sent to Garmin Connect'),
        description:
          result.unmatched.length > 0
            ? t(
                'workoutPresetsManager.garminSentUnmatched',
                '{{name}} will reach your watch with its next sync. Garmin has no exact match for: {{exercises}}. They are sent as generic steps with their names as notes.',
                { name: result.name, exercises: result.unmatched.join(', ') }
              )
            : t(
                'workoutPresetsManager.garminSentHint',
                '{{name}} will reach your watch with its next sync, under Training → Workouts.',
                { name: result.name }
              ),
      });
    },
    meta: {
      errorMessage: t(
        'workoutPresetsManager.garminError',
        'Could not send the workout to Garmin Connect.'
      ),
    },
  });
};
