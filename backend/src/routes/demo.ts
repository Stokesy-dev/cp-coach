import { Router } from 'express';
import type { CFProblem } from '../services/codeforces';
import { adjustTargetRating } from '../services/rating';
import { generateTargetRecommendation } from '../services/recommendationEngine';

const router = Router();
const initialTarget = 1500;
const history = [
  { topic: 'Dynamic Programming', attemptedCount: 8, solvedCount: 2, targetRating: initialTarget },
  { topic: 'Graphs', attemptedCount: 5, solvedCount: 4, targetRating: 1300 },
  { topic: 'Binary Search', attemptedCount: 4, solvedCount: 3, targetRating: 1300 },
];

const catalog: CFProblem[] = [
  { contestId: 1, index: 'A', name: 'Grid Paths', rating: 1400, tags: ['dp'] },
  { contestId: 1, index: 'B', name: 'Workshop Schedule', rating: 1500, tags: ['dp'] },
  { contestId: 1, index: 'C', name: 'Packing the Expedition', rating: 1600, tags: ['dp'] },
  { contestId: 1, index: 'D', name: 'Staircase Routes', rating: 1500, tags: ['dp'] },
];
const solvedProblemIds = new Set(['1D']);

async function buildDemo(result?: 'pass' | 'fail') {
  const targetRating = result ? adjustTargetRating(initialTarget, result) : initialTarget;
  const progress = history.map(row => row.topic === 'Dynamic Programming' && result ? {
    ...row,
    targetRating,
    attemptedCount: row.attemptedCount + 1,
    solvedCount: row.solvedCount + (result === 'pass' ? 1 : 0),
  } : row);
  const selected = await generateTargetRecommendation(
    progress, catalog, solvedProblemIds,
    async (topic, rating) =>
      `${topic} has the most room for improvement in this sample history. This problem matches the ${rating} target.`,
  );
  if (!selected) throw new Error('The sample catalog has no matching problem');

  const { title, topic, rating } = selected;
  return {
    sample: true,
    baseline: initialTarget,
    targetRating,
    outcome: result ?? null,
    history: progress,
    recommendation: { title, topic, rating, rationale: selected.rationale },
  };
}

router.get('/', async (_req, res) => {
  res.json(await buildDemo());
});

router.post('/feedback', async (req, res) => {
  const result = req.body?.result;
  if (result !== 'pass' && result !== 'fail') {
    res.status(400).json({ error: 'Result must be pass or fail.' });
    return;
  }
  res.json(await buildDemo(result));
});

export default router;
