import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MarkMilestonesSeenBody } from '@workspace/shared';
import {
  getMilestones,
  markMilestonesSeen,
} from '@/api/Milestones/milestonesApi';
import { milestoneKeys } from '@/api/keys/milestones';
import { useActiveUser } from '@/contexts/ActiveUserContext';
import { useAuth } from '@/hooks/useAuth';
import { useWebFeatures } from '@/hooks/Settings/useWebFeatures';

/**
 * Whether milestones are on for this website. They belong to the account
 * owner, so someone acting for the owner never sees them, whatever the owner
 * chose.
 */
export function useMilestonesAvailable(): boolean {
  const { isActingOnBehalf } = useActiveUser();
  const { isEnabled } = useWebFeatures();
  return !isActingOnBehalf && isEnabled('milestones');
}

export function useMilestones() {
  const { user } = useAuth();
  const available = useMilestonesAvailable();
  return useQuery({
    queryKey: milestoneKeys.list(),
    queryFn: getMilestones,
    enabled: !!user && available,
  });
}

export function useMarkMilestonesSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: MarkMilestonesSeenBody) => markMilestonesSeen(body),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: milestoneKeys.all }),
  });
}
