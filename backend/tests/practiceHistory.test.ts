import type { CFSubmission } from '../src/services/codeforces';
import { summarizeLatestContest, summarizePracticeHistory } from '../src/services/practiceHistory';
import { options, recommend } from '../src/services/topicPractice';

const problem = { contestId: 123, index: 'A', name: 'Paths', rating: 1200, tags: ['graphs'] };
const submission = (id: number, verdict?: string): CFSubmission => ({
  id,
  contestId: 123,
  creationTimeSeconds: id,
  problem,
  author: { handle: 'tester', participantType: 'CONTESTANT' },
  programmingLanguage: 'C++',
  verdict,
  passedTestCount: 0,
  timeConsumedMillis: 0,
  memoryConsumedBytes: 0,
});

test.each([undefined, 'TESTING', 'SKIPPED', 'SUBMITTED'])(
  'does not count %s as a completed attempt in progress or recommendation filters',
  (verdict) => {
    const submissions = [submission(1, verdict)];
    const history = summarizePracticeHistory(submissions);
    expect(history.attemptedProblemIds.has('123A')).toBe(false);
    expect(history.progress.find(row => row.topic === 'Graphs')?.attemptedCount).toBe(0);
    expect(summarizeLatestContest(submissions)).toBeNull();
    expect(recommend(history, [problem], options({ topics: ['Graphs'], attempt: 'new' })!)?.problemId).toBe('123A');
    expect(recommend(history, [problem], options({ topics: ['Graphs'], attempt: 'retry' })!)).toBeNull();
  },
);

test('counts completed wrong answers as attempts and accepted submissions as solves', () => {
  const history = summarizePracticeHistory([submission(1, 'WRONG_ANSWER'), submission(2, 'SUBMITTED')]);
  expect(history.attemptedProblemIds.has('123A')).toBe(true);
  expect(history.solvedProblemIds.has('123A')).toBe(false);
  expect(recommend(history, [problem], options({ topics: ['Graphs'], attempt: 'retry' })!)?.problemId).toBe('123A');
  const solved = summarizePracticeHistory([submission(1, 'WRONG_ANSWER'), submission(2, 'OK')]);
  expect(solved.solvedProblemIds.has('123A')).toBe(true);
  expect(recommend(solved, [problem], options({ topics: ['Graphs'] })!)).toBeNull();
});
