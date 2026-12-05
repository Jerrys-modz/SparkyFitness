import { apiCall } from '@/api/api';
import type {
  MarkMilestonesSeenBody,
  MarkMilestonesSeenResponse,
  MilestonesResponse,
} from '@workspace/shared';

const BASE = '/v2/milestones';

/** Earned milestones and each group's next target, without those of features
 * turned off on the website. Owner-only. */
export const getMilestones = (): Promise<MilestonesResponse> =>
  apiCall(BASE, { method: 'GET', params: { platform: 'web' } });

export const markMilestonesSeen = (
  body: MarkMilestonesSeenBody
): Promise<MarkMilestonesSeenResponse> =>
  apiCall(`${BASE}/seen`, { method: 'POST', body: JSON.stringify(body) });
