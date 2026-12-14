import { Router, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { fetchUserSubmissions, fetchAllProblems } from '../services/codeforces';
import { roadmapTopics } from '../config/roadmap';
import { recordFeedback, syncProgress } from '../services/progress';
import { calculateWeaknessScore } from '../services/weakness';
import { summarizePracticeHistory } from '../services/practiceHistory';
import { getPracticeReview } from '../services/practiceReview';
import { generateTargetRecommendation } from '../services/recommendationEngine';
import { publishRoadmapUpdate } from '../services/roadmapSocket';

const router = Router();

router.use(requireAuth);

router.get('/me', async (req: AuthRequest, res: Response, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, email: true, username: true, avatarUrl: true, codeforcesHandle: true, progressSyncedAt: true }
    });
    res.json(user);
  } catch (error) {
    next(error);
  }
});

async function synchronize(req: AuthRequest, res: Response, next: NextFunction, refreshOnly: boolean) {
  try {
    const userId = req.user!.id;
    const startedAt = new Date();
    const handle = refreshOnly
      ? (await prisma.user.findUnique({ where: { id: userId }, select: { codeforcesHandle: true } }))?.codeforcesHandle
      : typeof req.body?.codeforcesHandle === 'string' ? req.body.codeforcesHandle.trim() : null;
    if (!handle) {
      res.status(400).json({ error: 'A Codeforces handle is required' });
      return;
    }
    const submissions = await fetchUserSubmissions(handle, { fresh: true });
    const sync = await syncProgress(userId, handle, submissions, startedAt, refreshOnly);
    if (!sync) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    if (sync === 'handle_changed') {
      res.status(409).json({ error: 'Another sync completed first. Check the linked handle and retry.' });
      return;
    }
    if (sync.applied) publishRoadmapUpdate(userId);
    res.json({ message: sync.applied ? 'Codeforces history synced' : 'A newer sync already finished', ...sync });
  } catch (error) {
    next(error);
  }
}

router.post('/handle', (req: AuthRequest, res, next) => synchronize(req, res, next, false));
router.post('/sync', (req: AuthRequest, res, next) => synchronize(req, res, next, true));

router.get('/roadmap', async (req: AuthRequest, res: Response, next) => {
  try {
    const progress = await prisma.roadmapProgress.findMany({
      where: { userId: req.user!.id },
      include: { user: { select: { progressSyncedAt: true, codeforcesHandle: true } } },
    });

    const progressWithWeakness = progress.map(({ user, ...p }) => ({
      ...p,
      ...user,
      weaknessScore: calculateWeaknessScore(p.attemptedCount, p.solvedCount)
    }));

    progressWithWeakness.sort((a, b) => b.weaknessScore - a.weaknessScore);

    res.json(progressWithWeakness);
  } catch (error) {
    next(error);
  }
});

router.get('/practice-review', async (req: AuthRequest, res: Response, next) => {
  try {
    const review = await getPracticeReview(req.user!.id);
    if (!review) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    if (review === 'handle_changed') {
      res.status(409).json({ error: 'Your linked Codeforces handle changed. Refresh practice review.' });
      return;
    }
    res.json(review);
  } catch (error) {
    next(error);
  }
});

router.post('/recommend', async (req: AuthRequest, res: Response, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user || !user.codeforcesHandle) {
      res.status(400).json({ error: 'Please link a Codeforces handle first' });
      return;
    }

    const progress = await prisma.roadmapProgress.findMany({
      where: { userId: req.user!.id }
    });

    if (progress.length === 0) {
      res.status(400).json({ error: 'Roadmap progress not initialized' });
      return;
    }

    const [problems, submissions, feedback] = await Promise.all([
      fetchAllProblems(),
      fetchUserSubmissions(user.codeforcesHandle),
      prisma.practiceFeedback.findMany({
        where: { progress: { userId: user.id }, handle: user.codeforcesHandle.toLowerCase() },
        select: { problemId: true },
      }),
    ]);
    const verified = summarizePracticeHistory(submissions);
    const targets = new Map(progress.map(row => [row.topic, row.targetRating]));
    const profile = verified.progress.map(row => ({
      ...row,
      targetRating: targets.get(row.topic) ?? row.targetRating,
    }));
    const previouslyRated = new Set(feedback.map(row => row.problemId));
    const recommendation = generateTargetRecommendation(profile, problems, verified.solvedProblemIds, previouslyRated);

    if (!recommendation) {
      res.status(404).json({ error: 'No recommended problems found for this topic' });
      return;
    }

    res.json({ ...recommendation, codeforcesHandle: user.codeforcesHandle });

  } catch (error) {
    next(error);
  }
});

router.post('/feedback', async (req: AuthRequest, res: Response, next) => {
  try {
    const { topic, result, problemId, assistance, handle } = req.body ?? {};
    if (!roadmapTopics.some(item => item === topic) || (result !== 'pass' && result !== 'fail') ||
        typeof problemId !== 'string' || !/^\d{1,9}[A-Z][A-Za-z0-9]{0,9}$/.test(problemId) ||
        (typeof handle !== 'string' || !handle.trim()) ||
        (assistance !== undefined && (result !== 'pass' ||
          (assistance !== 'assisted' && assistance !== 'independent')))) {
      res.status(400).json({ error: 'Invalid feedback' });
      return;
    }

    const feedback = await recordFeedback(req.user!.id, topic, problemId, result, handle, assistance);
    if (!feedback) {
      res.status(404).json({ error: 'Topic progress not found' });
      return;
    }
    if (feedback === 'handle_changed') {
      res.status(409).json({ error: 'Your linked Codeforces handle changed. Reload before submitting feedback.' });
      return;
    }
    if (feedback.recorded) publishRoadmapUpdate(req.user!.id);
    res.json({ message: feedback.recorded ? 'Feedback recorded' : 'Feedback already recorded', ...feedback });
  } catch (error) {
    next(error);
  }
});

export default router;
