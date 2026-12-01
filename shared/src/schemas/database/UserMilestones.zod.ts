import { z } from 'zod';

export const userMilestonesSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  milestone_id: z.string(),
  earned_at: z.coerce.date(),
  value: z.number().nullable(),
  seen_at: z.coerce.date().nullable(),
});

export const userMilestonesInitializerSchema = z.object({
  id: z.string().optional(),
  user_id: z.string(),
  milestone_id: z.string(),
  earned_at: z.coerce.date().optional(),
  value: z.number().optional().nullable(),
  seen_at: z.coerce.date().optional().nullable(),
});

export const userMilestonesMutatorSchema =
  userMilestonesInitializerSchema.partial();
