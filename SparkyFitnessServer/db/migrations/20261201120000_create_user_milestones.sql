-- Migration: milestones, earned achievements such as a 30-day logging streak
-- or a first 10K. One row per person and milestone (ids from the shared
-- `milestones/catalog.ts`), plus one `_history` marker row written at the
-- person's first evaluation. Owner-only. Re-runnable.

CREATE TABLE IF NOT EXISTS public.user_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
  milestone_id text NOT NULL,
  earned_at timestamptz NOT NULL DEFAULT now(),
  value double precision,
  seen_at timestamptz
);

ALTER TABLE public.user_milestones DROP CONSTRAINT IF EXISTS uq_user_milestones_user_milestone;
ALTER TABLE public.user_milestones ADD CONSTRAINT uq_user_milestones_user_milestone
  UNIQUE (user_id, milestone_id);
ALTER TABLE public.user_milestones DROP CONSTRAINT IF EXISTS chk_user_milestones_id_length;
ALTER TABLE public.user_milestones ADD CONSTRAINT chk_user_milestones_id_length
  CHECK (length(milestone_id) BETWEEN 1 AND 64);

CREATE INDEX IF NOT EXISTS idx_user_milestones_unseen
  ON public.user_milestones (user_id)
  WHERE seen_at IS NULL;
