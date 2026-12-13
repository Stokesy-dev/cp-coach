import { roadmapTopics, topicToTags } from '../config/roadmap';
import type { CFSubmission } from './codeforces';
import { calculateInitialTargetRating } from './rating';

type Problem = CFSubmission['problem'];
export function summarizePracticeHistory(submissions: CFSubmission[]) {
  const byProblem = new Map<string, { problem: Problem; solved: boolean }>();
  const submissionIds = new Set<number>();
  for (const { id, problem, verdict } of submissions) {
    if (!verdict || verdict === 'TESTING' || verdict === 'SKIPPED' ||
        !problem.contestId || !problem.index || submissionIds.has(id)) continue;
    submissionIds.add(id);
    const key = `${problem.contestId}${problem.index}`;
    const previous = byProblem.get(key);
    if (!previous || (verdict === 'OK' && !previous.solved)) {
      byProblem.set(key, { problem, solved: verdict === 'OK' });
    }
  }
  const problems = [...byProblem.values()];
  const solvedRatings = problems.flatMap(({ problem, solved }) =>
    solved && problem.rating != null ? [problem.rating] : []);
  const progress = roadmapTopics.map(topic => {
    const attempted = problems.filter(({ problem }) =>
      problem.tags?.some(tag => topicToTags[topic].includes(tag)));
    const solved = attempted.filter(problem => problem.solved);
    const ratings = solved.flatMap(({ problem }) => problem.rating == null ? [] : [problem.rating]);
    return {
      topic,
      attemptedCount: attempted.length,
      solvedCount: solved.length,
      targetRating: calculateInitialTargetRating(ratings, solvedRatings),
    };
  });
  return {
    progress,
    solvedProblemIds: new Set([...byProblem].flatMap(([id, entry]) => entry.solved ? [id] : [])),
  };
}
