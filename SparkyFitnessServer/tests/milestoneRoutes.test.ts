import { vi, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error TS7016 supertest typing
import request from 'supertest';
import express from 'express';
import errorHandler from '../middleware/errorHandler.js';
import milestoneRoutes from '../routes/v2/milestoneRoutes.js';
import {
  getMilestones,
  markMilestonesSeen,
} from '../services/milestoneService.js';

vi.mock('../services/milestoneService.js', () => ({
  getMilestones: vi.fn(),
  markMilestonesSeen: vi.fn(),
}));

let actingAs = 'owner-id';
const app = express();
app.use(express.json());
app.use(
  (
    req: express.Request,
    _res: express.Response,
    next: express.NextFunction
  ) => {
    req.userId = 'owner-id';
    req.authenticatedUserId = actingAs;
    req.originalUserId = actingAs;
    next();
  }
);
app.use('/api/v2/milestones', milestoneRoutes);
app.use(errorHandler);

const empty = { earned: [], groups: [], unseen: [], history: null };

beforeEach(() => {
  vi.clearAllMocks();
  actingAs = 'owner-id';
});

describe('milestone routes', () => {
  it('returns the milestones for the owner, for the platform asked', async () => {
    vi.mocked(getMilestones).mockResolvedValue(empty);
    const res = await request(app).get('/api/v2/milestones?platform=mobile');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(empty);
    expect(getMilestones).toHaveBeenCalledWith('owner-id', 'mobile');
  });

  it('reads every platform when none is named', async () => {
    vi.mocked(getMilestones).mockResolvedValue(empty);
    const res = await request(app).get('/api/v2/milestones');
    expect(res.status).toBe(200);
    expect(getMilestones).toHaveBeenCalledWith('owner-id', undefined);
  });

  it('refuses an unknown platform', async () => {
    const res = await request(app).get('/api/v2/milestones?platform=watch');
    expect(res.status).toBe(400);
    expect(getMilestones).not.toHaveBeenCalled();
  });

  it('marks milestones and the first-run summary seen', async () => {
    vi.mocked(markMilestonesSeen).mockResolvedValue({ updated: 2 });
    const res = await request(app)
      .post('/api/v2/milestones/seen')
      .send({ ids: ['first_workout'], history: true });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ updated: 2 });
    expect(markMilestonesSeen).toHaveBeenCalledWith('owner-id', {
      ids: ['first_workout'],
      history: true,
    });
  });

  it('refuses a seen request that names nothing', async () => {
    const res = await request(app).post('/api/v2/milestones/seen').send({});
    expect(res.status).toBe(400);
    const tooMany = await request(app)
      .post('/api/v2/milestones/seen')
      .send({ ids: Array.from({ length: 101 }, (_, i) => `m${i}`) });
    expect(tooMany.status).toBe(400);
    expect(markMilestonesSeen).not.toHaveBeenCalled();
  });

  it('refuses someone acting for the owner on every route', async () => {
    actingAs = 'delegate-id';
    const read = await request(app).get('/api/v2/milestones');
    const seen = await request(app)
      .post('/api/v2/milestones/seen')
      .send({ ids: ['first_workout'] });
    expect(read.status).toBe(403);
    expect(seen.status).toBe(403);
    expect(getMilestones).not.toHaveBeenCalled();
    expect(markMilestonesSeen).not.toHaveBeenCalled();
  });
});
