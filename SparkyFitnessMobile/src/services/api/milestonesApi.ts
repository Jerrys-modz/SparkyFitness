import type {
  MarkMilestonesSeenBody,
  MarkMilestonesSeenResponse,
  MilestonesResponse,
} from '@workspace/shared';
import { apiFetch } from './apiClient';

/** Milestones, owner-only: `/api/v2/milestones`. */
const BASE = '/api/v2/milestones';
const SERVICE = 'Milestones API';

/** Earned milestones, each group's next target and the unseen ones, leaving
 * out those of features turned off in the app. */
export const fetchMilestones = (): Promise<MilestonesResponse> =>
  apiFetch<MilestonesResponse>({
    endpoint: `${BASE}?platform=mobile`,
    serviceName: SERVICE,
    operation: 'get milestones',
  });

export const markMilestonesSeen = (
  body: MarkMilestonesSeenBody
): Promise<MarkMilestonesSeenResponse> =>
  apiFetch<MarkMilestonesSeenResponse>({
    endpoint: `${BASE}/seen`,
    serviceName: SERVICE,
    operation: 'mark milestones seen',
    method: 'POST',
    body,
  });
