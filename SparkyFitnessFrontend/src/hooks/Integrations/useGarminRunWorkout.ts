import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { garminKeys } from '@/api/keys/integrations';
import { pushRunWorkoutToGarmin } from '@/api/Integrations/integrations';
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
    mutationFn: (date: string) => pushRunWorkoutToGarmin(date),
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
