import { z } from 'zod';
import { FEATURE_PLATFORMS } from '../../features/optionalFeatures.ts';

/**
 * Milestones (`GET /api/v2/milestones`, `POST /api/v2/milestones/seen`).
 * Owner-only. Ids come from `milestones/catalog.ts`; each app words them.
 */

/** The marker row recorded at a person's first evaluation (see the server's
 * `milestoneService`). Never a milestone; never listed as one. */
export const MILESTONE_HISTORY_MARKER_ID = '_history';

export const milestonesQuerySchema = z.object({
  /** Leaves out milestones of optional features turned off on this platform. */
  platform: z.enum(FEATURE_PLATFORMS).optional(),
});
export type MilestonesQuery = z.infer<typeof milestonesQuerySchema>;

export const earnedMilestoneSchema = z.object({
  id: z.string(),
  group: z.string(),
  /** ISO instant. */
  earned_at: z.string(),
  value: z.number().nullable(),
  seen: z.boolean(),
});
export type EarnedMilestone = z.infer<typeof earnedMilestoneSchema>;

export const milestoneGroupProgressSchema = z.object({
  group: z.string(),
  earned: z.number().int(),
  total: z.number().int(),
  next: z.object({ id: z.string(), threshold: z.number() }).nullable(),
  value: z.number().nullable(),
  progress: z.number().min(0).max(1),
});
export type MilestoneGroupProgressResponse = z.infer<
  typeof milestoneGroupProgressSchema
>;

export const milestonesResponseSchema = z.object({
  /** Newest first. */
  earned: z.array(earnedMilestoneSchema),
  /** In catalog order. */
  groups: z.array(milestoneGroupProgressSchema),
  /** Earned and not shown yet, oldest first: celebrate these. */
  unseen: z.array(earnedMilestoneSchema),
  /**
   * Milestones already reached in past history when milestones first ran for
   * this person, recorded as seen. While `seen` is false the apps show one
   * summary instead of a celebration per milestone. Null when there were none.
   */
  history: z.object({ count: z.number().int(), seen: z.boolean() }).nullable(),
});
export type MilestonesResponse = z.infer<typeof milestonesResponseSchema>;

export const markMilestonesSeenBodySchema = z
  .object({
    ids: z.array(z.string().min(1).max(64)).max(100).optional(),
    /** Marks the first-run summary seen. */
    history: z.boolean().optional(),
  })
  .refine((body) => (body.ids?.length ?? 0) > 0 || body.history === true);
export type MarkMilestonesSeenBody = z.infer<
  typeof markMilestonesSeenBodySchema
>;

export const markMilestonesSeenResponseSchema = z.object({
  updated: z.number().int(),
});
export type MarkMilestonesSeenResponse = z.infer<
  typeof markMilestonesSeenResponseSchema
>;
