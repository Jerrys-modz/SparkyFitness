import express from 'express';
import {
  markMilestonesSeenBodySchema,
  milestonesQuerySchema,
} from '@workspace/shared';
import requireSelfActor from '../../middleware/requireSelfMiddleware.js';
import {
  getMilestones,
  markMilestonesSeen,
} from '../../services/milestoneService.js';

/**
 * Milestones: earned achievements such as a 30-day logging streak or a first
 * 10K. Owner-only: a delegated context is refused, since milestones celebrate
 * the account owner.
 */
const router = express.Router();

router.use(requireSelfActor);

/**
 * @swagger
 * /v2/milestones:
 *   get:
 *     summary: Earned milestones, the next target of each group and the unseen ones
 *     description: Records milestones newly reached before answering. Milestones of an optional feature that is off on the given platform are left out.
 *     tags: [AI & Insights]
 *     parameters:
 *       - in: query
 *         name: platform
 *         schema:
 *           type: string
 *           enum: [web, mobile]
 *     responses:
 *       200:
 *         description: Earned milestones, progress per group, unseen milestones and the first-run summary.
 *       400:
 *         description: Invalid query.
 *       403:
 *         description: Not the account owner.
 * /v2/milestones/seen:
 *   post:
 *     summary: Mark milestones, or the first-run summary, seen
 *     tags: [AI & Insights]
 *     responses:
 *       200:
 *         description: How many were marked.
 *       400:
 *         description: Invalid body.
 *       403:
 *         description: Not the account owner.
 */
router.get('/', async (req, res, next) => {
  try {
    const parsed = milestonesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Invalid query', details: parsed.error.format() });
    }
    res.json(await getMilestones(req.userId, parsed.data.platform));
  } catch (error) {
    next(error);
  }
});

router.post('/seen', async (req, res, next) => {
  try {
    const parsed = markMilestonesSeenBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid request body',
        details: parsed.error.format(),
      });
    }
    res.json(await markMilestonesSeen(req.userId, parsed.data));
  } catch (error) {
    next(error);
  }
});

export default router;
