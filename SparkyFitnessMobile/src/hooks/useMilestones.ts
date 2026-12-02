import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MarkMilestonesSeenBody } from '@workspace/shared';
import {
  fetchMilestones,
  markMilestonesSeen,
} from '../services/api/milestonesApi';
import { milestonesQueryKey } from './queryKeys';
import { useMobileFeatures } from './useMobileFeatures';

/** Whether milestones are on in this app (Settings → Features; on by default). */
export function useMilestonesAvailable(): boolean {
  return useMobileFeatures().isEnabled('milestones');
}

/** The milestones list; reads nothing while the feature is off. */
export function useMilestones(options: { enabled?: boolean } = {}) {
  const available = useMilestonesAvailable();
  return useQuery({
    queryKey: milestonesQueryKey,
    queryFn: fetchMilestones,
    enabled: available && (options.enabled ?? true),
  });
}

export function useMarkMilestonesSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: MarkMilestonesSeenBody) => markMilestonesSeen(body),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: milestonesQueryKey }),
  });
}
