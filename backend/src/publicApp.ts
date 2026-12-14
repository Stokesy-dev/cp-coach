import { options, recommend } from './services/topicPractice';
import express from 'express';
import cors from 'cors';
import { fetchAllProblems, fetchUserSubmissions } from './services/codeforces';
import {
  summarizePracticeHistory,
  summarizeLatestContest,
} from './services/practiceHistory';

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json());
app.use('/practice/:handle', (req, res, next) => {
  if (!/^[a-zA-Z0-9_.-]{1,24}$/.test(req.params.handle)) {
    return res.status(400).json({ error: 'Enter a valid Codeforces handle.' });
  }
  next();
});

app.get('/practice/:handle', async (req, res) => {
  try {
    const history = await fetchUserSubmissions(req.params.handle, {
      fresh: req.query.refresh === '1',
    });
    const { progress, solvedProblemIds } = summarizePracticeHistory(history);
    res.json({
      progress,
      solved: [...solvedProblemIds],
      recentContest: summarizeLatestContest(history),
    });
  } catch {
    res
      .status(502)
      .json({
        error:
          'Could not load Codeforces history. Check the handle or retry shortly.',
      });
  }
});

app.post('/practice/:handle', async (req, res) => {
  const filters = options(req.body);
  if (!filters)
    return res
      .status(400)
      .json({ error: 'Check your topics and rating range.' });
  try {
    const [history, catalog] = await Promise.all([
      fetchUserSubmissions(req.params.handle),
      fetchAllProblems(),
    ]);
    const pick = recommend(summarizePracticeHistory(history), catalog, filters);
    if (!pick)
      return res
        .status(404)
        .json({ error: 'No more problems match these filters.' });
    res.json(pick);
  } catch {
    res
      .status(502)
      .json({ error: 'Codeforces is unavailable. Try again shortly.' });
  }
});
export default app;
